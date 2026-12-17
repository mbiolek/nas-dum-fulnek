'use strict';
(()=>{
const $=id=>document.getElementById(id), D=window.diary, V='heating-versions-v2', C='heating-cloud-v2';
const read=(k,f)=>{try{return JSON.parse(window.homeVault.getItem(k))??f}catch{return f}};
let versions=read(V,[]), cfg=H30.cfg, client=null, busy=false, retry=false, cloudRows=[];
const status=t=>$('cloudStatus').textContent=t;
function storeVersions(){window.homeVault.setItem(V,JSON.stringify(versions));}
function showVersions(){const el=$('localVersions');el.replaceChildren();for(const v of [...versions].reverse()){const o=document.createElement('option');o.value=v.id;o.textContent=new Date(v.at).toLocaleString('cs-CZ')+' · '+v.data.rows.length+' odečtů';el.append(o)}}
function snapshot(){const data=D.get();if(versions.at(-1)&&JSON.stringify(versions.at(-1).data)===JSON.stringify(data))return;versions.push({id:crypto.randomUUID?.()??('v'+Date.now()+Math.random()),at:new Date().toISOString(),data,sentTo:null});if(versions.length>30)versions.splice(0,versions.length-30);try{storeVersions();showVersions();$('backupStatus').textContent='Místní verze uložena.'}catch{$('backupStatus').textContent='Místní verzi nelze uložit, exportuj JSON.'}void flush()}
window.onDiarySave=snapshot;
$('restoreLocal').onclick=()=>{const v=versions.find(v=>v.id===$('localVersions').value);if(v&&confirm('Obnovit tuto verzi? Současný stav zůstane v historii záloh.'))try{snapshot();D.restore(v.data)}catch(e){$('backupStatus').textContent=e.message}};
const budgetKeys=['winter','summer','season','payments','futurePrice','futureFixed'];const budgetDefaults={winter:0,summer:0,season:0,payments:0,futurePrice:0,futureFixed:0};
function budget(){const b={...budgetDefaults,...D.get().budget};for(const k of budgetKeys)$(k).value=b[k];if(!D.get().budget||b.futurePrice<=0||D.get().price<=0){$('budgetOutput').textContent='Nejprve nastav vlastní sazby a roční rozpočet.';return;}const e=b.winter*b.season+b.summer*(365-b.season),c=e*b.futurePrice+12*b.futureFixed,paid=D.get().advance*b.payments;const fmt=x=>Math.round(x).toLocaleString('cs-CZ');$('budgetOutput').textContent=`Odhad za rok: ${fmt(e)} kWh · ${fmt(c)} Kč. Zálohy: ${fmt(paid)} Kč. ${paid>=c?'Rezerva':'Rozdíl k doplacení'}: ${fmt(Math.abs(paid-c))} Kč.`;}
window.refreshExtras=()=>{$('notes').value=D.get().notes??'';D.renderTemps();budget()};
$('saveNotes').onclick=()=>D.restore({...D.get(),notes:$('notes').value});$('saveBudget').onclick=()=>{const b={};for(const k of budgetKeys){const e=$(k);if(!e.value||!e.checkValidity())return;b[k]=Number(e.value)}D.restore({...D.get(),budget:b})};
$('priceForm').addEventListener('submit',()=>budget());window.refreshExtras();showVersions();
async function makeClient(){return H30.c}
async function user(){const c=await makeClient();const {data,error}=await c.auth.getUser();if(error||!data.user)throw Error('Přihlas se ke cloudové záloze.');return data.user;}

const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
let applying=false;
async function flush(){
 if(applying)return;
 if(busy){retry=true;return}
 busy=true;
 try{
 const v=window.homeVault,mark=read('ndf-diary-mark',null),local=D.get(),remote=await H30.rpc('diary'),now=D.get();
 if(canonical(local)!==canonical(now)){retry=true;return}
 let current=remote;
 if(canonical(local)!==canonical(remote.payload)){
 const blank=!(local.rows?.length||local.temps?.length||local.notes||local.price||local.advance||local.fixed||local.validUntil||Object.values(local.budget||{}).some(Boolean));
 const lastHome=read('nas-dum-sync-v1',null);
 if(remote.payload&&((blank&&!mark)||canonical(mark?.payload)===canonical(local)||remote.id===lastHome?.id&&canonical(JSON.parse(lastHome.payload)?.boiler)===canonical(local))){
 applying=true;try{D.restore(remote.payload)}finally{applying=false}
 }else if(!remote.payload||remote.id===mark?.id||remote.id===lastHome?.id){
 current=await H30.rpc('diary',{previous:remote.id,reading:local})
 }else throw Error('Rozdílné verze. Exportujte místní deník a vyberte cloudovou zálohu ručně.')
 }
 v.setItem('ndf-diary-mark',JSON.stringify(current));status('Deník synchronizován · '+new Date().toLocaleTimeString('cs-CZ'))
 }catch(e){status('Synchronizace čeká. '+e.message)}finally{busy=false;if(retry){retry=false;void flush()}}
}
$('cloudRetry').onclick=()=>{snapshot();void flush()};$('cloudRestore').onclick=async()=>{try{const u=await user(),c=await makeClient();const {data,error}=await c.from('heating_backups').select('id,created_at,payload').eq('user_id',u.id).order('created_at',{ascending:false}).limit(50);if(error)throw error;cloudRows=data;const el=$('cloudVersions');el.replaceChildren();for(const v of data){const o=document.createElement('option');o.value=v.id;o.textContent=new Date(v.created_at).toLocaleString('cs-CZ')+' · '+v.payload.rows.length+' odečtů';el.append(o)}status(data.length+' cloudových verzí načteno.')}catch(e){status(e.message)}};
$('restoreCloud').onclick=()=>{const v=cloudRows.find(v=>v.id===$('cloudVersions').value);if(v&&confirm('Nahradit místní deník vybranou cloudovou verzí?'))try{snapshot();D.restore(v.payload);status('Obnoveno z cloudové verze.')}catch(e){status(e.message)}};
if(cfg)void flush();window.addEventListener('online',flush);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void flush()});setInterval(()=>{if(!document.hidden)void flush()},60000);snapshot();
})();
