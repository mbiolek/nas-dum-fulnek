(()=>{
'use strict';
const by=id=>document.getElementById(id),root=by('heatingPanel'), broker='wss://cd4f6f73.aka.eu-central-1.emqxsl.com:8084/mqtt';
const groups=[
 ['Topná voda',[[8310,'Výstup kotle','°C','hot'],[8314,'Zpátečka','°C','cold'],['dt','Rozdíl ΔT','K'],[8743,'Náběh okruhu 1','°C'],[8744,'Cíl okruhu 1','°C'],[8830,'Teplá užitková voda','°C'],[8831,'Cíl TUV','°C']]],
 ['Dům a okolí',[[8700,'Venkovní teplota','°C'],[8740,'Pokojová teplota','°C'],[8741,'Požadovaná pokojová','°C'],[710,'Nastavení komfortu','°C']]],
 ['Provoz kotle',[[8005,'Stav kotle','stav'],[8009,'Hořák','stav'],[8326,'Modulace','%'],[8304,'Čerpadlo kotle','stav'],[8730,'Čerpadlo okruhu 1','stav'],[8000,'Topný okruh 1','stav'],[8330,'Provoz hořáku','h'],[8331,'Starty hořáku','×'],[8003,'Ohřev TUV','stav']]],
 ['Energie plynu',[[8380,'Celkem','kWh'],[8378,'Vytápění','kWh'],[8379,'Ohřev vody','kWh']]],
 ['Poruchy a údržba',[[10196,'Hlášení regulátoru','kód','wide'],[10199,'Údržba','kód','wide'],[6700,'Porucha kotle','kód'],[10198,'Rozšířený kód','kód'],[10197,'Priorita','kód']]],
 ['Čítače Olimexu od spuštění',[[20000,'Běh hořáku','s'],[20001,'Starty hořáku','×'],[20004,'Ohřev TUV','s'],[20005,'Cykly TUV','×']]]
];
const list=groups.flatMap(g=>g[1]), defs=new Map(list.map(row=>[row[0],row])), values=new Map();
const fmt=v=>v.toLocaleString('cs-CZ',{maximumFractionDigits:2}), clock=t=>new Date(t).toLocaleTimeString('cs-CZ'), stale=90000;
let sessionStart=0, client=null, subscribed=false, online=null,last=0,db,ready=false,chartSeq=0,paintTimer;
const day=86400000;
function failDB(){by('heatDB').textContent='Historii nelze uložit v tomto prohlížeči.'}
function openHistory(){
 try{
 const op=indexedDB.open('nas-dum-fulnek-boiler-1',1);
 op.onupgradeneeded=()=>op.result.createObjectStore('samples',{keyPath:'t'});
 op.onerror=failDB;
 op.onsuccess=()=>{db=op.result;db.onversionchange=()=>{db.close();db=null};prune();graph()};
 }catch{failDB()}
}
function prune(){
 if(!db)return;
 try{db.transaction('samples','readwrite').objectStore('samples').delete(IDBKeyRange.upperBound(Date.now()-7*day))}catch{failDB()}
}
function record(id,v,at){
 if(!db)return;
 try{
 const t=Math.floor(at/30000)*30000,tx=db.transaction('samples','readwrite'),os=tx.objectStore('samples'),req=os.get(t);
 tx.onabort=failDB;
 req.onsuccess=()=>os.put({...req.result,t,[id]:v});
 if(String(id)===by('heatSeries').value)tx.oncomplete=()=>{clearTimeout(paintTimer);paintTimer=setTimeout(graph,400)};
 }catch{failDB()}
}
function graph(){
 if(!db||root.hidden)return;
 const seq=++chartSeq, id=by('heatSeries').value, span=Number(by('heatSpan').value)*3600000, now=Date.now();
 const req=db.transaction('samples').objectStore('samples').getAll(IDBKeyRange.bound(now-span,now));
 req.onerror=failDB;
 req.onsuccess=()=>{
 if(seq!==chartSeq||root.hidden)return;
 const pts=req.result.filter(p=>Number.isFinite(p[id])), canvas=by('heatPlot'), note=by('heatSummary');
 canvas.hidden=!pts.length;
 if(!pts.length){note.textContent='Pro zvolené období nejsou dostupná živá měření.';return}
 const unit=defs.get(id==='dt'?id:Number(id))[2], lastPoint=pts.at(-1), min=Math.min(...pts.map(p=>p[id])),max=Math.max(...pts.map(p=>p[id]));
 note.textContent='Min. '+fmt(min)+' · Max. '+fmt(max)+' '+unit+' · Poslední bod '+new Date(lastPoint.t).toLocaleString('cs-CZ')+' · Vzorky '+pts.length;
 const w=canvas.clientWidth,h=210,d=Math.min(devicePixelRatio||1,2),ctx=canvas.getContext('2d');canvas.width=w*d;canvas.height=h*d;ctx.scale(d,d);
 const dark=matchMedia('(prefers-color-scheme:dark)').matches,ink=dark?'#bbd7df':'#526970',color=id==='8310'?(dark?'#ff9284':'#c33924'):id==='8314'?(dark?'#80bcff':'#1865b9'):(dark?'#55dbb9':'#11786a');
 let pad=Math.max((max-min)*.1,.5),lo=min-pad,hi=max+pad;
 ctx.font='12px system-ui';ctx.fillStyle=ink;
 const left=Math.max(42,...[lo,hi].map(x=>ctx.measureText(fmt(x)).width+6)),right=w-10;
 const x=t=>left+(t-now+span)/span*(right-left),y=v=>170-150*(v-lo)/(hi-lo);
 for(let i=0;i<4;i++){let v=lo+i*(hi-lo)/3;ctx.fillText(fmt(v),0,y(v)+4);ctx.strokeStyle=dark?'#365157':'#d8e6e5';ctx.beginPath();ctx.moveTo(left,y(v));ctx.lineTo(right,y(v));ctx.stroke()}
 for(let i=0;i<=2;i++){let t=now-span+i*span/2;ctx.textAlign=['left','center','right'][i];ctx.fillText(span>day?new Date(t).toLocaleDateString('cs-CZ',{day:'numeric',month:'numeric'}):new Date(t).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'}),x(t),196)}
 ctx.lineWidth=2;ctx.strokeStyle=ctx.fillStyle=color;ctx.beginPath();
 pts.forEach((p,i)=>{if(!i||p.t-pts[i-1].t>stale)ctx.moveTo(x(p.t),y(p[id]));else ctx.lineTo(x(p.t),y(p[id]))});ctx.stroke();
 pts.forEach((p,i)=>{if(i===pts.length-1||!i||p.t-pts[i-1].t>stale){ctx.beginPath();ctx.arc(x(p.t),y(p[id]),3,0,Math.PI*2);ctx.fill()}});
 };
}
function render(){
 if(!ready||root.hidden)return;
 const now=Date.now(),fresh=subscribed&&online!==false&&last>=sessionStart&&last&&now-last<stale;
 by('heatState').textContent=!client?'Odpojeno':!subscribed?'Připojování k EMQX…':online===false?'EMQX připojeno · Olimex offline':fresh?'Živá data · EMQX':last?'Bez čerstvých dat':'EMQX připojeno · čekám na živá data';
 by('heatState').classList.toggle('live',!!fresh);
 by('heatTime').textContent='Poslední měření (čas příjmu) '+(last?new Date(last).toLocaleString('cs-CZ'):'—');
 by('heatLogin').hidden=!!client;by('heatStop').hidden=!client;
 for(const [id,title,unit] of list){
 const v=values.get(id),out=by('hv'+id),meta=by('hm'+id);
 let old=v&&(!subscribed||online===false||v.t<sessionStart||now-v.t>=stale);
 let valid=v&&(id!=='dt'||(!old&&now-v.first<stale));
 out.classList.toggle('miss',!valid||old||v?.saved);
 if(!valid){out.textContent='Nedostupné';meta.textContent=v?'Poslední příjem '+clock(v.t):id==='dt'?'Výstup − zpátečka':'Parametr '+id;continue}
 let label=fmt(v.n)+(unit==='stav'||unit==='kód'?'':' '+unit);
 if(unit==='stav')label=v.desc||([8304,8730].includes(id)&&[0,1].includes(v.n)?['Vypnuto','Zapnuto'][v.n]:'Kód '+v.n);
 if(unit==='kód'&&id!==10197)label=v.n===0?'Kód 0':id===10196&&v.n===105?'105 · Hlášení údržby':id===10199&&v.n===3?'3 · Překročen interval údržby':v.desc?v.n+' · '+v.desc:'Kód '+v.n;
 out.textContent=label;
 meta.textContent=old?'Zastaralé · příjem '+new Date(v.t).toLocaleString('cs-CZ'):v.saved?'Uložená zpráva · stáří neznámé':(id==='dt'?'Výpočet':id)+' · '+clock(v.t);
 }
}

function receive(topic,bytes,packet){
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
 by('heatError').textContent=message;render()
}
function start(event){
 event.preventDefault();event.stopPropagation();
 if(client)return;
 const username=by('heatUser').value.trim(),password=by('heatPassword').value;
 if(!username||!password)return;
 by('heatPassword').value='';by('heatError').textContent='';
 try{
 const c=client=window.mqtt.connect(broker,{username,password,protocolVersion:4,clean:true,keepalive:35,reconnectPeriod:5000,connectTimeout:12000,resubscribe:false,clientId:'ndf_'+crypto.randomUUID().slice(0,16)});
 c.on('connect',()=>{
 if(client!==c)return;
 sessionStart=Date.now();online=null;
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
window.showHeating=()=>{
 if(ready){render();graph();return}
 root.innerHTML='<section class="heatHead"><small>Vytápění · BRÖTJE EcoTherm Plus WGB-K 20 H</small><h2>Plynový kotel</h2><div class="heatRow"><span class="badge" role="status" id="heatState"></span><button hidden id="heatStop">Odpojit</button></div><p id="heatTime"></p><form id="heatLogin"><label>Účet MQTT<input id="heatUser" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>Heslo MQTT<input id="heatPassword" type="password" autocomplete="current-password" required></label><button>Připojit</button></form><p id="heatError" role="alert"></p><small>Pouze čtení · TLS · 30 s. Aplikace uchovává přihlášení jen v paměti otevřené stránky.</small></section>'+
 '<section><div class="heatRow"><h3>Historie měření</h3><select aria-label="Období" id="heatSpan"><option value="1">1 hodina</option><option value="24">24 hodin</option><option value="168">7 dní</option></select></div><select aria-label="Veličina" id="heatSeries">'+groups.map(([group,rows])=>'<optgroup label="'+group+'">'+rows.filter(r=>!['stav','kód'].includes(r[2])).map(([id,name])=>'<option value="'+id+'" '+(id===8700?'selected':'')+'>'+name+'</option>').join('')+'</optgroup>').join('')+'</select><canvas hidden id="heatPlot"></canvas><p id="heatSummary"></p><small id="heatDB">Záznam na tomto zařízení za posledních 7 dní. Při zavření nebo uspání aplikace mohou vzniknout mezery.</small></section>'+
 '<small>Po 90 s bez nové hodnoty je údaj zastaralý. Zprávy uložené na serveru nemají čas měření. Do grafu vstupují jen živé vzorky.</small>'+
 groups.map(([name,rows])=>'<h3 class="hgroup">'+name+'</h3><div class="meters">'+rows.map(([id,title,unit,style])=>'<div class="meter '+(style||'')+'"><span>'+title+'</span><strong id="hv'+id+'"></strong><small id="hm'+id+'"></small></div>').join('')+'</div>').join('')+
 '<p><small>ΔT vyžaduje dvě živé teploty přijaté do 15 s od sebe. Čítače modulu jsou oddělené od celoživotních údajů kotle.</small></p><a href="kotel/index.html">Otevřít původní deník kotle</a>';
 ready=true;by('heatLogin').onsubmit=start;by('heatStop').onclick=()=>stop();
 by('heatSpan').onchange=by('heatSeries').onchange=graph;
 window.addEventListener('resize',graph);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){render();graph()}});
 setInterval(render,3000);setInterval(prune,3600000);setInterval(graph,60000);
 openHistory();render()
}
})();
