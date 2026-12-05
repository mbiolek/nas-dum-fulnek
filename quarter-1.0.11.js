/* Calendar-quarter gas projection; independent from payment cadence. */
(function(root){
const DAY=86400000,months=[1,3,6,12];
const time=x=>typeof x==='number'?x:Date.parse(x);
const key=x=>{const d=new Date(x);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
function quarter(now){const d=new Date(now),m=Math.floor(d.getMonth()/3)*3;return {start:+new Date(d.getFullYear(),m,1),end:+new Date(d.getFullYear(),m+3,1)}}
function rates(e){return (e?.tariffs||[]).filter(t=>t&&/^\d{4}-\d{2}-\d{2}$/.test(t.from)).slice().sort((a,b)=>a.from.localeCompare(b.from))}
function tariffAt(ts,at){return ts.filter(t=>t.from<=key(at)).at(-1)}
function validTariff(t){return t&&[t.price,t.fixed,t.factor,t.advance].every(Number.isFinite)&&t.price>=0&&t.fixed>=0&&t.factor>0&&t.advance>=0}
function pieces(ts,a,b){if(b<=a)return [];const cuts=[a,b];for(const t of ts){const v=time(t.from+'T00:00');if(v>a&&v<b)cuts.push(v)}let d=new Date(a);for(let n=+new Date(d.getFullYear(),d.getMonth()+1,1);n<b;){cuts.push(n);d=new Date(n);n=+new Date(d.getFullYear(),d.getMonth()+1,1)}const c=[...new Set(cuts)].sort((a,b)=>a-b);return c.slice(1).map((end,i)=>{const start=c[i],d=new Date(start);return {a:start,b:end,t:tariffAt(ts,start),fraction:(end-start)/(+new Date(d.getFullYear(),d.getMonth()+1,1)-+new Date(d.getFullYear(),d.getMonth(),1))}})}
function charge(ts,a,b,rate,kind){let cost=0,units=0;for(const p of pieces(ts,a,b)){if(!validTariff(p.t)||!Number.isFinite(rate))return null;const u=rate*(p.b-p.a)/DAY*(kind==='meter'?p.t.factor:1);units+=u;cost+=u*p.t.price+p.t.fixed*p.fraction}return {cost,units}}
function payments(t){const max=12/(months.includes(t?.advanceMonths)?t.advanceMonths:1);return Number.isInteger(t?.paymentsPerYear)&&t.paymentsPerYear>=1&&t.paymentsPerYear<=max?t.paymentsPerYear:max}
function advance(ts,a,b){let sum=0,assumed=false;for(const p of pieces(ts,a,b)){if(!validTariff(p.t))return {sum:null,assumed:true};assumed||=!Number.isInteger(p.t.paymentsPerYear);sum+=p.t.advance*payments(p.t)/12*p.fraction}return {sum,assumed}}
function annualModel(e,boiler,now){const t=tariffAt(rates(e),now),b=boiler?.budget;const annualAdvance=validTariff(t)?t.advance*payments(t):null;let cost=null,units=null;const valid=b&&[b.winter,b.summer,b.season,b.futurePrice,b.futureFixed].every(Number.isFinite)&&b.winter>=0&&b.summer>=0&&b.season>=0&&b.season<=365&&b.futurePrice>0&&b.futureFixed>=0;if(valid){units=b.winter*b.season+b.summer*(365-b.season);cost=units*b.futurePrice+12*b.futureFixed}return {annualAdvance,count:t?payments(t):null,amount:t?.advance??null,cost,units,b:valid?b:null,difference:cost!==null&&annualAdvance!==null?annualAdvance-cost:null}}
function readings(rows,field,asOf){return (rows||[]).filter(r=>r&&Number.isFinite(time(r.dt))&&time(r.dt)<=asOf&&Number.isFinite(r[field])&&r[field]>=0).slice().sort((a,b)=>time(a.dt)-time(b.dt))}
function recent(rows,field){const b=rows.at(-1),a=rows.at(-2);if(!a||!b||b.reset||b[field]<a[field]||time(b.dt)<=time(a.dt))return null;return {rate:(b[field]-a[field])/((time(b.dt)-time(a.dt))/DAY),a:time(a.dt),b:time(b.dt),days:(time(b.dt)-time(a.dt))/DAY,assumedBase:/předpokládan|odhadovan/i.test(a.note||'')}}
function project(e,boiler,now=Date.now(),kind='meter'){
const q=quarter(now),ts=rates(e),m=readings(e?.rows,'value',now),b=readings(boiler?.rows,'total',now),mr=recent(m,'value'),br=recent(b,'total'),r=kind==='boiler'?br:mr;
const result={...q,kind,rate:r,latestMeter:m.length?time(m.at(-1).dt):null,advance:advance(ts,q.start,q.end),observed:null,remaining:null,total:null,difference:null,interpolated:false,baselineMissing:false};
if(!r)return result;
// Meter costs through its latest reading in this quarter. Never count the same gas twice.
let through=Math.min(q.end,Math.max(q.start,result.latestMeter??q.start)),cursor=q.start,cost=0,units=0,ok=true;
for(let i=1;i<m.length;i++){const a=m[i-1],z=m[i],at=time(a.dt),zt=time(z.dt),lo=Math.max(q.start,at),hi=Math.min(through,zt);if(hi<=lo)continue;if(lo>cursor||zt<=at||z.reset||z.value<a.value){ok=false;break}const c=charge(ts,lo,hi,(z.value-a.value)/((zt-at)/DAY),'meter');if(!c){ok=false;break}cost+=c.cost;units+=c.units;cursor=hi;if(lo!==at||hi!==zt)result.interpolated=true}
if(cursor<through)ok=false;
if(ok&&through>q.start)result.observed={cost,units,through};
if(!ok)result.baselineMissing=true;
if(through===q.start)result.baselineMissing=true;
const tail=charge(ts,through,q.end,r.rate,kind);
if(ok&&tail&&!result.baselineMissing){result.remaining=tail;result.total=cost+tail.cost}
else if(through===q.start){const full=charge(ts,q.start,q.end,r.rate,kind);if(full){result.remaining=full;result.total=full.cost}}
if(result.total!==null&&result.advance.sum!==null)result.difference=result.advance.sum-result.total;
return result;
}
const fmt=(n,d=0)=>Number.isFinite(n)?n.toLocaleString('cs-CZ',{maximumFractionDigits:d}):'—';
const cash=n=>Number.isFinite(n)?fmt(n)+' Kč':'—';
const date=t=>new Date(t).toLocaleDateString('cs-CZ');
function render(e,boiler,kind='meter',now=Date.now()){
const p=project(e,boiler,now,kind),r=p.rate,adv=p.advance.sum;
const tile=(name,val)=>'<div class="tile"><span>'+name+'</span><strong>'+val+'</strong></div>';
const balance=p.difference===null?'Nelze zatím porovnat':p.difference>=0?'Pod průměrným rozpočtem o '+cash(p.difference):'Nad průměrným rozpočtem o '+cash(-p.difference);
const period=date(p.start)+' – '+date(p.end-1);
const notes=[kind==='boiler'?'Výhled podle počítadla kotle (kWh); nejde o další samostatnou spotřebu. Dosavadní část je z plynoměru.':'Výhled podle plynoměru, přepočteného na kWh dle sazby.'];
if(r)notes.push('Tempo z '+date(r.a)+' – '+date(r.b)+' ('+fmt(r.days,1)+' dne).');
if(r?.days>45)notes.push('Dlouhý interval mísí léto a zimu; nový odečet výrazně zpřesní výhled.');
if(r?.assumedBase)notes.push('Výchozí odečet je předpokládaný, výhled je nejistý.');
if(p.interpolated)notes.push('Stav k začátku čtvrtletí je odhadnut rozdělením spotřeby v čase.');
if(p.baselineMissing)notes.push('Chybí pokrytí odečty od začátku čtvrtletí; případná celková částka je pouze model celého období.');
if(p.advance.assumed)notes.push('Počet záloh za rok není potvrzen u všech sazeb; u starších sazeb se předpokládá plný počet plateb.');
notes.push('Zálohy = průměrný rozpočet podle počtu plateb za rok, nikoli skutečné platby v tomto čtvrtletí. Zimní překročení samo o sobě neznamená roční nedoplatek. Budoucí tarif je podle uložených sazeb; bez nové sazby se použije poslední známá. Odhad není vyúčtování.');
return '<section class="quarter-panel"><h2>Čtvrtletní výhled plynu</h2><p class="muted">'+period+' · kalendářní čtvrtletí</p><div class="grid">'+tile('Náklady do posledního odečtu',cash(p.observed?.cost))+tile('Odhad zbývající části',cash(p.remaining?.cost))+tile('Odhad za celé čtvrtletí',cash(p.total))+tile('Průměrný rozpočet čtvrtletí',cash(adv))+'</div><p class="quarter-result '+(p.difference===null?'':p.difference>=0?'quarter-ok':'quarter-over')+'">'+balance+'</p><p class="muted">'+notes.join(' ')+'</p></section>'+renderAnnual(e,boiler,now);
}
function renderAnnual(e,boiler,now){const a=annualModel(e,boiler,now),tile=(name,val)=>'<div class="tile"><span>'+name+'</span><strong>'+val+'</strong></div>';const description=a.b?'Model: '+fmt(a.b.season)+' zimních dní × '+fmt(a.b.winter,1)+' kWh/den, '+fmt(365-a.b.season)+' ostatních dní × '+fmt(a.b.summer,1)+' kWh/den. Pracovní cena '+fmt(a.b.futurePrice,4)+' Kč/kWh a '+cash(a.b.futureFixed)+'/měs. Neověřený budoucí tarif. Model lze upravit v ročním rozpočtu deníku kotle.':'Pro sezónní roční model doplň zimní a letní tempo a modelové ceny v deníku kotle.';return '<section class="quarter-panel"><h2>Roční výhled – se zohledněním sezóny</h2><div class="grid">'+tile('Roční zálohy',cash(a.annualAdvance))+tile('Počet plateb',a.count===null?'—':fmt(a.count)+' × '+cash(a.amount))+tile('Model roční spotřeby',a.units===null?'—':fmt(a.units)+' kWh')+tile('Model ročních nákladů',cash(a.cost))+'</div><p class="quarter-result '+(a.difference===null?'':a.difference>=0?'quarter-ok':'quarter-over')+'">'+(a.difference===null?'Nelze zatím porovnat':a.difference>=0?'Modelová roční rezerva '+cash(a.difference):'Modelový roční nedostatek '+cash(-a.difference))+'</p><p class="muted">'+description+' Zálohy vycházejí z aktuálního předpisu; budoucí předpis i ceny se mohou změnit. Nejde o předpověď skutečného vyúčtování.</p></section>'}
root.NDFQuarter={project,render,quarter,recent,annualModel};
})(typeof window==='undefined'?globalThis:window);
