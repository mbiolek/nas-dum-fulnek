(()=>{
'use strict';
const by=id=>document.getElementById(id),root=by('heatingPanel');
const groups=[
 ['Topná voda',[[8310,'Teplota kotle','°C','hot'],[8314,'Zpátečka','°C','cold'],['dt','Rozdíl ΔT','K'],[8311,'Cíl kotle','°C'],[8743,'Náběh okruhu 1','°C'],[8744,'Cíl okruhu 1','°C'],[8830,'Teplá užitková voda','°C'],[8831,'Cíl TUV','°C']]],
 ['Dům a okolí',[[8700,'Venkovní teplota','°C'],[8740,'Pokojová teplota','°C'],[8741,'Požadovaná pokojová','°C'],[710,'Nastavení komfortu','°C']]],
 ['Provoz kotle',[[8005,'Stav kotle','stav'],[8009,'Hořák','stav'],[8326,'Modulace','%'],[8304,'Čerpadlo kotle','stav'],[8308,'Otáčky čerpadla Q1','%'],[8820,'Čerpadlo TUV','stav'],[8730,'Čerpadlo okruhu 1','stav'],[8000,'Topný okruh 1','stav'],[8330,'Provoz hořáku','h'],[8331,'Starty hořáku','×'],[8003,'Ohřev TUV','stav']]],
 ['Odhad energie plynu · období čítačů neověřeno',[[8380,'Celkem','kWh'],[8378,'Vytápění','kWh'],[8379,'Ohřev vody','kWh']]],
 ['Poruchy a údržba',[[10196,'Hlášení regulátoru','kód','wide'],[10199,'Údržba','kód','wide'],[6700,'Porucha kotle','kód'],[10198,'Rozšířený kód','kód'],[10197,'Priorita','kód'],[7044,'Interval údržby','kód'],[7045,'Od údržby','kód']]],
 ['Čítače Olimexu od spuštění',[[20000,'Běh hořáku','s'],[20001,'Starty hořáku','×'],[20004,'Ohřev TUV','s'],[20005,'Cykly TUV','×']]]
];
const list=groups.flatMap(g=>g[1]), defs=new Map(list.map(row=>[row[0],row])), values=new Map();
const fmt=v=>v.toLocaleString('cs-CZ',{maximumFractionDigits:2}), clock=t=>new Date(t).toLocaleTimeString('cs-CZ'), stale=90000;
const slow=new Set([8330,8331,8378,8379,8380,6700,10196,10199,7044,7045,8308,8820,8741,8831,8005,8311]);
const freshness=id=>!client&&slow.has(id)?720000:90000;
let sessionStart=0, client=null, subscribed=false, online=null,last=0,db,ready=false,chartSeq=0,paintTimer;
const day=86400000;

let sourceOK=false;
async function syncLive(){
 if(client||root.hidden)return;
 try{
 const rows=await H30.rpc('live');if(client)return;
 values.clear();last=0;
 for(let [key,[t,n,desc]] of Object.entries(rows)){
 const id=Number(key);if(!defs.has(id)||!Number.isFinite(n))continue;
 values.set(id,{t,n,desc});last=Math.max(last,t)
 }
 const a=values.get(8310),b=values.get(8314);
 if(a&&b&&Math.abs(a.t-b.t)<=15000&&Date.now()-Math.min(a.t,b.t)<stale)values.set('dt',{t:Math.max(a.t,b.t),first:Math.min(a.t,b.t),n:a.n-b.n});
 subscribed=true;sourceOK=true;
 }catch{sourceOK=false;subscribed=false}
 render()
}
async function graph(){
 if(root.hidden||!ready||(!H30.profile.owner&&!H30.profile.rights.includes('history')))return;
 const seq=++chartSeq,id=by('heatSeries').value,hours=Number(by('heatSpan').value),span=hours*3600000,now=Date.now();
 let pts;const canvas=by('heatPlot'),note=by('heatSummary');
 if(id==='combined'){await combinedGraph(seq,hours,now,span,canvas,note);return}
 try{
 const data=await H30.rpc('graph',{hours,metric:id});
 pts=data.points.map(([t,v])=>({t,[id]:v}));
 if(H30.profile.owner&&hours<=168){
 try{const old=await legacy(now-span,now,id);if(seq!==chartSeq)return;
 let first=pts[0]?.t??Infinity;const prior=old.filter(x=>x.t<first);pts=prior.concat(pts);
 by('heatDB').textContent=(prior.length?'Včetně '+prior.length+' dřívějších místních vzorků. ':'')+'Centrální historie · časy příjmu. Mezery označují chybějící data.'}catch{}
 }else by('heatDB').textContent='Centrální historie · průměry za zvolené období.';
 }catch{if(seq===chartSeq){note.textContent='Historii nelze načíst.';canvas.hidden=true}return}
 if(seq!==chartSeq||root.hidden)return;
 if(client&&H30.profile.owner){const after=pts.at(-1)?.t||0;pts.push(...direct.filter(v=>v.t>=now-span&&v.t>after&&Number.isFinite(v[id])));by('heatDB').textContent='Centrální historie doplněná o přímé vzorky aktuální relace.'}
 const gap=hours===1?90000:hours===24?600000:hours===168?3600000:hours===720?7200000:172800000;
 canvas.hidden=!pts.length;
 if(!pts.length){note.textContent='Pro zvolené období nejsou dostupná živá měření.';return}
 const unit=defs.get(id==='dt'?id:Number(id))[2], lastPoint=pts.at(-1), min=Math.min(...pts.map(p=>p[id])),max=Math.max(...pts.map(p=>p[id]));
 note.textContent='Min. '+fmt(min)+' · Max. '+fmt(max)+' '+unit+' · Poslední bod '+new Date(lastPoint.t).toLocaleString('cs-CZ')+' · Vzorky '+pts.length;
 const w=canvas.clientWidth,h=210,d=Math.min(devicePixelRatio||1,2),ctx=canvas.getContext('2d');canvas.width=w*d;canvas.height=h*d;ctx.scale(d,d);
 const dark=(()=>{const c=getComputedStyle(root).color.match(/[\d.]+/g);return c&&Number(c[0])+Number(c[1])+Number(c[2])>420})(),ink=dark?'#bbd7df':'#526970',color=id==='8310'?(dark?'#ff9284':'#c33924'):id==='8314'?(dark?'#80bcff':'#1865b9'):(dark?'#55dbb9':'#11786a');
 let pad=Math.max((max-min)*.1,.5),lo=min-pad,hi=max+pad;
 ctx.font='12px system-ui';ctx.fillStyle=ink;
 const left=Math.max(42,...[lo,hi].map(x=>ctx.measureText(fmt(x)).width+6)),right=w-10;
 const x=t=>left+(t-now+span)/span*(right-left),y=v=>170-150*(v-lo)/(hi-lo);
 for(let i=0;i<4;i++){let v=lo+i*(hi-lo)/3;ctx.fillText(fmt(v),0,y(v)+4);ctx.strokeStyle=dark?'#365157':'#d8e6e5';ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke()}
 for(let i=0;i<=2;i++){let t=now-span+i*span/2;ctx.textAlign=['left','center','right'][i];ctx.fillText(span>day?new Date(t).toLocaleDateString('cs-CZ',{day:'numeric',month:'numeric'}):new Date(t).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'}),x(t),196)}
 ctx.lineWidth=3;ctx.strokeStyle=ctx.fillStyle=color;ctx.beginPath();
 pts.forEach((p,i)=>{if(!i||p.t-pts[i-1].t>gap)ctx.moveTo(x(p.t),y(p[id]));else ctx.lineTo(x(p.t),y(p[id]))});ctx.stroke();
 pts.forEach((p,i)=>{if(i===pts.length-1||!i||p.t-pts[i-1].t>gap){ctx.beginPath();ctx.arc(x(p.t),y(p[id]),3,0,Math.PI*2);ctx.fill()}});
}
async function combinedGraph(seq,hours,now,span,canvas,note){
 const series=[['8310','Teplota kotle','#e85b49'],['8314','Zpátečka','#428bd5'],['dt','ΔT','#d9a83b']];
 try{const rows=await Promise.all(series.map(async ([metric])=>(await H30.rpc('graph',{hours,metric})).points.filter(p=>Number.isFinite(p[0])&&Number.isFinite(p[1]))));if(seq!==chartSeq||root.hidden)return;
 const all=rows.flat();canvas.hidden=!all.length;if(!all.length){note.textContent='Pro zvolené období nejsou dostupná měření.';return}const w=canvas.clientWidth,h=240,d=Math.min(devicePixelRatio||1,2);if(w<80)return;canvas.width=w*d;canvas.height=h*d;const c=canvas.getContext('2d');c.scale(d,d);const lo=Math.min(0,...all.map(p=>p[1])),hi=Math.max(lo+1,...all.map(p=>p[1]))+2;const x=t=>42+(t-now+span)/span*(w-52),y=v=>190-(v-lo)/(hi-lo)*165;const gap=hours===1?90000:hours===24?600000:hours===168?3600000:hours===720?7200000:172800000;c.font='12px system-ui';c.fillStyle=getComputedStyle(root).color;c.strokeStyle='#80949a';for(let i=0;i<5;i++){const v=lo+(hi-lo)*i/4;c.fillText(fmt(v),0,y(v));c.beginPath();c.moveTo(42,y(v));c.lineTo(w-10,y(v));c.stroke()}c.save();c.beginPath();c.rect(42,20,w-52,175);c.clip();rows.forEach((ps,j)=>{c.strokeStyle=c.fillStyle=series[j][2];c.lineWidth=2.5;c.beginPath();ps.forEach(([t,v],i)=>{if(!i||t-ps[i-1][0]>gap)c.moveTo(x(t),y(v));else c.lineTo(x(t),y(v))});c.stroke();ps.forEach(([t,v],i)=>{if(!i||i===ps.length-1||t-ps[i-1][0]>gap){c.beginPath();c.arc(x(t),y(v),2.5,0,Math.PI*2);c.fill()}})});c.restore();c.fillStyle=getComputedStyle(root).color;c.fillText(new Date(now-span).toLocaleString('cs-CZ'),42,215);c.textAlign='right';c.fillText(new Date(now).toLocaleTimeString('cs-CZ'),w-10,235);note.textContent=series.map((a,i)=>a[1]+': '+(rows[i].length?fmt(rows[i].at(-1)[1])+(i===2?' K':' °C'):'—')).join(' · ');by('heatDB').textContent='Červená: kotel · modrá: zpátečka · zlatá: ΔT. Centrální historie, společná číselná stupnice °C/K.';
 }catch{if(seq===chartSeq){canvas.hidden=true;note.textContent='Společný graf nelze načíst.'}}}
async function legacy(start,end,id){
 if(!indexedDB.databases||!(await indexedDB.databases()).some(x=>x.name==='nas-dum-fulnek-boiler-1'))return [];
 return new Promise((ok,no)=>{const r=indexedDB.open('nas-dum-fulnek-boiler-1');r.onerror=no;r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('samples')){db.close();return ok([])}const q=db.transaction('samples').objectStore('samples').getAll(IDBKeyRange.bound(start,end));q.onsuccess=()=>ok(q.result.map(p=>p.sealed?JSON.parse(homeVault.unseal("reading"+p.t,p.sealed)):p).filter(p=>Number.isFinite(p[id])));q.onerror=no;db.close()}})
}
function render(){
 if(!ready||root.hidden)return;
 const now=Date.now(),fresh=subscribed&&online!==false&&last>=sessionStart&&last&&now-last<stale;
 if(H30.profile.owner){by('heatLogin').hidden=!!client;by('heatStop').hidden=!client}
 by('heatState').textContent=client?(!subscribed?'Připojování k EMQX…':online===false?'Olimex offline':fresh?'Přímé čtení · EMQX':'Čekám na živá data'):!sourceOK?'Ověřuji spojení s databází…':fresh?'Živá data · centrální příjem':last?'Zastaralá data':'Databáze připojena · čekám na měření';
 by('heatState').classList.toggle('live',!!fresh);
 by('heatTime').textContent='Poslední měření (čas příjmu) '+(last?new Date(last).toLocaleString('cs-CZ'):'—');

 const usable=id=>{const v=values.get(id);return subscribed&&online!==false&&v&&!v.saved&&v.t>=sessionStart&&now-v.t<freshness(id)?v:null};
 const a=usable(8310),b=usable(8314),burn=usable(8009),pump=usable(8304);
 const show=v=>v?fmt(v.n)+' °C':'—';
 by('heatFlow').textContent=show(a);by('heatReturn').textContent=show(b);
 by('heatBurn').textContent=burn?(burn.desc||'Kód '+burn.n):'Neznámý stav';
 by('heatFlameIcon').classList.toggle('ndf-active',!!burn&&/provozu|zap/i.test(burn.desc||'')&& !/mimo|vyp/i.test(burn.desc||''));by('heatPumpIcon').classList.toggle('ndf-active',!!pump&&pump.n===1);
 by('heatPump').textContent=pump?(pump.n===1?'Zapnuto':pump.n===0?'Vypnuto':'Kód '+pump.n):'Neznámý stav';
 by('heatCond').textContent=b?(b.n<55?'Zpátečka pod 55 °C · příznivé podmínky pro kondenzaci':'Zpátečka ≥ 55 °C · méně příznivé podmínky'):'Podmínky kondenzace nelze posoudit';
 for(const [id,title,unit] of list){
 const v=values.get(id),out=by('hv'+id),meta=by('hm'+id);
 let old=v&&(!subscribed||online===false||v.t<sessionStart||now-v.t>=freshness(id));
 let valid=v&&(id!=='dt'||(!old&&now-v.first<stale));
 out.classList.toggle('miss',!valid||old||v?.saved);
 if(!valid){out.style.color='';out.textContent='Nedostupné';meta.textContent=v?'Poslední příjem '+clock(v.t):id==='dt'?'Výstup − zpátečka':'Parametr '+id;continue}
 let label=fmt(v.n)+(unit==='stav'||unit==='kód'?'':' '+unit);
 if(unit==='stav')label=v.desc||([8304,8730,8820].includes(id)&&[0,1].includes(v.n)?['Vypnuto','Zapnuto'][v.n]:'Kód '+v.n);
 if(id===7044||id===7045)label=fmt(v.n)+' měs.';else if(id===6700&&v.n===0)label='Bez poruchy';else if(unit==='kód'&&id!==10197)label=v.n===0?'Kód 0':id===10196&&v.n===105?'105 · Hlášení údržby':id===10199&&v.n===3?'3 · Překročen interval údržby':v.desc?v.n+' · '+v.desc:'Kód '+v.n;
 out.textContent=label;
 out.style.color=!old&&v.n!==0&&[10196,10199,6700].includes(id)?'#e59b36':'';
 meta.textContent=old?'Zastaralé · příjem '+new Date(v.t).toLocaleString('cs-CZ'):v.saved?'Uložená zpráva · stáří neznámé':(id==='dt'?'Výpočet':id)+' · '+clock(v.t);
 }
}

const broker='wss://cd4f6f73.aka.eu-central-1.emqxsl.com:8084/mqtt';const direct=[];
function record(id,n,t){let bucket=Math.floor(t/30000)*30000;
if(direct.at(-1)?.t!==bucket)direct.push({t:bucket});direct.at(-1)[id]=n;
if(direct.length>2880)direct.shift()}function receive(topic,bytes,packet){
 const now=Date.now(),saved=!!packet.retain;
 if(topic==='BSB-LAN/status'){
 const status=bytes.toString().trim().toLowerCase();
 if(status==='offline'){online=false;sessionStart=now+1;values.delete('dt')}
 if(status==='online')online=true;
 render();return
 }
 const match=/^BSB-LAN\/0\/\d+\/(\d+)\/status$/.exec(topic);
 if(!match||bytes.length>8192)return;
 const id=Number(match[1]);if(!defs.has(id))return;
 let v;try{v=JSON.parse(bytes.toString())?.['BSB-LAN-Fulnek']}catch{return}
 if(!v||String(v.device)!=='0'||String(v.parameter)!==match[1])return;
 const unit=defs.get(id)[2],raw=String(v.value).trim().replace(',','.'),u=String(v.unit??'').trim();
 let n=Number(raw);
 if(unit==='kWh'&&u==='Wh')n/=1000;
 if(unit==='h'&&u==='s')n/=3600;
 const compatible=u===unit||['kód','stav','×'].includes(unit)||(unit==='h'&&u==='s')||(unit==='kWh'&&u==='Wh')||(unit==='°C'&&u==='℃');
 if(String(v.error)!=='0'||!/^[-+]?\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(n)||!compatible||
 (unit==='°C'&&(n<(id===8700?-90:-50)||n>150))||(unit!=='°C'&&n<0)||(unit==='%'&&n>100)){
 values.delete(id)
 }else{
 values.set(id,{n,t:now,saved,desc:typeof v.desc==='string'?v.desc.slice(0,120):''});
 if(!saved){
 last=now;online=true;
 if(!['kód','stav'].includes(unit))record(id,n,now)
 }
 }
 if(id===8310||id===8314){
 const a=values.get(8310),b=values.get(8314);
 values.delete('dt');
 if(a&&b&&!a.saved&&!b.saved&&Math.min(a.t,b.t)>=sessionStart&&Math.abs(a.t-b.t)<=15000){
 const delta=a.n-b.n;
 values.set('dt',{n:delta,t:now,first:Math.min(a.t,b.t)});record('dt',delta,now)
 }
 }
 render()
}
function stop(message=''){
 const old=client;client=null;subscribed=false;online=null;sessionStart=Date.now()+1;
 if(old){old.end(true);old.options.password=undefined;old.options.username=undefined}
 by('heatError').textContent=message;sessionStart=0;syncLive();render()
}
function start(event){
 event.preventDefault();event.stopPropagation();
 if(client||!H30.profile.owner)return;
 const username=by('heatUser').value.trim(),password=by('heatPassword').value;
 if(!username||!password)return;
 by('heatPassword').value='';by('heatError').textContent='';
 try{
 const c=client=window.mqtt.connect(broker,{username,password,protocolVersion:4,clean:true,keepalive:35,reconnectPeriod:5000,connectTimeout:12000,resubscribe:false,clientId:'ndf_'+crypto.randomUUID().slice(0,16)});
 c.on('connect',()=>{
 if(client!==c)return;
 sessionStart=Date.now();last=0;values.clear();online=null;
 c.subscribe('BSB-LAN/#',{qos:0},(err,granted)=>{
 if(client!==c||!c.connected)return;
 if(err||!(granted?.[0]?.qos<128))return stop('Odběr témat nebyl potvrzen. Zkontrolujte oprávnění účtu.');
 subscribed=true;by('heatError').textContent='';render()
 })
 });
 c.on('error',e=>{
 if(client!==c)return;
 if([4,5,134,135].includes(e.code))stop('Přihlášení bylo odmítnuto. Zkontrolujte účet a heslo.');
 else by('heatError').textContent='Spojení se nezdařilo. Zkouším znovu…'
 });
 c.on('close',()=>{if(client===c){subscribed=false;online=null;values.delete('dt');render()}});
 c.on('message',(topic,data,packet)=>{if(client===c)receive(topic,data,packet)});
 render()
 }catch{stop('Spojení se nepodařilo spustit. Zkontrolujte načtení aplikace přes HTTPS.')}
}
window.outdoor34=()=>{const v=values.get(8700);return client&&subscribed&&online!==false&&v&&!v.saved&&v.t>=sessionStart?{t:v.t,n:v.n}:null};
function gasArchive(){
 if(!H30.profile.owner&&!['energy','history','heat'].every(k=>H30.profile.rights.includes(k)))return;
 const panel=document.createElement('details');panel.innerHTML='<summary>Odečty plynu a náklady</summary><p>Odhad kotle v kWh a hlavní plynoměr v m³. Pomlčka znamená chybějící odečet.</p><div style="overflow:auto"><table style="text-align:right;width:100%;border-spacing:10px"><thead><tr><th>Datum</th><th>Topení</th><th>TV</th><th>Celkem</th><th>m³</th><th>Zdroj</th></tr></thead><tbody></tbody></table></div><p>Vyberte dva odečty. Cena zahrnuje jen spotřebu bez stálého platu. Převodní koeficient najdete na vyúčtování.</p><div class="heatRow"><label>Od <select></select></label><label>Do <select></select></label></div><div class="heatRow"><label>Kč/kWh <input type="text" inputmode="decimal" size="8"></label><label>kWh/m³ <input type="text" inputmode="decimal" size="8"></label></div><p role="status"></p>';
 root.append(panel);let status=panel.querySelector('[role=status]'),busy=false;
 panel.ontoggle=async()=>{
 if(!panel.open||busy)return;busy=true;status.textContent='Načítám odečty…';
 try{
 const rows=await H30.rpc('gas_archive'),[a,b]=panel.querySelectorAll('select'),[price,coef]=panel.querySelectorAll('input');
 const out=n=>Number.isFinite(n)?n.toLocaleString('cs-CZ',{maximumFractionDigits:3}):'—';
 let options=[];
 for(let original of rows){const r={...original};for(const k of ['heat','water','total','meter'])if(typeof r[k]==='string'&&r[k].trim())r[k]=Number(r[k]);
 const tr=panel.querySelector('tbody').insertRow(),date=r.d.split('-').reverse().join('.')+(r.t?' '+r.t:'');
 for(let s of [date,out(r.heat),out(r.water),out(r.total),out(r.meter),r.source])tr.insertCell().textContent=s;
 if(Number.isFinite(r.total)){for(let sel of [a,b])sel.add(new Option(date,String(options.length)));options.push(r)}
 }
 if(options.length<2){status.textContent='Chybí dvojice odečtů.';return}
 a.value=String(Math.max(0,options.findIndex(r=>Number.isFinite(r.meter))));b.value=String(options.length-1);
 const positive=e=>{let s=e.value.trim().replace(',','.');return /^\d+(\.\d+)?$/.test(s)&&Number(s)>0?Number(s):null};
 function calc(){
 const x=options[a.value],y=options[b.value],rate=positive(price),factor=positive(coef);
 if(+a.value>=+b.value||y.total<x.total){status.textContent='Vyberte postupně dva odečty bez resetu.';return}
 let diff=k=>Number.isFinite(x[k])&&Number.isFinite(y[k])&&y[k]>=x[k]?y[k]-x[k]:null;
 const cost=n=>out(n)+' kWh'+(rate&&n!==null?' ('+fmt(rate*n)+' Kč)':'');
 let m=diff('meter'),total=diff('total'),lines=['Celkem '+cost(total),'Vytápění '+cost(diff('heat')),'TV '+cost(diff('water'))];
 if(m!==null){lines.push('Plynoměr '+out(m)+' m³');if(factor)lines.push('Rozdíl kotel − plynoměr '+out(total-m*factor)+' kWh')}
 if(x.source.includes('ověřit')||y.source.includes('ověřit'))lines.push('Předběžné porovnání, viz zdroj odečtu');
 if(x.t&&y.t&&x.d.slice(0,7)===y.d.slice(0,7)){
 const ms=r=>Date.parse(r.d+'T'+r.t+'Z'),days=(ms(y)-ms(x))/86400000;
 if(days>=1&&rate)lines.push('Průměr za 24 h '+fmt(total*rate/days)+' Kč');
 }
 if(rate&&x.d.slice(0,7)===y.d.slice(0,7))lines.push('V měsíci '+x.d.slice(0,7)+' je započten jen vybraný úsek');
 if(total>0){const heat=diff('heat'),water=diff('water');if(heat!==null&&water!==null&&Math.abs(heat+water-total)<=2)lines.push('Podíl vytápění '+fmt(100*heat/total)+' % · TV '+fmt(100*water/total)+' %');}
 lines.push('Celé dny a měsíce bez hraničních odečtů nelze vyčíslit.');
 status.textContent=lines.join(' · ')
 }
 panel.oninput=calc;calc()
 }catch{status.textContent='Historie není dostupná.';busy=false}
 }
}
window.showHeating=()=>{
 if(ready){render();syncLive();graph();return}
 root.innerHTML='<section class="heatHead"><small>Vytápění · BRÖTJE EcoTherm Plus WGB-K 20 H</small><h2>Plynový kotel</h2><div class="heatRow"><span class="badge" role="status" id="heatState"></span></div><p id="heatTime"></p><small>Pouze čtení · BSB-LAN → EMQX → databáze domu</small></section>'+
 '<section><h3>Schéma kotle</h3><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;text-align:center"><div style="border:3px solid #d65340;border-radius:12px;padding:12px;flex:1;min-width:100px">Teplota kotle →<br><strong id="heatFlow">—</strong></div><div style="border:2px solid currentColor;border-radius:16px;padding:16px;flex:1;min-width:120px"><strong>BRÖTJE</strong><br><span id="heatFlameIcon" class="ndf-flame" aria-hidden="true">♨</span> Hořák: <span id="heatBurn">—</span><br><span id="heatPumpIcon" class="ndf-pump" aria-hidden="true">✣</span> Čerpadlo: <span id="heatPump">—</span></div><div style="border:3px solid #428bd5;border-radius:12px;padding:12px;flex:1;min-width:100px">← Zpátečka<br><strong id="heatReturn">—</strong></div></div><p id="heatCond"></p><small>Orientační posouzení podle teploty zpátečky, nikoli měření účinnosti.</small></section>'+
 '<section><div class="heatRow"><h3>Historie měření</h3><select aria-label="Období" id="heatSpan"><option value="1">1 hodina</option><option value="24">24 hodin</option><option value="168">7 dní</option><option value="720">Měsíc · 30 dní</option><option value="8760">Rok · 365 dní</option></select></div><select aria-label="Veličina" id="heatSeries"><option value="combined">Kotel + zpátečka + ΔT</option>'+groups.map(([group,rows])=>'<optgroup label="'+group+'">'+rows.filter(r=>!['stav','kód'].includes(r[2])).map(([id,name])=>'<option value="'+id+'" '+(id===8700?'selected':'')+'>'+name+'</option>').join('')+'</optgroup>').join('')+'</select><canvas hidden id="heatPlot"></canvas><p id="heatSummary"></p><small id="heatDB">Historie z centrální databáze.</small></section>'+
 '<small>Živé hodnoty: limit 90 s. Parametry přenášené po 10 minutách: limit 12 min. Zprávy uložené na serveru nemají čas měření. Do grafu vstupují jen živé vzorky.</small>'+
 groups.map(([name,rows])=>'<h3 class="hgroup">'+name+'</h3><div class="meters">'+rows.map(([id,title,unit,style])=>'<div class="meter '+(style||'')+'"><span>'+title+'</span><strong id="hv'+id+'"></strong><small id="hm'+id+'"></small></div>').join('')+'</div>').join('')+
 '<p><small>ΔT vyžaduje dvě živé teploty přijaté do 15 s od sebe. Čítače modulu jsou oddělené od celoživotních údajů kotle.</small></p><a href="kotel/index.html">Otevřít původní deník kotle</a>';

 ready=true;gasArchive();
 const style=document.createElement('style');style.textContent='.ndf-flame,.ndf-pump{display:inline-block;opacity:.35}.ndf-flame.ndf-active{color:#ef7840;opacity:1;animation:ndfFlame .7s ease-in-out infinite alternate}.ndf-pump.ndf-active{color:#428bd5;opacity:1;animation:ndfSpin 1.4s linear infinite}@keyframes ndfFlame{to{transform:scale(1.25);filter:brightness(1.4)}}@keyframes ndfSpin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.ndf-active{animation:none!important}}';root.append(style);
 if(H30.profile.owner){
 const panel=document.createElement('details');panel.innerHTML='<summary>Přímé čtení MQTT · záložní připojení</summary><p>Pro diagnostiku správce. Přímé vzorky této relace doplní graf dočasně.</p><form id="heatLogin"><label>Účet MQTT<input id="heatUser" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>Heslo MQTT<input id="heatPassword" type="password" autocomplete="current-password" required></label><button>Připojit</button></form><p id="heatError" role="alert"></p><button hidden id="heatStop">Odpojit přímé čtení</button>';root.querySelector('section').append(panel);by('heatLogin').onsubmit=start;by('heatStop').onclick=()=>stop()
 }
 if(!H30.profile.owner){
 root.querySelector('a').remove();
 if(!H30.profile.rights.includes('history'))by('heatSeries').closest('section').hidden=true
 }
 by('heatSpan').onchange=by('heatSeries').onchange=graph;
 window.addEventListener('resize',()=>{clearTimeout(paintTimer);paintTimer=setTimeout(graph,400)});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncLive();graph()}});
 setInterval(render,3000);setInterval(()=>{if(!document.hidden)syncLive()},30000);setInterval(()=>{if(!document.hidden)graph()},60000);
 render();syncLive();graph()
}
})();