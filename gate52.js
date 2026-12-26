(()=>{
'use strict';
const VERZE=window.NDF_VERZE='1.0.52 r23';
{const g=document.querySelector('#gate30 small');if(g)g.textContent='NÁŠ DŮM FULNEK · '+VERZE}
const cfg={url:'https://jhtqnvamwscjhmorqhvy.supabase.co',key:'sb_publishable_9EvFiaWYuwIsPAKg3X_0Jg_rxmMw704'}, $=id=>document.getElementById(id), diary=location.pathname.includes('/kotel/'),base=diary?'../':'./';
const labels={heat:'Vytápění',history:'Historie vytápění',energy:'Energie',service:'Revize',diary:'Deník kotle'};
const invited=/#.*type=(invite|recovery)/.test(location.hash);
const trusted='ndf30.trust', token='ndf30.auth';
let c,profile,loaded=false;
const area=localStorage.getItem(trusted)==='yes'?localStorage:sessionStorage;
const setClient=store=>supabase.createClient(cfg.url,cfg.key,{auth:{storage:store,storageKey:token,detectSessionInUrl:invited,autoRefreshToken:true,persistSession:true}});
c=setClient(area);
const rpc=async(name,args={})=>{const {data,error}=await c.rpc('home_'+name,args);if(error)throw error;return data};
const node=(tag,parent,txt,cls)=>{let n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;parent.append(n);return n};
function button(p,t,fn){let n=node('button',p,t,'alt');n.type='button';n.onclick=async()=>{n.disabled=true;try{await fn()}catch{alert('Akci nelze dokončit. Ověřte připojení a oprávnění.')}finally{n.disabled=false}};return n}
function lock(){document.body.replaceChildren();location.reload()}
async function logout(){
 document.body.replaceChildren();try{await c.auth.signOut({scope:'local'})}finally{for(let a of [sessionStorage,localStorage])a.removeItem(token);localStorage.removeItem(trusted);location.replace(base+'index.html')}
}
function vault(key){
 const bin=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0)),enc=new TextEncoder(),dec=new TextDecoder(),bytes=Uint8Array.from(key.match(/../g),x=>parseInt(x,16));
 function encode(a){let s='';for(let i=0;i<a.length;i+=16000)s+=String.fromCharCode(...a.subarray(i,i+16000));return btoa(s)}
 const box={getItem(k){return this.unseal(k,localStorage.getItem('ndf30.'+k))},unseal(k,s){if(!s)return null;let b=bin(s);return dec.decode(HomeCipher.gcm(bytes,b.subarray(0,12),enc.encode(k)).decrypt(b.subarray(12)))},
 setItem(k,s){localStorage.setItem('ndf30.'+k,this.seal(k,s))},seal(k,s){let iv=crypto.getRandomValues(new Uint8Array(12)),body=HomeCipher.gcm(bytes,iv,enc.encode(k)).encrypt(enc.encode(s)),buf=new Uint8Array(body.length+12);buf.set(iv);buf.set(body,12);return encode(buf)},
 removeItem(k){localStorage.removeItem('ndf30.'+k)}};
 for(const k of ['nas-dum-v1','nas-dum-versions-v1','nas-dum-sync-v1','fulnek-heating-v1','heating-versions-v2']){
 const s=localStorage.getItem(k);if(s!==null&&box.getItem(k)===null){box.setItem(k,s);if(box.getItem(k)===s)localStorage.removeItem(k)}
 }
 return box
}
function rights(host,selected=[]){let a=[];for(let [k,label] of Object.entries(labels)){let l=node('label',host,null,'hcheck'),i=node('input',l);i.type='checkbox';i.checked=selected.includes(k);l.append(label);a.push([k,i])}return ()=>a.filter(x=>x[1].checked).map(x=>x[0])}
async function admin(){
 const host=$('ndfAdmin');let data=await rpc('admin');host.replaceChildren();
 node('h2',host,'Domácnost a zařízení');node('p',host,'Databáze SQL '+(data.bytes/1e6).toFixed(1)+' MB · za 24 h přijato '+data.samples+' měření.');
 const usage=await rpc('usage');node('p',host,'Příchozí zprávy za měsíc '+usage.month+' · denní tempo × 31 = '+(usage.day*31)+' z 1 000 000 akcí EMQX. '+(usage.day*31>=700000?'Pozor na limit. ':'')+'Odhad podle přijatých zpráv. Zkontrolujte i provoz u poskytovatelů.');let form=node('section',host);node('h3',form,'Přidat člena');let email=node('input',form);email.type='email';email.placeholder='E-mail člena';let pick=rights(form);
 button(form,'Přidat ověřený účet',async()=>{await rpc('admin',{op:'add',mail:email.value,perms:pick()});await admin()});
 button(form,'Poslat pozvánku',async()=>{if(!email.value||!email.reportValidity()||!confirm('Odeslat pozvánku na '+email.value+'?'))return;
 const {error}=await c.functions.invoke('home-invite',{body:{email:email.value,rights:pick()}});if(error)return alert('Pozvánka nebyla potvrzena. Ověřte, zda účet existuje a zda Supabase povoluje doručení na tuto adresu.');await admin()});
 for(let u of data.users){let card=node('section',host);node('h3',card,u.email);
 if(u.role==='member'){let get=rights(card,u.rights);button(card,'Uložit práva',async()=>{await rpc('admin',{op:'rights',subject:u.uid,perms:get()});await admin()});button(card,'Odebrat uživatele',async()=>{if(confirm('Odebrat přístup '+u.email+'?')){await rpc('admin',{op:'remove',subject:u.uid});await admin()}})}
 else node('small',card,'Hlavní správce');
 for(let s of (data.sessions||[]).filter(s=>s.uid===u.uid)){let row=node('p',card,s.label+' · '+new Date(s.seen).toLocaleString('cs-CZ'));if(s.sid===profile.sid)row.append(' · toto zařízení');else button(row,'Odpojit zařízení',async()=>{if(confirm('Zablokovat tuto relaci?')){await rpc('admin',{op:'block',subject:s.sid});await admin()}})}
 }
 if(profile.owner){const dev=node('section',host);node('h3',dev,'Zařízení pro povely RW1');try{await (await import('./rw1.mjs')).zarizeni(dev,{node,button})}catch{node('p',dev,'Správa zařízení není dostupná.')}}
}
async function protectHistory(){
 if(!indexedDB.databases||!(await indexedDB.databases()).some(x=>x.name==='nas-dum-fulnek-boiler-1'))return;
 return new Promise((ok,no)=>{const r=indexedDB.open('nas-dum-fulnek-boiler-1');r.onerror=no;r.onsuccess=()=>{
 const db=r.result;if(!db.objectStoreNames.contains('samples')){db.close();return ok()}
 const tx=db.transaction('samples','readwrite'),cursor=tx.objectStore('samples').openCursor();
 cursor.onsuccess=()=>{const c=cursor.result;if(!c)return;
 if(!c.value.sealed){const json=JSON.stringify(c.value),sealed=homeVault.seal('reading'+c.key,json);
 if(homeVault.unseal('reading'+c.key,sealed)!==json)return tx.abort();c.update({t:c.key,sealed})}
 c.continue()};tx.oncomplete=ok;tx.onabort=no;db.close()}})
}
async function member(){
 const panel=$('member30');panel.replaceChildren();node('h2',panel,'Přehled domácnosti');node('small',panel,'Pouze čtení');
 if(profile.rights.includes('heat')){$('heatingPanel').hidden=false;window.showHeating()}
 if(!profile.rights.some(x=>['service','energy','diary'].includes(x)))return;
 const d=await rpc('data');
 function table(title,arr){let s=node('section',panel);node('h3',s,title);if(!arr?.length)return node('p',s,'Bez záznamů');for(let r of [...arr].reverse()){let p=node('p',s);for(let [k,v] of Object.entries(r))if(k!=='id'&&v!=null&&typeof v!=='object')node('span',p,(({dt:'Datum',date:'Datum',name:'Název',value:'Stav',due:'Termín',note:'Poznámka'})[k]||k)+' '+v+'  ')}}
 if(d.energy)for(let [k,e] of Object.entries(d.energy))table(({gas:'Plyn · m³',electric:'Elektřina · kWh',water:'Voda · m³'})[k]||k,e.rows);
 if(d.services)table('Revize',d.services);
 if(d.diary){table('Deník kotle',d.diary.rows);node('p',panel,d.diary.notes||'')}
}
const label=()=>localStorage.getItem('ndf30.label')||navigator.platform+' · '+(navigator.userAgent.includes('Chrome')?'Chrome':'Prohlížeč');
function script(path){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=base+path;s.onload=ok;s.onerror=no;document.body.append(s)})}
function settings33(email){
 const strip=$('strip30'),install=strip.querySelector('.install32'),host=$('ndfAdmin');
 const panel=node('section',strip.parentElement,null,'prefs33');
 strip.after(panel);panel.id='prefs33';panel.hidden=true;
 const gear=button(strip,'⚙',()=>toggle(panel.hidden));gear.classList.add('settingsGear40');gear.title='Nastavení';gear.setAttribute('aria-label','Nastavení');
 gear.setAttribute('aria-controls',panel.id);
 function toggle(open){
  panel.hidden=!open;gear.setAttribute('aria-expanded',String(open));
  if(!open){host.hidden=true;gear.focus()}
 }
 toggle(false);
 const head=node('div',panel,null,'prefsTop');
 node('h2',head,'Nastavení');button(head,'Zavřít',()=>toggle(false));
 const account=node('div',panel,null,'account33');
 node('strong',account,email);node('small',account,(profile.owner?'Hlavní správce':'Člen domácnosti')+' · Verze '+VERZE);
 const info=install.nextElementSibling;panel.append(install);if(info?.classList.contains('installed33'))panel.append(info);
 if(profile.owner){
  const grid=node('div',panel,null,'actions33');
  const route=path=>{toggle(false);if(diary)location.assign('../index.html#'+path);else{navigate(path);$('view').scrollIntoView({block:'start'})}};
  button(grid,'Uživatelé, oprávnění a zařízení',async()=>{
   if(!host.hidden){host.hidden=true;return}
   if(!await rpc('admin_check'))throw Error();
   await admin();host.hidden=false;host.scrollIntoView({block:'start'})
  });
  button(grid,'Zálohy a obnova',()=>route('backup'));
  button(grid,'Revize a servis',()=>route('services'));
  const sync=button(grid,'Synchronizovat',async()=>{
   if(diary){$('cloudRetry').click();toggle(false);$('cloudStatus').scrollIntoView();return}
   await flush();sync.textContent=$('cloudState').textContent||'Synchronizovat'
  });
  if(!diary)$('syncNow').hidden=true;
  const section=title=>{const box=node('details',panel);node('summary',box,title);return box};
  const look=section('Vzhled');
  const size=node('select',look);size.setAttribute('aria-label','Velikost textu');
  for(const [v,t] of [['100','Výchozí velikost'],['112','Větší text'],['125','Velký text']])size.add(new Option(t,v));
  size.value=['112','125'].includes(localStorage.getItem('ndf33.size'))?localStorage.getItem('ndf33.size'):'100';
  function apply(){document.body.style.fontSize=16*Number(size.value)/100+'px'}
  size.onchange=()=>{localStorage.setItem('ndf33.size',size.value);apply()};apply();
  const tech=section('Technické nastavení');
  for(const [key,title] of [['electric','Elektřina'],['gas','Plyn'],['water','Voda']])button(tech,title,()=>route('settings:'+key));
  button(tech,'Vytápění a MQTT',()=>{toggle(false);if(diary)location.assign('../index.html#heating');else{navigate('heating');const box=$('heatingPanel').querySelector('details');if(box)box.open=true;$('heatingPanel').scrollIntoView()}});
  const diag=section('Diagnostika');
  const result=node('p',diag,'Ověřte spojení s databází a poslední příjem měření.');
  button(diag,'Zkontrolovat spojení',async()=>{
   result.textContent='Kontroluji spojení…';
   try{const [usage,live]=await Promise.all([rpc('usage'),rpc('live')]);
   const t=Math.max(0,...Object.values(live).filter(a=>Number.isFinite(a[1])).map(a=>a[0]));
   result.textContent='Databáze dostupná · zprávy za 24 h '+usage.day+' · '+(t?'poslední příjem '+new Date(t).toLocaleString('cs-CZ'):'zatím bez platných měření')+' · PWA '+(navigator.serviceWorker?.controller?'aktivní':'čeká na aktivaci')}
   catch{result.textContent='Kontrola selhala. Ověřte připojení a přihlášení.'}
  });
 }
 button(panel,'Odhlásit se',logout);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden&&!$('help32').open)toggle(false)});
 if(!diary){$('accountEmail40').textContent=email;if(!profile.owner){$('cloudState').textContent='Cloud: připojen';$('cloudState').dataset.state='ok'}}
 strip.hidden=false
}
async function open(){
 const {data}=await c.auth.getSession();if(!data.session)throw Error('login');
 profile=await rpc('session',{label:label()});
 if(invited){$('enter30').hidden=true;$('new30').hidden=false;return}
 if(diary&&!profile.owner){location.replace(base+'index.html');return}
 if(profile.owner){
 window.homeVault=vault(await rpc('local_key'));await protectHistory();
 for(let k of ['nas-dum-auth-','heating-auth-'])localStorage.removeItem(k+new URL(cfg.url).hostname);
 if(diary&&!window.homeVault.getItem('fulnek-heating-v1')){
 const latest=await rpc('diary');if(latest?.payload){window.homeVault.setItem('fulnek-heating-v1',JSON.stringify(latest.payload));window.homeVault.setItem('ndf-diary-mark',JSON.stringify(latest))}
 }
}
 window.H30={c,cfg,rpc,profile,logout};
 if(profile.owner){if(diary){await script('kotel/diary30.js');await script('kotel/backup30.js')}else await script('app-1.0.52.js');$('main30').hidden=false}
 else{$('main30').hidden=false;for(let el of $('main30').children)if(!['heatingPanel','member30'].includes(el.id))el.hidden=true;await member()}
 settings33(data.session.user.email);$('gate30').remove();loaded=true;
 let busy=false;
 async function check(){if(busy)return;busy=true;try{if(!(await c.auth.getSession()).data.session)return lock();let p=await rpc('session',{label:label()});if(JSON.stringify(p)!==JSON.stringify(profile))return lock();if(!profile.owner&&!diary)await member();$('private30').hidden=false}catch{lock()}finally{busy=false}}
 setInterval(check,30000);window.addEventListener('offline',lock);window.addEventListener('storage',e=>{if(e.key===token&&!e.newValue)lock()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)$('private30').hidden=true;else check()});
 window.addEventListener('pageshow',e=>{if(e.persisted)lock()});window.addEventListener('pagehide',()=>{$('private30').hidden=true});
}
function err(e){if(loaded)return lock();$('msg30').textContent=e.message==='login'?'Přihlaste se účtem domácnosti.':e.code==='42501'?'Přístup nebyl schválen nebo byla relace odebrána.':'Přihlášení se nezdařilo. Ověřte údaje a připojení.';$('enter30').hidden=false}
$('enter30').onsubmit=async e=>{e.preventDefault();let b=$('submit30');b.disabled=true;try{
 const trust=$('trust30').checked;localStorage.setItem(trusted,trust?'yes':'no');localStorage.setItem('ndf30.label',$('device30').value.trim().slice(0,60)||label());
 c.auth.stopAutoRefresh();for(let s of [localStorage,sessionStorage])s.removeItem(token);
 c=setClient(trust?localStorage:sessionStorage);let password=$('pass30').value;$('pass30').value='';
 const {error}=await c.auth.signInWithPassword({email:$('mail30').value.trim(),password});if(error)throw error;await open()
 }catch(e){err(e)}finally{b.disabled=false}};
$('new30').onsubmit=async e=>{e.preventDefault();let {error}=await c.auth.updateUser({password:$('newpass30').value});if(error)$('msg30').textContent='Heslo nelze nastavit.';else location.replace(base+'index.html')};
if('serviceWorker' in navigator){
 const sw=navigator.serviceWorker;
 let prior=sw.controller,checked=0;
 sw.addEventListener('controllerchange',()=>{
 if(!prior||prior===sw.controller)return;
 prior=sw.controller;
 if(!loaded&&!invited&&!$('pass30')?.value&&!$('mail30')?.value)location.reload()
 });
 sw.register(base+'sw.js',{updateViaCache:'none'}).then(reg=>{
 const check=()=>{if(!document.hidden&&navigator.onLine&&Date.now()-checked>900000){checked=Date.now();reg.update().catch(()=>{})}};
 check();document.addEventListener('visibilitychange',check);window.addEventListener('online',check);
 }).catch(()=>{})
}
open().catch(err)
})();
