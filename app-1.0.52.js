'use strict';
const $=id=>document.getElementById(id), K='nas-dum-v1', V='nas-dum-versions-v1', B='fulnek-heating-v1', C='nas-dum-cloud-v1';
const info={electric:{name:'Elektřina',unit:'kWh'},water:{name:'Voda',unit:'m³'},gas:{name:'Plyn',unit:'m³'}};
const fresh=()=>({schema:1,energy:Object.fromEntries(Object.keys(info).map(k=>[k,{rows:[],tariffs:[],reminder:1}])),services:[]});
function get(k,d){try{return JSON.parse(window.homeVault.getItem(k))??d}catch{return d}}
let state=get(K,fresh()), versions=get(V,[]), page='home', cloud=H30.cfg, client=null,busy=false,retry=false,remote=[];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('cs-CZ',{maximumFractionDigits:d}):'—', fmtdate=s=>new Date(s).toLocaleString('cs-CZ'), uid=()=>crypto.randomUUID?.()??Date.now()+'-'+Math.random(), localdate=(d=new Date())=>new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16), dateonly=()=>localdate().slice(0,10), ms=86400000;
const status=t=>$('status').textContent=t;
function payload(){return {schema:1,house:structuredClone(state),boiler:get(B,null)}}
function valid(p){if(!p||p.schema!==1||!p.house||!p.house.energy||!Array.isArray(p.house.services))throw Error('Neplatný formát zálohy domu.');for(const k of Object.keys(info)){const e=p.house.energy[k];if(!e||!Array.isArray(e.rows)||!Array.isArray(e.tariffs)||e.rows.some(r=>!Number.isFinite(r.value)||r.value<0||!Number.isFinite(Date.parse(r.dt)))||e.tariffs.some(t=>!Number.isFinite(t.price)||t.price<0||!Number.isFinite(t.factor)||t.factor<=0||!Number.isFinite(t.fixed)||t.fixed<0||!Number.isFinite(t.advance)||t.advance<0||(t.advanceMonths!==undefined&&![1,3,6,12].includes(t.advanceMonths))||(t.paymentsPerYear!==undefined&&(!Number.isInteger(t.paymentsPerYear)||t.paymentsPerYear<1||t.paymentsPerYear>12/advanceMonths(t)))||!/^\d{4}-\d{2}-\d{2}$/.test(t.from)))throw Error('Neplatné údaje energií.')}for(const k of Object.keys(info)){const b=p.house.energy[k].billing;if(b&&(!Number.isFinite(Date.parse(b.start))||(b.value!==null&&b.value!==undefined&&(!Number.isFinite(b.value)||b.value<0))))throw Error('Neplatné zúčtovací období.')}if(p.boiler&&(!Array.isArray(p.boiler.rows)||!Number.isFinite(p.boiler.price)))throw Error('Neplatný deník kotle.');return p}
function snapshot(sync=true){const p=payload();if(JSON.stringify(versions.at(-1)?.data)===JSON.stringify(p))return;versions.push({id:uid(),at:new Date().toISOString(),data:p,sentTo:null}); // retain pending backups and latest 30 confirmed versions
if(!cloud)versions=versions.slice(-30);else {const pending=versions.filter(v=>!v.sentTo), sent=versions.filter(v=>v.sentTo).slice(-30);versions=[...sent,...pending].sort((a,b)=>a.at.localeCompare(b.at))}try{window.homeVault.setItem(V,JSON.stringify(versions));status('Místní záloha uložena.')}catch{status('Místní zálohu nelze uložit. Exportuj JSON.')}if(sync)void flush()}
function save(){try{window.homeVault.setItem(K,JSON.stringify(state));snapshot();render()}catch(e){status('Uložení selhalo: '+e.message)}}
function restore(p){valid(p);snapshot();state=structuredClone(p.house);if(p.boiler)window.homeVault.setItem(B,JSON.stringify(p.boiler));else window.homeVault.removeItem(B);save()}
function tariffs(e){return [...e.tariffs].sort((a,b)=>a.from.localeCompare(b.from))}
function tariffAt(e,dt){return tariffs(e).filter(t=>t.from<=dt.slice(0,10)).at(-1)}
function intervals(k){const e=state.energy[k],r=[...e.rows].sort((a,b)=>a.dt.localeCompare(b.dt));return r.slice(1).map((b,i)=>{const a=r[i],start=new Date(a.dt),end=new Date(b.dt),duration=end-start,delta=b.value-a.value;if(delta<0||duration<=0||b.reset)return{a,b,valid:false};const boundaries=[start.getTime(),...tariffs(e).map(t=>new Date(t.from+'T00:00').getTime()).filter(x=>x>start&&x<end),end.getTime()];let units=0,cost=0,priced=true;for(let j=1;j<boundaries.length;j++){const t=tariffAt(e,localdate(new Date(boundaries[j-1]))),part=delta*(boundaries[j]-boundaries[j-1])/duration;units+=part*(t?.factor??1);if(t)cost+=part*t.factor*t.price;else priced=false}return {a,b,valid:true,days:duration/ms,delta,units,cost:priced?cost:null}})}

const AVG_MONTH_DAYS=365.25/12;
const ADVANCE_PERIODS={1:'Měsíčně',3:'Čtvrtletně',6:'Pololetně',12:'Ročně'};
function advanceMonths(t){return [1,3,6,12].includes(t?.advanceMonths)?t.advanceMonths:1}
function annualPayments(t){const max=12/advanceMonths(t);return Number.isInteger(t?.paymentsPerYear)&&t.paymentsPerYear>=1&&t.paymentsPerYear<=max?t.paymentsPerYear:max}
function advanceMonthly(t){return Number.isFinite(t?.advance)?t.advance*annualPayments(t)/12:null}
function budgetProjection(t,unitRate){
 const monthly=Number.isFinite(unitRate)&&t?unitRate*AVG_MONTH_DAYS*t.price+t.fixed:null;
 const advance=advanceMonthly(t);
 return {monthly,advance,periods:[1,3,12].map(months=>({months,cost:monthly===null?null:monthly*months,advance:advance===null?null:advance*months,difference:advance===null||monthly===null?null:(advance-monthly)*months}))};
}
function budgetSection(k,m){
 const money=n=>n===null?'—':f(n,0)+' Kč';
 const balance=n=>n===null?'—':(n>0?'+':n<0?'−':'')+money(Math.abs(n));
 const p=budgetProjection(m.t,m.unitRate),labels={1:'Průměrný měsíc',3:'3 měsíce',12:'12 měsíců'};
 const period=m.t?advanceMonths(m.t):1,original=m.t?money(m.t.advance)+' · '+ADVANCE_PERIODS[period].toLowerCase()+' · '+annualPayments(m.t)+'× ročně':'—';
 const source=m.i?.valid?short(m.i.a.dt)+' – '+short(m.i.b.dt)+' ('+f(m.i.days,1)+' dní)':'Bez platného intervalu';
 return '<section><h2>Náklady a zálohy</h2><div class="grid">'+tile('Předepsaná záloha',original,m.t&&!('paymentsPerYear' in m.t)?'Starší nastavení: ověř četnost a počet plateb.':'Částka jedné platby')+tile('Záloha v přepočtu na měsíc',money(p.advance),'Průměrný měsíční rozpočet')+'</div><div class="budget-scroll"><table class="budget-table"><thead><tr><th>Období</th><th>Náklady*</th><th>Zálohy**</th><th>Rozdíl</th></tr></thead><tbody>'+p.periods.map(r=>'<tr><th>'+labels[r.months]+'</th><td>'+money(r.cost)+'</td><td>'+money(r.advance)+'</td><td class="'+(r.difference===null?'':r.difference<0?'budget-negative':'budget-positive')+'">'+balance(r.difference)+'</td></tr>').join('')+'</tbody></table></div><p class="muted">Podklad: '+esc(source)+'. * Náklady při nezměněném tempu spotřeby a dnešním tarifu, včetně stálých poplatků; měsíc = 365,25 / 12 dne. '+(k==='gas'?'Plyn: výrazná sezónnost; zimní a letní odběr se liší. ':'')+'Nejde o předpověď vyúčtování. ** Zálohy zohledňují počet plateb za rok; jde o rozpočtový přepočet, nikoli potvrzené platby. Rozdíl + znamená vyšší zálohy než odhad nákladů.</p></section>';
}

function gasForecast(){return window.NDFGas.calculate(state.energy.gas,get(B,null))}
function gasSummary(m){
 const i=m.i,ok=i?.valid&&i.cost!==null,latest=m.r.at(-1),p=gasForecast();
 const source=i?.valid?fmtdate(i.a.dt)+' – '+fmtdate(i.b.dt):'Pro spotřebu jsou potřeba dva platné odečty.';
 return '<section><h2>1. Skutečná spotřeba – plynoměr</h2><p class="muted">Ověřené stavy hlavního plynoměru. Přepočet a náklady jsou orientační do vyúčtování.</p><div class="actions"><button data-go="settings:gas" class="alt">Nastavení ceny a záloh</button></div><div class="grid">'+tile('Poslední stav',latest?f(latest.value,3)+' m³':'—',latest?fmtdate(latest.dt):'')+tile('Spotřeba mezi odečty',i?.valid?f(i.delta,3)+' m³':'—',ok?'cca '+f(i.units,0)+' kWh':'')+tile('Náklady spotřeby',ok?f(i.cost,0)+' Kč':'—','bez stálých poplatků')+tile('Předepsaná záloha',m.t?f(m.t.advance,0)+' Kč':'—',m.t?ADVANCE_PERIODS[advanceMonths(m.t)]+' · '+annualPayments(m.t)+'× ročně':'')+'</div><p class="muted">'+esc(source)+'</p></section>';
}
function gasMeterForecast(m){
 const i=m.i;
 const source=i?.valid?fmtdate(i.a.dt)+' – '+fmtdate(i.b.dt)+' ('+f(i.days,1)+' dní)':'Chybí platný interval.';
 const monthly=m.unitRate===null?null:m.unitRate*30,cost=monthly!==null&&m.t?monthly*m.t.price+m.t.fixed:null;
 return '<section><h2>2. Odhad podle plynoměru</h2><div class="grid">'+tile('Průměr za den',m.unitRate===null?'—':f(m.unitRate,1)+' kWh')+tile('Odhad za 30 dní',monthly===null?'—':f(monthly,0)+' kWh')+tile('Odhad nákladů za 30 dní',cost===null?'—':f(cost,0)+' Kč','včetně stálých poplatků')+'</div><p class="muted">'+esc(source)+'. Průměr posledního intervalu, přepočtený dnešní sazbou. '+(i?.days>45?'Pozor: dlouhý interval může zahrnovat letní i zimní spotřebu; tento odhad nepopisuje aktuální zimní provoz. ':'')+'Není to roční předpověď.</p></section>';
}
function gasBoilerChart(){
 const b=get(B,null),p=gasForecast(),rows=(b?.rows||[]).filter(r=>r&&Number.isFinite(Date.parse(r.dt))&&Number.isFinite(r.total)&&r.total>=0&&Date.parse(r.dt)<=Date.now()).sort((a,b)=>a.dt.localeCompare(b.dt));
 const points=rows.slice(1).flatMap((z,i)=>{const a=rows[i],days=(Date.parse(z.dt)-Date.parse(a.dt))/ms;return days>0&&z.total>=a.total&&!z.reset?[{x:Date.parse(z.dt),y:(z.total-a.total)/days*30,label:short(a.dt)+' – '+short(z.dt)}]:[]});
 return chart('Kotel – vývoj odhadu za 30 dní',points,'kWh / 30 dní; historické intervaly mohou zahrnovat změny nastavení')+chart('Kotel – vývoj odhadu nákladů',p.price===null?[]:points.map(x=>({...x,y:x.y*p.price+p.fixed})),'Kč / 30 dní při dnešní sazbě');
}
function gasPage(m,ints){
 const actual=ints.filter(i=>i.valid).map(i=>({x:Date.parse(i.b.dt),y:i.delta,label:short(i.a.dt)+' – '+short(i.b.dt)}));
 const estimates=ints.filter(i=>i.valid&&i.cost!==null).map(i=>({x:Date.parse(i.b.dt),y:i.units/i.days*30,label:short(i.a.dt)+' – '+short(i.b.dt)}));
 return gasSummary(m)+chart('Plynoměr – skutečná spotřeba mezi odečty',actual,'m³ / interval (intervaly mají různou délku)')+gasMeterForecast(m)+chart('Plynoměr – vývoj odhadu za 30 dní',estimates,'kWh / 30 dní')+window.NDFGas.render(gasForecast()).replace('Předpokládaná spotřeba – podle kotle','3. Odhad podle kotle')+gasBoilerChart();
}
function metrics(k){const e=state.energy[k],r=[...e.rows].sort((a,b)=>a.dt.localeCompare(b.dt)),i=intervals(k).at(-1),t=tariffAt(e,dateonly());const rate=i?.valid?i.delta/i.days:null,unitRate=rate===null||(k==='gas'&&!t)?null:rate*(t?.factor??1);return{r,i,t,rate,unitRate,monthly:unitRate===null?null:unitRate*AVG_MONTH_DAYS,cost:budgetProjection(t,unitRate).monthly}}
function tile(label,value,sub=''){return `<div class="tile"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(sub)}</small></div>`}
function chart(title,points,unit){const valid=points.filter(p=>Number.isFinite(p.y));if(!valid.length)return `<section><h2>${esc(title)}</h2><p class="muted">Zatím není dost údajů.</p></section>`;const lo=0,hi=Math.max(...valid.map(p=>p.y),0.01)*1.12,xmin=Math.min(...valid.map(p=>p.x)),xmax=Math.max(...valid.map(p=>p.x)),x=v=>45+(xmax===xmin?132:(v-xmin)/(xmax-xmin)*267),y=v=>150-v/hi*126;return `<section><h2>${esc(title)}</h2><svg viewBox="0 0 330 180" role="img" aria-label="${esc(title)}">${[0,.25,.5,.75,1].map(q=>`<path d="M45 ${y(hi*q)} H312" stroke="currentColor" opacity=".15"/><text x="40" y="${y(hi*q)+3}" font-size="9" fill="currentColor" text-anchor="end">${esc(f(hi*q,2))}</text>`).join('')}<polyline points="${valid.map(p=>`${x(p.x)},${y(p.y)}`).join(' ')}" fill="none" stroke="#258b81" stroke-width="2.5"/>${valid.map(p=>`<circle cx="${x(p.x)}" cy="${y(p.y)}" r="3" fill="#258b81"><title>${esc(p.label+' · '+f(p.y,3)+' '+unit)}</title></circle>`).join('')}<text x="45" y="168" font-size="9" fill="currentColor">${esc(valid[0].label)}</text><text x="312" y="168" text-anchor="end" font-size="9" fill="currentColor">${esc(valid.at(-1).label)}</text></svg><small>${esc(unit)} · podle zaznamenaných údajů</small></section>`}
const short=s=>s.slice(0,10).split('-').reverse().join('.');

const NAV_KEY='nasDumRoute';
function routeOK(p){return ['home','heating','electric','water','gas','services','backup','settings:electric','settings:water','settings:gas'].includes(p)}
function routeFromHash(hash){const p=String(hash||'').slice(1);return routeOK(p)?p:'home'}
function routeParent(p){return p.startsWith('settings:')?p.split(':')[1]:'home'}
function routeHash(p){return p==='home'?'#home':'#'+p}
function routeEntry(p,depth){return {[NAV_KEY]:p,depth}}
function currentEntry(){const h=history.state;return h&&routeOK(h[NAV_KEY])&&Number.isInteger(h.depth)&&h.depth>=0?h:null}
function showPage(p,top=true){page=routeOK(p)?p:'home';render();if(top)window.scrollTo(0,0)}
function initNavigation(){const p=routeFromHash(location.hash),h=currentEntry();if(h&&h[NAV_KEY]===p){page=p;return}const parent=routeParent(p);history.replaceState(routeEntry('home',0),'',routeHash('home'));if(p!=='home'){if(parent!=='home')history.pushState(routeEntry(parent,1),'',routeHash(parent));history.pushState(routeEntry(p,parent==='home'?1:2),'',routeHash(p))}page=p}
function navigate(p){if(!routeOK(p)||page===p)return;const h=currentEntry();history.pushState(routeEntry(p,(h?.depth??0)+1),'',routeHash(p));showPage(p)}
function goBack(){if(page==='home')return;const h=currentEntry();if(h&&h.depth>0){history.back();return}const p=routeParent(page);history.replaceState(routeEntry(p,0),'',routeHash(p));showPage(p)}
window.addEventListener('popstate',()=>showPage(routeFromHash(location.hash)));

function render(){
 const nav=page==='home'?[['heating','Kotel']]:[['home','Přehled'],['heating','Kotel']];
 $('nav').classList.add('nav38');$('nav').classList.toggle('nav-home38',page==='home');
 $('nav').innerHTML=nav.map(([id,n])=>`<button type="button" data-go="${id}" class="${page===id?'':'alt'}">${n}</button>`).join('');
 $('backNav').hidden=page==='home';updateHero();$('heatingPanel').hidden=page!=='heating';
 if(page==='heating'){
  $('view').replaceChildren();window.showHeating();
  const head=$('heatingPanel').querySelector('.heatHead');
  if(head&&!head.querySelector('.boiler-actions38')){
   const links=document.createElement('div');links.className='actions boiler-actions38';
   links.innerHTML='<a class="button alt" href="kotel/index.html">Deník kotle</a>';
   head.append(links)
  }
 }else if(page==='home')home();else if(info[page])energy(page);else if(page.startsWith('settings:'))settings(page.split(':')[1]);else if(page==='services')services();else backup();
 if(['home','gas'].includes(page))void refreshGasAuto46()
 if(window.H30?.profile?.owner)window.smart52?.(page,{meter:state.energy.gas.rows,diary:get(B,null)?.rows||[],tariff:tariffAt(state.energy.gas,dateonly())}).catch(()=>{})
}
function dueList(){const today=dateonly(),month=today.slice(0,7);return [...Object.keys(info).flatMap(k=>{const e=state.energy[k];return Number(today.slice(8))>=e.reminder&&!e.rows.some(r=>r.dt.startsWith(month))?[`${info[k].name}: tento měsíc chybí odečet`]:[]}),...state.services.filter(s=>s.due&&s.due<=localdate(new Date(Date.now()+ms*30)).slice(0,10)).map(s=>`${s.due<today?'Po termínu':'Blíží se'}: ${s.name} – ${s.due}`)]}

function lastDiaryStatus(b){
 const rows=Array.isArray(b?.rows)?b.rows.filter(r=>r&&Number.isFinite(Date.parse(r.dt))).sort((a,b)=>a.dt.localeCompare(b.dt)):[];
 const latest=rows.at(-1)||{},r={dt:latest.dt},times={},temp=Array.isArray(b?.temps)?b.temps.filter(t=>Array.isArray(t)):[];
 const lastField=k=>{for(let i=rows.length-1;i>=0;i--)if(Number.isFinite(rows[i][k]))return {value:rows[i][k],dt:rows[i].dt,date:fmtdate(rows[i].dt)};return {value:null,dt:null,date:''}};
 const lastRoom=(k,index)=>{const actual=lastField(k);if(actual.dt)return actual;for(let i=temp.length-1;i>=0;i--)if(Number.isFinite(temp[i][index]))return {value:temp[i][index],dt:null,date:String(temp[i][0])};return actual};
 for(const k of ['out','flow','return','pressure','comfort','setback','slope','shift']){const field=lastField(k);r[k]=field.value;times[k]=field.date}
 return {r,times,rooms:{living:lastRoom('living',1),bed:lastRoom('bed',2),boys:lastRoom('boys',3),girls:lastRoom('girls',4)},date:latest.dt?fmtdate(latest.dt):'Bez odečtu'};
}
const shownTemp=(v,unit='°C')=>Number.isFinite(v)?f(v,1)+' '+unit:'—';

function latestWeather(){return (Array.isArray(state.weatherReadings)?state.weatherReadings:[]).filter(r=>r&&Number.isFinite(Date.parse(r.dt))).sort((a,b)=>a.dt.localeCompare(b.dt)).at(-1)||null}
let heroVisualLoaded=false;


let weatherFrameReady=false,weatherImageSent=false,weatherLoading=false,weatherGeneration=0;
function sendRoomTemperatures(){
 const frame=$('ndfWeatherFrame');if(!frame||!weatherFrameReady||page!=='home')return;
 const b=get(B,null),{rooms}=lastDiaryStatus(b),w=latestWeather();
 if(w&&Number.isFinite(w.indoor)&&(!rooms.living.dt||Date.parse(w.dt)>=Date.parse(rooms.living.dt)))rooms.living={value:w.indoor,dt:w.dt,date:fmtdate(w.dt)};
 for(const k of ['kitchen','cellar']){
 const rows=(Array.isArray(b?.rows)?b.rows:[]).filter(r=>r&&Number.isFinite(r[k])&&Number.isFinite(Date.parse(r.dt))).sort((a,b)=>a.dt.localeCompare(b.dt));
 const last=rows.at(-1);rooms[k]=last?{value:last[k],date:fmtdate(last.dt)}:{value:null,date:''};
 }
 frame.contentWindow?.postMessage({type:'ndf-room-temps',rooms},location.origin);
}
function updateWeatherPanel(isHome){
 const panel=$('ndfWeatherPanel'),frame=$('ndfWeatherFrame');if(!panel||!frame)return;
 panel.hidden=!isHome;panel.style.display=isHome?'block':'none';
 if(!isHome){$('retryVisuals').hidden=true;if(frame.hasAttribute('src')){weatherGeneration++;weatherFrameReady=false;weatherImageSent=false;weatherLoading=false;frame.removeAttribute('src')}return}
 if(!frame.hasAttribute('src')){frame.src='weather-1.0.52.html';return}
 if(weatherFrameReady){sendRoomTemperatures();if(!weatherImageSent)void sendWeatherImage()}
}
const visualCache=new Map(),pendingVisuals=new Map();
const visualKeys=new Set(['summer','night','winter','winterNight','spring','springNight','autumn','autumnNight','moon']);
let currentSeason='',loadingHero=false,visualRetry=0,visualTimer,weatherTimer;
const sleepVisual=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function requestVisual(id){
 if(visualCache.has(id))return Promise.resolve(visualCache.get(id));
 if(pendingVisuals.has(id))return pendingVisuals.get(id);
 const job=(async()=>{
  for(let tries=0;tries<3;tries++){
   if(tries)await sleepVisual(tries*900);
   const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),15000);
   try{
    const c=await getClient(),{data:session}=await c.auth.getSession(),uid=session.session?.user?.id;
    if(!uid)throw Error('session');
    const {data,error,status}=await c.from('house_visuals').select('id,image_base64').eq('user_id',uid).eq('id',id).abortSignal(abort.signal).maybeSingle();
    if(status===401||status===403||error?.code==='42501')break;
    let b=data?.image_base64;
    if(error||typeof b!=='string'||b.length>900000||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(b))continue;
    const img=new Image();
    await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src='data:image/jpeg;base64,'+b});
    if(!img.naturalWidth)continue;
    visualCache.set(id,b);return b
   }catch{}finally{clearTimeout(timer)}
  }
  throw Error('visual unavailable')
 })().finally(()=>pendingVisuals.delete(id));
 pendingVisuals.set(id,job);return job
}
function retryVisual(){
 clearTimeout(visualTimer);
 if(visualRetry++<4)visualTimer=setTimeout(()=>refreshVisuals(false),Math.min(60000,3000*2**visualRetry))
}
function refreshVisuals(reset=true){
 if(page!=='home'||document.hidden)return;
 if(reset)visualRetry=0;
 if(!heroVisualLoaded)void loadHouseVisual();
 if(weatherFrameReady)void sendWeatherImage();
 else $('ndfWeatherFrame')?.contentWindow?.postMessage({type:'ndf-ping'},location.origin)
}
async function sendWeatherImage(){
 const frame=$('ndfWeatherFrame'),gen=weatherGeneration,k=currentSeason;
 if(!frame||!weatherFrameReady||page!=='home'||!visualKeys.has(k)||k==='moon')return;
 const post=(images,message='')=>{
  if(gen===weatherGeneration&&page==='home'&&k===currentSeason&&frame.contentWindow){
   frame.contentWindow.postMessage({type:'ndf-weather-assets',images,message},location.origin);sendRoomTemperatures()
  }
 };
 try{
 const b=await requestVisual('home-season-'+k+'-v3');
 post({[k]:b});if(gen===weatherGeneration&&currentSeason===k){weatherImageSent=true;if(heroVisualLoaded)$('retryVisuals').hidden=true}
 if(k.toLowerCase().includes('night'))post({moon:await requestVisual('home-season-moon-v3')})
 }catch{
 if(gen!==weatherGeneration||currentSeason!==k)return;
 weatherImageSent=false;$('retryVisuals').hidden=false;
 post({},'Ilustraci nyní nelze načíst. Obnovte obrázky nebo zkontrolujte připojení.');retryVisual()
 }
}
$('ndfWeatherFrame').addEventListener('load',()=>{
 if(page!=='home'||!$('ndfWeatherFrame').hasAttribute('src'))return;
 const f=$('ndfWeatherFrame');
 f.contentWindow?.postMessage({type:'ndf-ping'},location.origin);
 clearTimeout(weatherTimer);
 weatherTimer=setTimeout(()=>{if(!weatherFrameReady&&page==='home')$('retryVisuals').hidden=false},5500);
});
$('retryVisuals').onclick=()=>{
 if(!weatherFrameReady)$('ndfWeatherFrame').src='weather-1.0.52.html';
 refreshVisuals()
};
window.addEventListener('pageshow',()=>refreshVisuals());
window.addEventListener('online',()=>refreshVisuals());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshVisuals()});

window.addEventListener('message',e=>{
 const frame=$('ndfWeatherFrame');
 if(!frame||e.source!==frame.contentWindow||e.origin!==location.origin||page!=='home')return;
 if(e.data?.type==='ndf-weather-ready'&&visualKeys.has(e.data.key)){
 const changed=currentSeason!==e.data.key||!weatherFrameReady;
 currentSeason=e.data.key;weatherFrameReady=true;sendRoomTemperatures();
 if(changed||!weatherImageSent){weatherImageSent=false;void sendWeatherImage()}}
 if(e.data?.type==='ndf-weather-height'&&Number.isFinite(e.data.height)){frame.style.height=Math.max(300,Math.min(3500,Math.ceil(e.data.height)))+'px'}
});
window.addEventListener('online',()=>{if(page==='home'&&!weatherImageSent)void sendWeatherImage()});
window.addEventListener('storage',e=>{if(e.key===B||e.key===K)sendRoomTemperatures()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){sendRoomTemperatures();if(page==='home'&&!weatherImageSent)void sendWeatherImage()}});
setInterval(sendRoomTemperatures,60000);

function updateHero(){
 const isHome=page==='home';updateWeatherPanel(isHome);$('heroVisual').hidden=!isHome;$('heroStats').hidden=!isHome;$('mainHeader').classList.toggle('compact-header',!isHome);
 if(!isHome)return;
 renderHero36();
 if(!cloud){heroVisualLoaded=false;$('houseVisual').replaceChildren();const status=$('heroImageStatus38');if(status){status.hidden=false;status.textContent='Ilustrace je dostupná po připojení ke cloudu.'}return}
 if(!heroVisualLoaded)void loadHouseVisual();
}
function houseOverview(){
 const {r,rooms,date,times}=lastDiaryStatus(get(B,null));const w=latestWeather(),outRow=(get(B,null)?.rows||[]).filter(x=>Number.isFinite(x.out)&&Number.isFinite(Date.parse(x.dt))).sort((a,b)=>a.dt.localeCompare(b.dt)).at(-1),useWeather=w&&Number.isFinite(w.outdoor)&&(!outRow||Date.parse(w.dt)>=Date.parse(outRow.dt));
 const room=(name,t)=>'<div class="room-reading"><span>'+name+'</span><strong>'+esc(shownTemp(t.value))+'</strong><small>'+esc(t.date||'Bez měření')+'</small></div>';
 const val=(name,v,unit,k)=>'<div class="heat-reading"><span>'+name+'</span><strong>'+esc(shownTemp(v,unit))+'</strong><small>'+esc(times[k]||'Bez měření')+'</small></div>';
 return '<section class="technical-card"><h2>Poslední stav domu</h2><p class="muted measurement-date">'+esc(date)+' · ruční odečet kotle</p><div class="technical-grid"><div class="house-diagram"><div class="roof-outline"><svg viewBox="0 0 300 65" aria-hidden="true"><path d="M5 61 L150 5 L295 61" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/></svg><span>Půda</span><strong>'+esc(shownTemp(useWeather?w.outdoor:r.out))+' <small title="'+esc(useWeather?fmtdate(w.dt):times.out)+'">venku</small></strong></div><div class="house-floor upper"><div class="floor-label">Horní patro – děti</div><div class="room-grid">'+room('Kluci',rooms.boys)+room('Holky',rooms.girls)+'</div></div><div class="house-floor lower"><div class="floor-label">Přízemí</div>'+'<div class="room-grid">'+room('Obývák',rooms.living)+room('Ložnice',rooms.bed)+'</div></div><div class="house-floor cellar">Sklep</div></div><div class="heat-grid">'+val('Komfortní teplota',r.comfort,'°C','comfort')+val('Tlak soustavy',r.pressure,'bar','pressure')+val('Přívod kotle',r.flow,'°C','flow')+val('Zpátečka kotle',r.return,'°C','return')+'</div></div></section>';
}
async function loadHouseVisual(){
 const node=$('houseVisual'),status=$('heroImageStatus38');if(!node||!cloud||loadingHero)return;
 loadingHero=true;
 if(status&&!node.querySelector('img')){status.hidden=false;status.textContent='Načítám obrázek domu…'}
 try{
  let data,asset='home-touran-evening-v2';
  try{data=await requestVisual(asset)}
  catch{asset='home-touran-evening-v1';data=await requestVisual(asset)}
  if(node!==$('houseVisual')||!cloud)return;
  const img=new Image();img.className='house-photo'+(asset==='home-touran-evening-v1'?' hero-original37':'');
  img.alt='Ilustrace domu s černým Volkswagenem Touran, zepředu';
  // Insert before decode, with a definite positioned container even on narrow screens.
  node.replaceChildren(img);
  await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src='data:image/jpeg;base64,'+data});
  if(!img.naturalWidth)throw Error('image decode');
  heroVisualLoaded=true;if(status)status.hidden=true;if(weatherImageSent)$('retryVisuals').hidden=true
 }catch{
  heroVisualLoaded=false;node.replaceChildren();
  if(status){status.hidden=false;status.textContent='Obrázek není dostupný. Zkus obnovit obrázky níže.'}
  $('retryVisuals').hidden=false;retryVisual()
 }finally{loadingHero=false}
}
function energyTank(k,compact=false){
 const h=window.NDFTanks.render(k,k==='gas'?gasTankIntervals46():intervals(k),state.energy[k].consumptionGoal,compact?'home':'detail',compact);
 return k==='gas'?h.replaceAll('Hlavní plynoměr','Kotel – automaticky').replace('Zobrazuje plynoměr, nikoli odhad kotle.','Odhad podle kotle, hlavní plynoměr slouží ke kontrole.').replace('stupnice a graf podle odečtů','stupnice a graf podle kotle'):h;
}
function tankOverview(){return '<section><h2>Spotřeba a cíle</h2><div class="ndf-tank-grid">'+['gas','electric','water'].map(k=>'<div class="ndf-tank-wrap">'+energyTank(k,true)+'<div class="actions"><button data-go="'+k+'" class="alt">Otevřít '+info[k].name+'</button></div></div>').join('')+'</div><small>Grafy a stupnice se aktualizují po uložení odečtu. Animované nádrže jsou ilustrační.</small></section>'}


const portals={electric:[['MŮJ ČEZ','https://muj.cez.cz/']],water:[['Zákaznický účet SmVaK','https://zis.smvak.cz/']],gas:[['MŮJ ČEZ','https://muj.cez.cz/'],['innosvět – innogy','https://innosvet.innogy.cz/']]};
function documentURL(s){try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&['drive.google.com','docs.google.com'].includes(u.hostname)?u.href:null}catch{return null}}
function documentMarkup(k,doc){const items=Array.isArray(doc?.summary)?doc.summary.filter(x=>Array.isArray(x)&&x.length===2):[];const links=Array.isArray(doc?.files)?doc.files.filter(x=>x&&documentURL(x.url)):[];return (items.length?'<dl class="contract-details">'+items.map(([a,b])=>'<dt>'+esc(a)+'</dt><dd>'+esc(b)+'</dd>').join('')+'</dl>':'<p class="muted">Podrobnosti smlouvy zatím nejsou v místní evidenci.</p>')+(links.length?'<div class="actions">'+links.map(x=>'<a class="button alt" target="_blank" rel="noopener noreferrer" href="'+esc(documentURL(x.url))+'">'+esc(x.label)+'</a>').join('')+'</div>':'<p class="muted">Dokument zatím není připojen.</p>')+(k!=='water'?'<small>Podepsaná smlouva zatím není připojena; vyúčtování nebo informace ke smlouvě jsou označeny samostatně.</small>':'')+'<p class="muted">Soukromé dokumenty se otevírají na Google Disku; může být nutné přihlásit se k oprávněnému účtu.</p>'}
function contractsSection(k){return '<section><h2>Smlouvy a zákaznický účet</h2><div class="actions">'+portals[k].map(([label,url])=>'<a class="button" target="_blank" rel="noopener noreferrer" href="'+url+'">'+esc(label)+'</a>').join('')+'</div><div id="contractDetails">'+documentMarkup(k,state.energy[k].contract)+'</div></section>'}
async function refreshContracts(k){const node=$('contractDetails');if(!node||!cloud||!navigator.onLine)return;try{const c=await getClient(),u=await user(c),path='payload->house->energy->'+k+'->contract';const {data,error}=await c.from('house_backups').select('created_at,contract:'+path).eq('user_id',u.id).not(path,'is',null).order('created_at',{ascending:false}).limit(1);if(error)throw error;if(page===k&&node===$('contractDetails')&&data?.[0]?.contract&&typeof data[0].contract==='object')node.innerHTML=documentMarkup(k,data[0].contract)}catch(e){if(page===k&&node===$('contractDetails')){const p=document.createElement('p');p.className='muted';p.textContent='Cloudové dokumenty nyní nelze načíst. Zůstává místní přehled.';node.append(p)}}}

function legacyEnergy36(k){const e=state.energy[k],m=metrics(k),u=info[k].unit,charge=k==='gas'?'kWh':u;const ints=intervals(k),points=ints.filter(i=>i.valid).map(i=>({x:Date.parse(i.b.dt),y:i.delta/i.days,label:short(i.b.dt)}));$('view').innerHTML=`<section><h2>Spotřeba a cíl</h2>${energyTank(k)}</section>${k==='gas'?gasPage(m,ints):`<section><h2>${info[k].name}</h2><div class="actions"><button data-go="settings:${k}" class="alt">Nastavení ceny a záloh</button></div><div class="grid">${tile('Poslední stav',m.r.length?f(m.r.at(-1).value,3)+' '+u:'—')}${tile('Poslední interval',m.i?.valid?f(m.i.delta,3)+' '+u:'—',m.i?.valid?f(m.i.cost,0)+' Kč (bez stálých poplatků)':'')}${tile('Odhad za průměrný měsíc',m.monthly===null?'—':f(m.monthly)+' '+charge)}${tile('Odhad nákladů',m.cost===null?'—':f(m.cost,0)+' Kč','včetně stálých poplatků')}${tile('Předepsaná záloha',m.t?f(m.t.advance,0)+' Kč':'—',m.t?ADVANCE_PERIODS[advanceMonths(m.t)]+' · '+annualPayments(m.t)+'× ročně':'')}${tile('Aktuální cena',m.t?f(m.t.price,4)+' Kč/'+charge:'—')}</div><small>Odhad podle posledního platného intervalu, ne roční předpověď. ${k==='gas'?'Skutečný plynoměr (m³), odděleně od počítadla kotle. ':''}Při změně sazby mezi odečty je spotřeba rozdělena rovnoměrně podle času.</small></section>${budgetSection(k,m)}`}${k==='gas'||k==='electric'?'<section id="offerCompare"></section>':''}${contractsSection(k)}<section><h2>Nový odečet</h2><form id="readForm"><label>Datum a čas</label><input name="dt" type="datetime-local" value="${localdate()}" required><label>Stav měřidla (${u}${u==='m³'?' – metry krychlové':''})</label><input name="value" type="number" min="0" step="0.001" required inputmode="decimal"><label>Poznámka</label><input name="note" maxlength="300"><label><input style="width:auto;min-height:0" type="checkbox" name="reset"> Nové měřidlo / reset počítadla</label><button class="wide">Uložit odečet</button></form></section>${k==='gas'?'':chart('Vývoj spotřeby',points,u+'/den')}${chart('Vývoj jednotkové ceny',tariffs(e).map(t=>({x:Date.parse(t.from),y:t.price,label:short(t.from)})),'Kč/'+charge)}${chart('Vývoj nákladů',ints.filter(i=>i.valid&&i.cost!==null).map(i=>({x:Date.parse(i.b.dt),y:i.cost/i.days,label:short(i.b.dt)})),'Kč/den bez stálých poplatků')}<section><h2>Historie odečtů</h2>${m.r.slice().reverse().map(r=>`<div class="entry"><b>${esc(fmtdate(r.dt))}</b> · ${f(r.value,3)} ${u}<p>${esc(r.note)}</p><button class="danger" data-delete-reading="${esc(r.id)}">Smazat</button></div>`).join('')||'<p class="muted">Zatím bez odečtů.</p>'}</section>`;$('tankGoalForm').onsubmit=ev=>{ev.preventDefault();const n=Number(new FormData(ev.target).get('goal'));if(!Number.isFinite(n)||n<=0)return;e.consumptionGoal=n;save()};$('readForm').onsubmit=ev=>{ev.preventDefault();const d=new FormData(ev.target),r={id:uid(),dt:d.get('dt'),value:Number(d.get('value')),note:d.get('note'),reset:d.has('reset')};if(e.rows.some(x=>x.dt===r.dt)){status('Odečet v tomto čase už existuje.');return}if(k==='gas')attachGasControl46(r);e.rows.push(r);save()};if(k==='gas'||k==='electric')window.NDFCompare.mount($('offerCompare'),k,e.comparison,model=>{e.comparison=model;save()});void refreshContracts(k)}
function legacySettings36(k){const e=state.energy[k],charge=k==='gas'?'kWh':info[k].unit,t=tariffAt(e,dateonly());$('view').innerHTML=`<section><h2>${info[k].name} – nastavení</h2><form id="tariffForm"><label>Platnost od</label><input name="from" type="date" value="${dateonly()}" required><label>Cena včetně DPH a variabilních poplatků (Kč/${charge})</label><input name="price" type="number" min="0" step="0.00001" value="${t?.price??''}" required><label>Stálé poplatky (Kč/měsíc)</label><input name="fixed" type="number" min="0" step="0.01" value="${t?.fixed??''}" required><label>Výše jedné zálohy (Kč)</label><input name="advance" type="number" min="0" step="0.01" value="${t?.advance??''}" required><label>Četnost záloh</label><select name="advanceMonths">${Object.entries(ADVANCE_PERIODS).map(([v,label])=>`<option value="${v}" ${+v===advanceMonths(t)?'selected':''}>${label}</option>`).join('')}</select><label>Počet záloh za rok</label><input name="paymentsPerYear" type="number" min="1" max="${12/advanceMonths(t)}" step="1" value="${annualPayments(t)}" required><p class="muted">Stálé poplatky zadej vždy za jeden měsíc. Záloha je částka jedné skutečně předepsané platby.</p>${k==='gas'?`<label>Přepočet plynu (kWh/m³)</label><input name="factor" type="number" min="0.01" step="0.00001" value="${t?.factor??''}" required>`:'<input type="hidden" name="factor" value="1">'}<label>Dodavatel / poznámka</label><input name="supplier" maxlength="150" value="${esc(t?.supplier??'')}"><button class="wide">Uložit sazbu</button></form><p class="muted">Nová sazba se přidá s datem platnosti. Stejné datum nahradí dřívější sazbu.</p>${tariffs(e).reverse().map(t=>`<div class="entry"><b>${esc(t.from)} · ${esc(t.supplier)}</b><p>${f(t.price,5)} Kč/${charge} · stálé ${f(t.fixed,2)} Kč · záloha ${f(t.advance,2)} Kč (${ADVANCE_PERIODS[advanceMonths(t)].toLowerCase()}; ${annualPayments(t)}× ročně; ${f(advanceMonthly(t),2)} Kč/měs.)</p><button class="danger" data-delete-tariff="${esc(t.from)}">Smazat sazbu</button></div>`).join('')}</section><section><h2>Měsíční připomínka odečtu</h2><form id="reminderForm"><label>Den v měsíci (1–28)</label><input name="day" type="number" min="1" max="28" value="${e.reminder}" required><button>Uložit</button></form><div class="actions"><button data-ics="${k}" class="alt">Přidat do kalendáře (.ics)</button><button type="button" data-back="1">Zpět</button></div><small>Kalendářový soubor je nutné importovat do telefonu. Aplikace sama upozorňuje při otevření, nikoliv spolehlivě na pozadí.</small></section>`;const cadence=$('tariffForm').elements.advanceMonths,count=$('tariffForm').elements.paymentsPerYear;cadence.onchange=()=>{count.max=12/Number(cadence.value);count.value=count.max};$('tariffForm').onsubmit=ev=>{ev.preventDefault();const d=new FormData(ev.target),t={from:d.get('from'),price:+d.get('price'),fixed:+d.get('fixed'),advance:+d.get('advance'),advanceMonths:+d.get('advanceMonths'),paymentsPerYear:+d.get('paymentsPerYear'),factor:+d.get('factor'),supplier:d.get('supplier')};if(e.tariffs.some(x=>x.from===t.from)&&!confirm('Nahradit sazbu platnou od stejného data?'))return;e.tariffs=e.tariffs.filter(x=>x.from!==t.from);e.tariffs.push(t);save()};$('reminderForm').onsubmit=ev=>{ev.preventDefault();e.reminder=+new FormData(ev.target).get('day');save()}}
function services(){const s=state.services.slice().sort((a,b)=>a.due.localeCompare(b.due));$('view').innerHTML=`<section><h2>Revize, servis a údržba</h2><form id="serviceForm"><label>Zařízení / druh kontroly</label><input name="name" required maxlength="150" placeholder="Např. servis plynového kotle"><label>Poslední kontrola (volitelně)</label><input name="last" type="date"><label>Termín další kontroly</label><input name="due" type="date" required><label>Kontakt / poznámky / číslo protokolu</label><textarea name="note" maxlength="1000"></textarea><button class="wide">Uložit termín</button></form><small>Termíny vyplň podle skutečného protokolu nebo pokynu odborníka. Aplikace neurčuje zákonné lhůty.</small></section><section><h2>Kalendář revizí</h2>${s.map(r=>`<div class="entry"><b>${esc(r.name)}</b><p>Další: ${esc(r.due)} · Poslední: ${esc(r.last||'nezadáno')}</p><p>${esc(r.note)}</p><div class="actions"><button class="alt" data-service-ics="${esc(r.id)}">Do kalendáře</button><button class="danger" data-delete-service="${esc(r.id)}">Smazat</button></div></div>`).join('')||'<p class="muted">Žádný termín zatím není evidován.</p>'}</section>`;$('serviceForm').onsubmit=ev=>{ev.preventDefault();const d=new FormData(ev.target);state.services.push({id:uid(),name:d.get('name'),last:d.get('last'),due:d.get('due'),note:d.get('note')});save()}}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function ics(name,day,repeat,id){const safe=s=>String(s).replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,'\\n');const d=day.replaceAll('-',''),stamp=new Date().toISOString().replace(/[-:]|\.\d+/g,'');const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nas dum//Terminy//CS','BEGIN:VEVENT','UID:'+id+'@nas-dum','DTSTAMP:'+stamp,'DTSTART;TZID=Europe/Prague:'+d+'T180000','DURATION:PT15M','SUMMARY:'+safe(name),...(repeat?['RRULE:FREQ=MONTHLY;BYMONTHDAY='+repeat]:[]),'BEGIN:VALARM','TRIGGER:'+(repeat?'-PT1H':'-P7D'),'ACTION:DISPLAY','DESCRIPTION:'+safe(name),'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');download('pripominka.ics',body,'text/calendar;charset=utf-8')}
function backup(){ $('view').innerHTML=`<section><h2>Záloha celého domu</h2><p>Po změnách se ukládá místní historie. Export zahrnuje energie, revize a deník kotle. Místní data může prohlížeč smazat.</p><div class="actions"><button id="export">Exportovat JSON</button><label class="wide">Importovat soukromou zálohu<input id="import" type="file" accept=".json,application/json"></label></div><label>Místní verze</label><select id="versions">${versions.slice().reverse().map(v=>`<option value="${esc(v.id)}">${esc(fmtdate(v.at))}</option>`).join('')}</select><button id="restoreVersion" class="alt">Obnovit verzi</button></section><section><h2>Soukromá cloudová záloha</h2><p>Při přihlášení a otevření aplikace se nejprve načte cloud. Při rozdílných místních změnách se zápis zastaví, aby nedošlo ke ztrátě údajů. Starší verze lze obnovit ručně.</p><div class="actions"><button id="retry" class="alt">Zálohovat nyní</button><button id="remote" class="alt">Načíst cloudové verze</button></div><select id="remoteList">${remote.map(v=>`<option value="${esc(v.id)}">${esc(fmtdate(v.created_at))}</option>`).join('')}</select><button id="restoreRemote" class="alt">Obnovit vybranou cloudovou verzi</button></section>`;$('export').onclick=()=>download('Nas_dum_zaloha_'+dateonly()+'.json',JSON.stringify(payload(),null,2),'application/json');$('import').onchange=async e=>{try{const p=JSON.parse(await e.target.files[0].text());valid(p);if(confirm('Obnovit celý dům z tohoto souboru?'))restore(p)}catch(err){status(err.message)}};$('restoreVersion').onclick=()=>{const v=versions.find(v=>v.id===$('versions').value);if(v&&confirm('Obnovit vybranou verzi?'))restore(v.data)};$('retry').onclick=()=>{snapshot();void flush()};$('remote').onclick=async()=>{try{const c=await getClient(),u=await user(c),{data,error}=await c.from('house_backups').select('id,created_at,payload').eq('user_id',u.id).order('created_at',{ascending:false}).limit(50);if(error)throw error;remote=data;render();status(data.length+' cloudových verzí.')}catch(e){status(e.message)}};$('restoreRemote').onclick=async()=>{const v=remote.find(v=>v.id===$('remoteList').value);if(v&&confirm('Obnovit celý dům z cloudu? Místní verze zůstane v historii.'))try{const c=await getClient(),u=await user(c),target=cloud.url+'|'+u.id;applyCloud(v,target);cloudMessage('Cloud: vybraná verze obnovena.')}catch(e){cloudMessage(e.message)}}}

const SYNC_MARK='nas-dum-sync-v1';
const DEFAULT_CLOUD={url:'https://jhtqnvamwscjhmorqhvy.supabase.co',key:'sb_publishable_9EvFiaWYuwIsPAKg3X_0Jg_rxmMw704'};
function canonical(x){if(x===null||typeof x!=='object')return JSON.stringify(x);if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}'}
function equivalent(a,b){return canonical(a)===canonical(b)}
function hasData(p){return !!(p?.house?.weatherReadings?.length||p?.house?.services?.length||Object.values(p?.house?.energy||{}).some(e=>e.rows?.length||e.tariffs?.length||e.contract||e.comparison||e.billing||Number.isFinite(e.consumptionGoal)||e.reminder!==1)||p?.boiler?.rows?.length||p?.boiler?.temps?.length||p?.boiler?.notes||p?.boiler?.price>0||p?.boiler?.fixed>0||p?.boiler?.advance>0||Object.values(p?.boiler?.budget||{}).some(v=>typeof v==='number'&&v>0))}
function emptyEnergy(p){return Object.values(p?.house?.energy||{}).every(e=>!e.rows?.length&&!e.tariffs?.length&&!e.contract&&!e.comparison&&!e.billing&&!Number.isFinite(e.consumptionGoal)&&e.reminder===1)}
function incompleteCopy(v,rows){return emptyEnergy(v.payload)&&rows.some(r=>r!==v&&!emptyEnergy(r.payload)&&equivalent(v.payload.boiler,r.payload.boiler)&&equivalent(v.payload.house.services,r.payload.house.services))}
function selectSync(local,rows,mark){const best=rows.find(v=>hasData(v.payload)&&!incompleteCopy(v,rows));if(!best)return {action:hasData(local)?'push':'empty'};if(equivalent(local,best.payload))return {action:'same',best};if(!hasData(local)||rows.some(v=>equivalent(local,v.payload))||mark?.payload===canonical(local)||(emptyEnergy(local)&&equivalent(local.boiler,best.payload.boiler)&&equivalent(local.house.services,best.payload.house.services)))return {action:'pull',best};if(mark?.id===best.id)return {action:'push',best};return {action:'conflict',best}}
function cloudMessage(t){const node=$('cloudState');if(node){node.textContent=t;node.dataset.state=/^Cloud: (údaje aktuální|údaje načteny|záloha potvrzena)|^Cloud připojen/.test(t)?'ok':'warn'}else status(t);}
function syncMark(target,row){try{window.homeVault.setItem(SYNC_MARK,JSON.stringify({target,id:row.id,payload:canonical(row.payload)}))}catch{}}
function confirmLocal(target,p){snapshot(false);const last=versions.at(-1);if(last&&equivalent(last.data,p)){last.sentTo=target;try{window.homeVault.setItem(V,JSON.stringify(versions))}catch{}}}
function applyCloud(row,target){valid(row.payload);snapshot(false);state=structuredClone(row.payload.house);if(row.payload.boiler)window.homeVault.setItem(B,JSON.stringify(row.payload.boiler));else window.homeVault.removeItem(B);window.homeVault.setItem(K,JSON.stringify(state));confirmLocal(target,row.payload);syncMark(target,row);render()}

async function getClient(){return H30.c}
async function user(c){const {data,error}=await c.auth.getUser();if(error||!data.user)throw Error('Nejprve se přihlas ke cloudu.');return data.user}

async function flush(){if(!cloud){cloudMessage('Cloud nepřipojen – klikni na Přihlásit / načíst údaje.');return}if(busy){retry=true;return}if(!navigator.onLine){cloudMessage('Offline – místní data zůstávají.');return}busy=true;try{const c=await getClient(),u=await user(c),target=cloud.url+'|'+u.id;const {data,error}=await c.from('house_backups').select('id,created_at,payload').eq('user_id',u.id).order('created_at',{ascending:false}).limit(4);if(error)throw error;const rows=(data||[]).filter(v=>{try{valid(v.payload);return true}catch{return false}});if(data?.length&&!rows.length)throw Error('Cloudové údaje nelze ověřit. Zápis zastaven.');const local=payload(),saved=get(SYNC_MARK,null),mark=saved?.target===target?saved:null;if(saved?.target&&saved.target!==target&&hasData(local))throw Error('Místní údaje patří jinému účtu. Obnov cloudovou verzi ručně.');const decision=selectSync(local,rows,mark);if(decision.action==='pull'){applyCloud(decision.best,target);cloudMessage('Cloud: údaje načteny '+new Date().toLocaleString('cs-CZ'));}else if(decision.action==='same'){confirmLocal(target,local);syncMark(target,decision.best);cloudMessage('Cloud: údaje aktuální.');}else if(decision.action==='push'){const id=uid();const {data:written,error:writeError}=await c.rpc('home_save',{previous:rows[0]?.id??null,reading:local});if(writeError)throw writeError;syncMark(target,written);confirmLocal(target,local);cloudMessage('Cloud: záloha potvrzena '+new Date().toLocaleString('cs-CZ'));if(!equivalent(local,payload()))retry=true;}else if(decision.action==='conflict'){cloudMessage('Rozdílné místní a cloudové změny. Nic nepřepisuji. V Zálohách exportuj místní data nebo obnov nejnovější cloudovou verzi.');}else cloudMessage('Cloud připojen – zatím bez údajů.');}catch(e){cloudMessage('Cloud: '+e.message+' Místní data zůstávají.')}finally{busy=false;if(retry){retry=false;void flush()}}}
document.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;const d=b.dataset;if(d.back){goBack();return}if(d.go){navigate(d.go);return}if(d.deleteReading&&confirm('Smazat odečet?')){state.energy[page].rows=state.energy[page].rows.filter(r=>r.id!==d.deleteReading);save()}if(d.deleteTariff&&confirm('Smazat sazbu?')){const e=state.energy[page.split(':')[1]];e.tariffs=e.tariffs.filter(t=>t.from!==d.deleteTariff);save()}if(d.deleteService&&confirm('Smazat termín?')){state.services=state.services.filter(s=>s.id!==d.deleteService);save()}if(d.ics){const e=state.energy[d.ics],dt=new Date();dt.setHours(18,0,0,0);dt.setDate(e.reminder);if(dt<new Date())dt.setMonth(dt.getMonth()+1);ics('Odečet – '+info[d.ics].name,localdate(dt).slice(0,10),e.reminder,'monthly-'+d.ics)}if(d.serviceIcs){const r=state.services.find(s=>s.id===d.serviceIcs);if(r)ics(r.name,r.due,null,r.id)}});
/* Přehled 1.0.36 – odečty měřidel, nikoli odhady z kotle. */
const energyOrder36=['water','gas','electric'], colors36={water:'#39baf0',gas:'#ffac42',electric:'#e7c34d'};
const monthName36=d=>new Date(d).toLocaleDateString('cs-CZ',{month:'long',year:'numeric'});
const amount36=(v,u)=>Number.isFinite(v)?f(v, u==='m³'?2:1)+' '+u:'—';
const money36=v=>Number.isFinite(v)?f(v,0)+' Kč':'—';
const monthStart36=(d=new Date())=>new Date(d.getFullYear(),d.getMonth(),1);
const monthEnd36=(d=new Date())=>new Date(d.getFullYear(),d.getMonth()+1,1);
function energyIntervals36(k,billing=false){
 const e=state.energy[k],now=Date.now(),rows=e.rows.filter(r=>Number.isFinite(Date.parse(r.dt))&&Date.parse(r.dt)<=now).map(r=>({...r}));
 if(billing&&e.billing?.start&&Number.isFinite(e.billing.value)&&!rows.some(r=>r.dt===e.billing.start))rows.push({dt:e.billing.start,value:e.billing.value});
 rows.sort((a,b)=>Date.parse(a.dt)-Date.parse(b.dt));
 return rows.slice(1).map((b,j)=>{const a=rows[j],s=Date.parse(a.dt),t=Date.parse(b.dt);return {s,t,delta:b.value-a.value,valid:t>s&&b.value>=a.value&&!b.reset}});
}
function period36(k,start,end,ints=energyIntervals36(k)){
 start=+start;end=+end;
 if(!(end>start))return null;
 const e=state.energy[k];let covered=start,total=0,cost=0,priced=true,estimated=false;
 for(const i of ints){
  const a=Math.max(start,i.s),b=Math.min(end,i.t);if(b<=a)continue;
  if(!i.valid||a>covered+1)return null;
  if(a!==i.s||b!==i.t)estimated=true;
  const cuts=[a,...tariffs(e).map(t=>Date.parse(t.from+'T00:00')).filter(t=>t>a&&t<b),b];
  for(let j=1;j<cuts.length;j++){
   const dt=cuts[j]-cuts[j-1],qty=i.delta*dt/(i.t-i.s),tar=tariffAt(e,localdate(new Date(cuts[j-1])));
   total+=qty;if(tar){
    cost+=qty*tar.factor*tar.price;
    // A fixed monthly fee is prorated across each covered calendar month.
    let at=cuts[j-1];while(at<cuts[j]){const next=+monthEnd36(new Date(at)),stop=Math.min(next,cuts[j]);cost+=tar.fixed*(stop-at)/(next-+monthStart36(new Date(at)));at=stop}
   }else priced=false;
  }
  covered=b;if(covered>=end-1)break;
 }
 return covered>=end-1?{total,cost:priced?cost:null,estimated}:null;
}
function latest36(k){return state.energy[k].rows.filter(r=>Number.isFinite(Date.parse(r.dt))&&Date.parse(r.dt)<=Date.now()).sort((a,b)=>Date.parse(a.dt)-Date.parse(b.dt)).at(-1)}
function monthStats36(k,now=new Date()){
 if(k==='gas')return gasMonthModel46(now);
 if(k==='water'){const v=window.Voda52?.mesic?.(now);if(v)return {actual:{total:v.total,estimated:v.estimated,cost:v.cost},predicted:v.predicted,last:latest36(k),source:v.source,auto:true}}
 const m=metrics(k),start=monthStart36(now),end=monthEnd36(now),last=latest36(k),cut=Math.min(+end,Date.parse(last?.dt||''));
 const actual=Number.isFinite(cut)&&cut>+start?period36(k,start,cut):null;
 const recent=m.i?.valid&&Date.parse(m.i.b.dt)<=+now&&+now-Date.parse(m.i.b.dt)<=45*ms;
 const remaining=actual?Math.max(0,+end-cut):0;
 let predicted=null;
 if(actual&&remaining===0)predicted=actual.cost;
 else if(actual&&Number.isFinite(actual.cost)&&recent&&m.t){
  // Forecast remaining days at latest valid rate; fixed fee prorated for remaining month.
  predicted=actual.cost+m.rate*(remaining/ms)*m.t.factor*m.t.price+m.t.fixed*remaining/(+end-+start);
 }else if(!actual&&recent&&m.t)predicted=m.rate*((+end-+start)/ms)*m.t.factor*m.t.price+m.t.fixed;
 return {actual,predicted,last,source:actual?(actual.estimated?'Rozpočteno do ':'Odečty do ')+short(last.dt):'Chybí údaje od začátku měsíce'};
}
// Gas: use cumulative boiler readings, independently of manual meter rows.
// The existing protected read-only RPCs are the only live data source.
let gasAuto46={periods:[],live:{},loaded:false,error:false,loading:false,at:0};
const gasMaxAge46=30*60000;
const gasDate46=t=>new Date(t).toLocaleString('cs-CZ',{timeZone:'Europe/Prague',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
const validGasNumber46=x=>Number.isFinite(x)&&x>=0;
function gasLive46(now=Date.now(),live=gasAuto46.live){
 const r=live?.['8380'];
 return Array.isArray(r)&&validGasNumber46(r[0])&&validGasNumber46(r[1])&&r[0]<=now+60000?{ts:r[0],total:r[1]}:null;
}
function gasMonthModel46(now=new Date(),data=gasAuto46,diary=get(B,null),e=state.energy.gas){
 const timestamp=+now,t=tariffAt(e,dateonly()),live=gasLive46(timestamp,data.live);
 const p=data.periods.find(x=>x.kind==='month'&&+x.idx===0&&Date.parse(x.a)<=timestamp&&Date.parse(x.b)>timestamp);
 const unavailable=(source)=>({actual:null,predicted:null,last:null,source,auto:true,stale:false,t,live,rate:null,predictedKwh:null});
 if(!p||+p.n<2||p.reset===true||!validGasNumber46(p.total)){
  return unavailable(p?.reset?'Kotel: zjištěn reset čítače; odhad nedostupný.':data.error?'Kotel: data nyní nedostupná.':'Čekám na platné měření kotle.');
 }
 const start=Date.parse(p.a),end=Date.parse(p.b);let from=Date.parse(p.first_ts),to=Date.parse(p.last_ts),kwh=p.total,heat=validGasNumber46(p.heat)?p.heat:null,water=validGasNumber46(p.water)?p.water:null,initial=false;
 if(!Number.isFinite(from)||!Number.isFinite(to)||from<start||to<=from||to>timestamp+60000||to>end)return unavailable('Kotel: neplatný interval měření.');
 // An explicitly recorded zero start in the existing diary can extend an
 // initially incomplete month. Never infer zero from an absent reading.
 const dr=(diary?.rows||[]).filter(r=>validGasNumber46(r.total)&&Number.isFinite(Date.parse(r.dt))).sort((a,b)=>Date.parse(a.dt)-Date.parse(b.dt));
 const zero=dr.find(r=>r.total===0&&Date.parse(r.dt)>=start&&Date.parse(r.dt)<=from);
 const prior=zero&&dr.filter(r=>Date.parse(r.dt)>=Date.parse(zero.dt)&&Date.parse(r.dt)<=timestamp);
 const stable=prior&&prior.every((r,i)=>!r.reset&&(!i||r.total>=prior[i-1].total));
 if(zero&&stable&&live&&live.ts>=to&&live.ts<=timestamp+60000&&live.total>=kwh&&live.total>=prior.at(-1).total){
  from=Date.parse(zero.dt);to=live.ts;kwh=live.total;initial=true;
  const h=data.live?.['8378'],w=data.live?.['8379'];
  if(h&&w&&validGasNumber46(h[1])&&validGasNumber46(w[1])&&Math.abs(h[0]-to)<600000&&Math.abs(w[0]-to)<600000&&Math.abs(h[1]+w[1]-kwh)<=1){heat=h[1];water=w[1]}else{heat=null;water=null}
 }
 const stale=timestamp-to>gasMaxAge46||data.error;
 const span=(to-from)/ms,days=(end-start)/ms;
 const rate=span>=.5?kwh/span:null;
 const predictedKwh=rate!==null?Math.max(kwh,rate*days):null;
 const volume=t&&t.factor>0?kwh/t.factor:null;
 const actualCost=t?kwh*t.price+t.fixed*Math.max(0,Math.min(1,(to-start)/(end-start))):null;
 const predicted=t&&predictedKwh!==null?predictedKwh*t.price+t.fixed:null;
 const incomplete=initial||p.unknown_start||from-start>12*60000;
 const source=(stale?'Starší údaje kotle':'Automaticky z kotle')+' · '+gasDate46(to)+(incomplete?' · neúplný začátek měsíce':'');
 return {actual:{total:volume,kwh,cost:actualCost,estimated:true,heat,water},predicted,last:{dt:new Date(to).toISOString()},auto:true,source,stale,t,live,rate,predictedKwh,from,to,start,end,incomplete,initial};
}
function gasTankIntervals46(data=gasAuto46){
 const t=tariffAt(state.energy.gas,dateonly());
 return data.periods.filter(p=>p.kind==='day'&&+p.n>=2&&!p.reset&&!p.unknown_start&&!p.unknown_end&&validGasNumber46(p.total)&&Date.parse(p.last_ts)>Date.parse(p.first_ts)&&Date.parse(p.last_ts)<=Date.now()+60000).sort((a,b)=>Date.parse(a.first_ts)-Date.parse(b.first_ts)).map(p=>({a:{dt:p.first_ts},b:{dt:p.last_ts},valid:true,days:(Date.parse(p.last_ts)-Date.parse(p.first_ts))/ms,units:p.total,delta:t?p.total/t.factor:p.total,cost:t?p.total*t.price:undefined}));
}
function pairGasControl46(row,diary=get(B,null)){
 if(!row||row.reset)return null;const ts=Date.parse(row.dt);
 if(validGasNumber46(row.boilerTotal)&&Number.isFinite(Date.parse(row.boilerAt))&&Math.abs(Date.parse(row.boilerAt)-ts)<=10*60000)return {total:row.boilerTotal,ts:Date.parse(row.boilerAt)};
 const r=(diary?.rows||[]).filter(x=>validGasNumber46(x.total)&&!x.reset&&Math.abs(Date.parse(x.dt)-ts)<=10*60000).sort((a,b)=>Math.abs(Date.parse(a.dt)-ts)-Math.abs(Date.parse(b.dt)-ts))[0];
 return r?{total:r.total,ts:Date.parse(r.dt)}:null;
}
function attachGasControl46(row){
 const l=gasLive46();
 if(!row.reset&&l&&!gasAuto46.error&&Math.abs(Date.parse(row.dt)-l.ts)<=10*60000){row.boilerTotal=l.total;row.boilerAt=new Date(l.ts).toISOString()}
}
function gasControlMarkup46(){
 const e=state.energy.gas,rows=e.rows.filter(r=>Number.isFinite(Date.parse(r.dt))&&Date.parse(r.dt)<=Date.now()).sort((a,b)=>Date.parse(a.dt)-Date.parse(b.dt)),last=rows.at(-1),first=rows.at(-2),a=pairGasControl46(first),b=pairGasControl46(last),t=last&&tariffAt(e,last.dt);
 const diff=first&&last&&!last.reset&&last.value>=first.value?last.value-first.value:null;
 let comparison='';
 if(a&&b&&b.ts>a.ts&&b.total>=a.total&&diff!==null&&diff>0&&t&&t.factor>0){
  const kwh=b.total-a.total,m3=kwh/t.factor,pct=(m3/diff-1)*100;
  comparison='<p class="muted">Kontrola posledního intervalu: plynoměr '+esc(amount36(diff,'m³'))+' · kotel cca '+esc(amount36(m3,'m³'))+' · rozdíl '+esc((pct>=0?'+':'')+f(pct,1)+' %')+'. Přepočet podle uloženého tarifu; časy se mohou mírně lišit.</p>';
 }
 return '<section><h2>Kontrolní samoodečet</h2><div class="grid">'+tile('Poslední skutečný stav',last?amount36(last.value,'m³'):'—',last?gasDate46(Date.parse(last.dt)):'')+tile('Spotřeba mezi odečty',amount36(diff,'m³'),'Hlavní plynoměr')+'</div>'+comparison+'<p class="muted">Stačí jeden skutečný odečet měsíčně. Automatické hodnoty kotle se mezi odečty aktualizují samostatně, nepřičítají se k nim dvakrát.</p></section>';
}
function gasBilling46(m){
 const e=state.energy.gas,b=e.billing,last=latest36('gas');
 if(!b?.start)return '<section><h2>Od posledního vyúčtování</h2><p class="muted">Pro výpočet nastav datum a výchozí stav z vyúčtování.</p><button class="alt" type="button" data-go="settings:gas">Nastavit období</button></section>';
 const base=last&&Date.parse(last.dt)>Date.parse(b.start)?period36('gas',Date.parse(b.start),Date.parse(last.dt),energyIntervals36('gas',true)):null;
 const pair=pairGasControl46(last),l=m.live,t=m.t;
 let volume=base?.total,cost=base?.cost,until=last?.dt,auto=false;
 // Extend the verified meter period strictly AFTER the last physical reading.
 // No automatic extension is permitted without a matching boiler counter.
 const reset=pair&&gasAuto46.periods.some(p=>p.kind==='month'&&p.reset===true&&Date.parse(p.b)>pair.ts&&Date.parse(p.a)<(l?.ts||0));
 if(base&&pair&&l&&t&&t.factor>0&&!reset&&l.ts>=pair.ts&&l.ts>=Date.parse(last.dt)&&l.total>=pair.total){
  const increment=l.total-pair.total;
  volume+=increment/t.factor;
  if(Number.isFinite(cost)){
   cost+=increment*t.price;
   // Fixed fee for the new, non-overlapping interval only.
   let at=Date.parse(last.dt);while(at<l.ts){const next=+monthEnd36(new Date(at)),stop=Math.min(next,l.ts),tar=tariffAt(e,localdate(new Date(at)));if(!tar){cost=null;break}cost+=tar.fixed*(stop-at)/(next-+monthStart36(new Date(at)));at=stop}
  }
  until=new Date(l.ts).toISOString();auto=true;
 }
 return '<section><h2>Od posledního vyúčtování</h2><div class="grid">'+tile('Spotřeba',Number.isFinite(volume)?(auto||base?.estimated?'≈ ':'')+amount36(volume,'m³'):'—',until?'Do '+gasDate46(Date.parse(until)):'')+tile('Odhad nákladů',money36(cost),'Včetně stálých poplatků')+'</div><p class="muted">'+(auto?'Odečty po kontrolní stav + nárůst kotle po tomto stavu (bez dvojího započítání).':base?'Podle hlavního plynoměru do posledního odečtu; pro prodloužení je nutný odpovídající časový stav kotle.':'Chybí souvislé platné odečty od začátku vyúčtování.')+'</p><button class="alt" type="button" data-go="settings:gas">Vyúčtování a sazby</button></section>';
}
function gasMonthChart46(m){
 const months=gasAuto46.periods.filter(p=>p.kind==='month'&&+p.idx>0&&+p.n>=2&&!p.reset&&!p.unknown_start&&!p.unknown_end&&validGasNumber46(p.total)).sort((a,b)=>Date.parse(a.a)-Date.parse(b.a)).map(p=>({x:Date.parse(p.a),y:p.total,label:new Date(p.a).toLocaleDateString('cs-CZ',{timeZone:'Europe/Prague',month:'short'})}));
 if(m.actual)months.push({x:m.start,y:m.actual.kwh,label:new Date(m.start).toLocaleDateString('cs-CZ',{timeZone:'Europe/Prague',month:'short'})});
 return months.length>=2?chart('Spotřeba podle kotle za jednotlivé měsíce',months,'kWh; aktuální měsíc neúplný'):'';
}
function automaticGasOverview46(){
 const m=gasMonthModel46(),a=m.actual,t=m.t,adv=advanceMonthly(t),balance=Number.isFinite(m.predicted)&&Number.isFinite(adv)?adv-m.predicted:null;
 const note=m.incomplete?(m.initial?'Výchozí nula a čas zahájení z deníku jsou orientační; chybí začátek měsíce. ':'Část začátku měsíce není pokryta. '):'';
 const price=t?'Použitá sazba '+f(t.price,4)+' Kč/kWh · '+f(t.factor,5)+' kWh/m³. ':'Není nastavena platná sazba. ';
 return '<section class="summary36"><div><h2>'+esc(monthName36(new Date()))+' · automaticky</h2><small class="'+(m.stale?'due36':'')+'">'+esc(m.source)+'</small><strong class="major36">'+esc(a&&Number.isFinite(a.total)?'≈ '+amount36(a.total,'m³'):a?amount36(a.kwh,'kWh'):'—')+'</strong><span>'+esc(a?amount36(a.kwh,'kWh')+' · spotřeba z kotle':'')+'</span><div class="grid">'+tile('Spotřeba – vytápění',amount36(a?.heat,'kWh'))+tile('Spotřeba – ohřev vody',amount36(a?.water,'kWh'))+tile('Náklady dosud',money36(a?.cost),'Včetně poměrné části stálého platu')+tile('Odhad ceny celého měsíce',money36(m.predicted),'Podle dosavadního tempa')+'</div><p class="muted">'+esc(note+price+'Odhad kotle, nikoli faktura; cena počítána aktuální uloženou sazbou.')+'</p><button class="alt" type="button" data-go="settings:gas">Vyúčtování a sazby</button></div></section><section><h2>Měsíční odhad</h2><div class="grid">'+tile('Průměr za den',amount36(m.rate,'kWh'))+tile('Odhad spotřeby celého měsíce',amount36(t&&Number.isFinite(m.predictedKwh)?m.predictedKwh/t.factor:null,'m³'),amount36(m.predictedKwh,'kWh'))+tile('Záloha / měsíc',money36(adv),'Rozpočtový průměr')+tile('Rozdíl proti záloze',Number.isFinite(balance)?money36(Math.abs(balance)):'—',balance===null?'Nejsou dostatečná data':balance>=0?'Odhadovaná rezerva':'Odhad schodku')+'</div></section>'+gasMonthChart46(m)+gasBilling46(m)+gasControlMarkup46();
}
function repaintGasAuto46(){
 if(page==='home')renderHero36();
 if(page==='gas'){
  const target=$('gasAutoSummary46');if(target)target.innerHTML=automaticGasOverview46();
  const tank=$('gasAutoTank46');if(tank){
   const temp=document.createElement('template');temp.innerHTML=energyTank('gas');
   for(const cls of ['.ndf-live-gauge','.ndf-tank-results','.ndf-tank-note']){const old=tank.querySelector(cls),next=temp.content.querySelector(cls);if(old&&next)old.replaceWith(next)}
  }
 }
}
async function refreshGasAuto46(force=false){
 if(gasAuto46.loading||document.hidden||!['home','gas'].includes(page)||(!force&&Date.now()-gasAuto46.at<110000))return;
 gasAuto46.loading=true;gasAuto46.at=Date.now();
 try{
  const [periods,live]=await Promise.all([H30.rpc('gas35'),H30.rpc('live')]);
  if(!Array.isArray(periods)||!live||typeof live!=='object')throw Error('Chybí data');
  gasAuto46.periods=periods;gasAuto46.live=live;gasAuto46.loaded=true;gasAuto46.error=false;
 }catch{gasAuto46.error=true}finally{gasAuto46.loading=false;repaintGasAuto46()}
}

function miniArt36(k){
 const a=window.NDFTankArt?.[k];
 return a?'<picture><source media="(prefers-reduced-motion: reduce)" srcset="'+esc(a.jpg)+'"><img loading="lazy" decoding="async" src="'+esc(a.gif)+'" alt="" width="66" height="53"></picture>':'<div class="preview-placeholder36" aria-hidden="true">●</div>';
}
const heroIcons39={water:'💧',gas:'🔥',electric:'⚡'};
function heroValue39(value,unit,digits,approx=false){
 if(!Number.isFinite(value))return '<span class="value-number39">—</span>';
 return (approx?'<span class="value-approx39">≈</span>':'')+'<span class="value-number39">'+esc(f(value,digits))+'</span><span class="value-unit39">'+esc(unit)+'</span>';
}
if(window.Voda52)window.Voda52.hero=()=>{if(page==='home'&&document.getElementById('heroStats'))renderHero36()};
function renderHero36(){
 const month=new Date().toLocaleDateString('cs-CZ',{month:'long'});
 $('heroStats').innerHTML=energyOrder36.map(k=>{
  const m=monthStats36(k),u=k==='gas'&&m.actual&&!Number.isFinite(m.actual.total)?'kWh':info[k].unit;
  return '<button type="button" class="hero-stat energy-stat" data-go="'+k+'" style="--energy:'+colors36[k]+'" title="'+esc(m.source)+'"><span class="stat-name"><span class="energy-icon39" aria-hidden="true">'+heroIcons39[k]+'</span>'+info[k].name+'</span><small class="energy-month39">'+esc(month+(k==='gas'?(m.stale?' · starší':' · kotel'):''))+'</small><strong class="energy-value39">'+heroValue39(k==='gas'&&u==='kWh'?m.actual?.kwh:m.actual?.total,u,u==='m³'?2:1,!!m.actual?.estimated)+'</strong><span class="energy-cost39"><small>Odhad za měsíc</small><span class="energy-estimate">'+heroValue39(m.predicted,'Kč',0)+'</span></span></button>';
 }).join('');
}

function home(){
 const today=dateonly(),month=today.slice(0,7);
 $('view').innerHTML='<section class="readouts36"><h2>Samoodečty</h2><p class="muted readout-sub36">Pravidelný odečet na začátku měsíce</p>'+energyOrder36.map(k=>{
  const e=state.energy[k],latest=latest36(k),done=latest?.dt.startsWith(month),day=Number(e.reminder)||1,due=!done&&Number(today.slice(8))>=day;
  return '<div class="read-row36">'+miniArt36(k)+'<div><b>'+info[k].name+'</b><small>'+esc(latest?'Poslední: '+short(latest.dt)+' · '+amount36(latest.value,info[k].unit):'Zatím bez odečtu')+'</small><small class="'+(done?'done36':due?'due36':'')+'">'+(done?'Tento měsíc zapsáno':due?'Připomínka: zadejte odečet':'Termín: '+day+'. den v měsíci')+'</small></div><button type="button" class="alt" data-quickreading36="'+k+'">Zadat odečet</button></div>';
 }).join('')+'</section>';
}
function monthlyGraph36(k){
 const now=new Date(),ints=energyIntervals36(k),last=latest36(k),arr=[];
 for(let i=5;i>=0;i--){
  const start=new Date(now.getFullYear(),now.getMonth()-i,1),end=monthEnd36(start),cut=i===0?Math.min(+end,Date.parse(last?.dt||'')):+end;
  const v=Number.isFinite(cut)?period36(k,start,cut,ints):null;
  arr.push({label:start.toLocaleDateString('cs-CZ',{month:'short'}),v:v?.total,estimated:v?.estimated});
 }
 const hi=Math.max(1,...arr.map(a=>a.v??0));
 return '<div><div class="chart36" role="img" aria-label="Spotřeba za posledních šest měsíců, '+esc(info[k].unit)+'">'+arr.map(a=>'<div class="bar36" title="'+esc(a.label+': '+amount36(a.v,info[k].unit))+'">'+(Number.isFinite(a.v)?'<span class="bar-value36">'+esc((a.estimated?'≈':'')+f(a.v,1))+'</span><span class="bar-fill36" style="--height:'+Math.max(2,Math.round(a.v/hi*65))+'%"></span>':'<span class="bar-missing36"></span>')+'<small>'+esc(a.label)+'</small></div>').join('')+'</div><small>Spotřeba v '+esc(info[k].unit)+' · ≈ časový rozpočet mezi odečty · poslední měsíc neúplný</small></div>';
}
function overview36(k){
 if(k==='gas')return '<div id="gasAutoSummary46">'+automaticGasOverview46()+'</div>';
 const e=state.energy[k],m=metrics(k),cur=monthStats36(k),last=cur.last,b=e.billing,charge=k==='gas'?'kWh':info[k].unit;
 const bill=b?.start&&last&&Date.parse(last.dt)>Date.parse(b.start)?period36(k,Date.parse(b.start),Date.parse(last.dt),energyIntervals36(k,true)):null;
 const recent=m.i?.valid&&Date.parse(m.i.b.dt)<=Date.now()&&Date.now()-Date.parse(m.i.b.dt)<=45*ms;
 const av=recent?m.rate*AVG_MONTH_DAYS:null, monthly=recent?m.cost:null,adv=advanceMonthly(m.t);
 const diff=Number.isFinite(monthly)&&Number.isFinite(adv)?adv-monthly:null;
 let extra=k==='gas'&&Number.isFinite(m.monthly)&&recent?' · cca '+amount36(m.monthly,charge):'';
 return '<section class="summary36"><div><h2>Od posledního vyúčtování</h2><small>'+esc(b?.start?'Od '+short(b.start)+(last?' do '+short(last.dt):''):'Zadejte datum vyúčtování v nastavení')+'</small><strong class="major36">'+esc((bill?.estimated?'≈ ':'')+amount36(bill?.total,info[k].unit))+'</strong><span>Odhad nákladů: <b>'+esc(money36(bill?.cost))+'</b></span><p class="muted">'+(bill?'Podle odečtů, včetně stálých poplatků; nejde o fakturu.':b?.start?'Chybí souvislé platné odečty od začátku období.':'Zatím bez výchozího stavu vyúčtování.')+'</p><button class="alt" type="button" data-go="settings:'+k+'">Vyúčtování a sazby</button></div>'+monthlyGraph36(k)+'</section><section><h2>'+esc(monthName36(new Date()))+'</h2><div class="grid">'+tile('Spotřeba v tomto měsíci',(cur.actual?.estimated?'≈ ':'')+amount36(cur.actual?.total,info[k].unit),cur.source)+tile('Odhad ceny celého měsíce',money36(cur.predicted),'Podle posledního platného tempa')+'</div></section><section><h2>Průměrný měsíc</h2><div class="grid">'+tile('Odhad spotřeby',amount36(av,info[k].unit)+extra,'Přepočet posledního intervalu')+tile('Odhad nákladů',money36(monthly),'Včetně stálých poplatků')+tile('Předepsaná záloha / měsíc',money36(adv),'Rozpočtový průměr')+tile('Rozdíl proti záloze',Number.isFinite(diff)?money36(Math.abs(diff)):'—',diff===null?'Nejsou dostatečná data':diff>=0?'Odhadovaná rezerva':'Odhad schodku')+'</div><p class="muted">'+(k==='gas'?'Plyn je sezónní. Měsíční průměr není předpověď ročního vyúčtování. ':'')+'Odhad není skutečná úhrada ani vyúčtování.</p></section>';
}
function calendar36(k,box){
 let cursor=monthStart36(),selected=dateonly();
 const paint=()=>{
  const day=Number(state.energy[k].reminder)||1,year=cursor.getFullYear(),month=cursor.getMonth(),prefix=localdate(cursor).slice(0,7),n=new Date(year,month+1,0).getDate(),shift=(cursor.getDay()+6)%7,rows=state.energy[k].rows;
  box.innerHTML='<h2>Kalendář odečtů</h2><div class="calendar-header36"><button type="button" class="alt" data-shift36="-1" aria-label="Předchozí měsíc">‹</button><b>'+esc(monthName36(cursor))+'</b><button type="button" class="alt" data-shift36="1" aria-label="Další měsíc">›</button></div><div class="calendar36">'+['Po','Út','St','Čt','Pá','So','Ne'].map(x=>'<small>'+x+'</small>').join('')+'<span></span>'.repeat(shift)+Array.from({length:n},(_,i)=>{
   const d=i+1,key=prefix+'-'+String(d).padStart(2,'0'),has=rows.some(r=>r.dt.slice(0,10)===key);
   return '<button type="button" data-day36="'+key+'" class="'+(has?'has36 ':'')+(d===day?'reminder36 ':'')+(key===dateonly()?'today36':'')+'" aria-pressed="'+(key===selected)+'" aria-label="'+esc(short(key)+(has?' – uložený odečet':d===day?' – termín odečtu':''))+'">'+d+'</button>';
  }).join('')+'</div><small>● uložený odečet · přerušovaný rámeček = termín</small><div class="cal-result36" aria-live="polite"></div>';
  const list=rows.filter(r=>r.dt.slice(0,10)===selected).sort((a,b)=>a.dt.localeCompare(b.dt));
  box.querySelector('.cal-result36').innerHTML='<b>'+esc(short(selected))+'</b>'+ (list.length?list.map(r=>'<p>'+esc(r.dt.slice(11,16)+' · '+amount36(r.value,info[k].unit)+(r.note?' · '+r.note:''))+'</p>').join(''):'<p>Žádný uložený odečet.</p>')+(selected<=dateonly()?'<button type="button" class="alt" data-add36="1">Zadat odečet k tomuto dni</button>':'');
 };
 box.onclick=ev=>{const b=ev.target.closest('button');if(!b)return;if(b.dataset.shift36){cursor=new Date(cursor.getFullYear(),cursor.getMonth()+Number(b.dataset.shift36),1);selected=localdate(cursor).slice(0,10);paint()}else if(b.dataset.day36){selected=b.dataset.day36;paint()}else if(b.dataset.add36){openReading36(selected)}};
 paint();
}
function openReading36(day){
 const form=$('readForm');if(!form)return;const details=form.closest('details');if(details)details.open=true;
 if(day)form.elements.dt.value=day+'T'+localdate().slice(11);
 form.scrollIntoView({block:'start',behavior:'smooth'});form.elements.value.focus({preventScroll:true});
}
function detail36(title,children){const d=document.createElement('details'),s=document.createElement('summary');s.textContent=title;d.append(s,...children);return d}
function energy(k){
 legacyEnergy36(k);
 const view=$('view'),sections=[...view.children],tank=sections.shift(),reading=sections.find(s=>s.querySelector('#readForm')),history=sections.at(-1),others=sections.filter(s=>s!==reading&&s!==history);
 const root=document.createElement('div');root.className='energy-detail36';root.style.setProperty('--energy',colors36[k]);
 tank.querySelector('h2').textContent=info[k].name;if(k==='gas')tank.id='gasAutoTank46';const goal=tank.querySelector('#tankGoalForm');if(goal)goal.replaceWith(detail36('Nastavit cíl spotřeby',[goal.cloneNode(true)]));
 // Preserve the original goal submission after moving the form into a collapsed details panel.
 if($('tankGoalForm'))$('tankGoalForm').onsubmit=ev=>{ev.preventDefault();const n=Number(new FormData(ev.target).get('goal'));if(Number.isFinite(n)&&n>0){state.energy[k].consumptionGoal=n;save()}};
 root.append(tank);root.insertAdjacentHTML('beforeend',overview36(k));
 const quick=document.createElement('section');quick.className='quick36';quick.innerHTML='<button type="button" data-openreading36="1">+ Nový odečet</button><button type="button" class="alt" data-go="settings:'+k+'">Nastavení</button>';root.append(quick);
 const cal=document.createElement('section');cal.className='energy-cal36';root.append(cal);
 root.append(detail36('Zadat nový odečet',[reading]),detail36('Všechny odečty',[history]),detail36(k==='gas'?'Kontrolní odečty, podrobné grafy a smlouvy':'Podrobné grafy, smlouvy a další údaje',others));
 view.replaceChildren(root);calendar36(k,cal);
}
function settings(k){
 legacySettings36(k);
 const e=state.energy[k],b=e.billing||{},section=document.createElement('section');
 section.innerHTML='<h2>Začátek zúčtovacího období</h2><form id="bill36"><label>Datum a čas výchozího stavu z vyúčtování</label><input name="start" type="datetime-local" value="'+esc(b.start||'')+'" max="'+localdate()+'"><label>Výchozí stav měřidla ('+esc(info[k].unit)+') – pokud je uvedený na vyúčtování</label><input name="value" type="number" step="0.001" min="0" value="'+esc(b.value??'')+'"><p class="muted">Bez výchozího stavu se použijí pouze souvislé odečty pokrývající začátek období. Prázdné datum odstraní nastavení období, nikoli odečty.</p><button class="wide">Uložit období</button></form>';
 $('view').prepend(section);
 section.querySelector('form').onsubmit=ev=>{ev.preventDefault();const d=new FormData(ev.target),start=d.get('start'),raw=d.get('value'),value=raw===''?null:Number(raw);if(start&&(!Number.isFinite(Date.parse(start))||Date.parse(start)>Date.now()||(value!==null&&(!Number.isFinite(value)||value<0))))return;if(start){e.billing={start,value}}else delete e.billing;save()};
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b)return;
 if(b.dataset.quickreading36&&info[b.dataset.quickreading36]){navigate(b.dataset.quickreading36);openReading36()}
 else if(b.dataset.openreading36)openReading36();
});

if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>r.update()).catch(()=>status('Offline režim není dostupný.'));
window.addEventListener('online',flush);window.addEventListener('pageshow',()=>{snapshot(false);void flush()});window.addEventListener('storage',e=>{if(e.key==='ndf30.'+B)snapshot(false)});document.addEventListener('visibilitychange',()=>{if(!document.hidden){snapshot(false);void flush()}});$('syncNow').onclick=()=>{if(!cloud){navigate('backup');cloudMessage('Zadej e-mail a heslo ke cloudu.');$('email').scrollIntoView({block:'center'});$('email').focus()}else void flush()};$('appVersion').textContent='Verze '+(window.NDF_VERZE||'1.0.52');initNavigation();render();snapshot(false);void flush();

setInterval(()=>{if(!document.hidden&&!busy&&!document.querySelector('#view input:focus,#view textarea:focus')&&['home','heating'].includes(page))void flush()},120000);

setInterval(()=>{if(!document.hidden)void refreshGasAuto46()},120000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshGasAuto46(true)});window.addEventListener('online',()=>void refreshGasAuto46(true));
