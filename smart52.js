(()=>{
window.FULNEK_READ52=true;window.ENABLE_DAYS52=true;
const M=FulnekModel,ok=Number.isFinite,fmt=(n,u='',d=1)=>ok(n)?n.toLocaleString('cs-CZ',{maximumFractionDigits:d})+' '+u:'—',cz=n=>fmt(n,'Kč',0),date=t=>new Date(t).toLocaleString('cs-CZ',{dateStyle:'short',timeStyle:'short'}),esc=s=>String(s??'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';')
const params={
642:['Začátek dovolené','Dovolená prvního topného okruhu (firmware č. 9).',''],
643:['Konec dovolené','Poslední den dovolené.',''],
648:['Provoz o dovolené','Mráz = dům vypnutý s ochranou, Jmenovitý = natopit.',''],
10000:['Topení podle místností','Kotel dostává nejnižší teplotu v domě (firmware č. 9).',''],
700:['Režim','Tlačítko druhu provozu na panelu: 1 Automatický (auto), 2 Útlum (měsíc), 3 Komfort (sluníčko), 0 Ochranný (vypnuto, z aplikace nejde).',''],
710:['Komfort','Referenční teplota při běžném vytápění.','°C'],
712:['Útlum','Referenční teplota mimo komfortní dobu.','°C'],
714:['Protimrazová ochrana','Bezpečnostní mez. Trvale chráněná.','°C'],
720:['Strmost křivky','Jak silně při ochlazení venku roste teplota vody.',''],
721:['Posun křivky','Posun požadavku na vodu v celém rozsahu.','°C'],
726:['Adaptace křivky','Automatické přizpůsobení regulátorem.',''],
730:['Mez léto/zima','Venkovní teplota pro přechod mezi sezónami.','°C'],
750:['Vliv místnosti','Váha pokojové odchylky v regulátoru. Shelly nejsou jeho přímý vstup.','%'],
760:['Diference vypnutí','Pokojová odchylka pro vypnutí při aktivním pokojovém vlivu.','°C'],
770:['Rychlé natopení','Dočasné zvýšení cíle při přechodu na komfort.','°C'],
780:['Rychlý útlum','Chování při přechodu do nižšího režimu.',''],
790:['Optimalizace zapnutí','Největší předstih zahájení komfortního programu.','min'],
791:['Optimalizace vypnutí','Největší předstih ukončení vytápění.','min'],
800:['Zvýšení útlumu od','Venkovní mez začátku zvýšení útlumového cíle.','°C'],
801:['Zvýšení útlumu do','Venkovní mez konce zvýšení útlumového cíle.','°C'],
1610:['Teplá voda','Žádaná teplota zásobníku.','°C'],
6110:['Časová konstanta','Nastavená setrvačnost budovy v regulátoru, nikoli doba natopení.','h']}
const protectedIds=[714,726,750,760,800,801,6110],names=['Doma','Spánek','Nepřítomnost','Dovolená','Rychlé natopení','Inteligentní automatika'],key='fulnek-plan-52'
const tile=(a,v,b='',color='')=>'<div class="tile52"><small>'+a+'</small><strong style="color:'+color+'">'+esc(v)+'</strong><small>'+esc(b)+'</small></div>',grid=a=>'<div class="grid">'+a.join('')+'</div>',btn=(id,t,active=false)=>'<button type="button" data-do="'+id+'" aria-pressed="'+active+'">'+t+'</button>',field=(k,title,v,type='number',attr='min="0" step="any"')=>'<label class="'+(type.includes('date')?'wide52':'')+'">'+title+'<input name="'+k+'" type="'+type+'" value="'+esc(v)+'" '+attr+'></label>',group=(title,s,open=false)=>'<details '+(open?'open':'')+'><summary>'+title+'</summary>'+s+'</details>'
const defaults=()=>({mode:0,levels:[22,19,17.5,null,22,22],policy:'Ruční',fires:[],history:[],budget:{advance:4000,reserve:0,start:new Date().getFullYear()+'-01-01',end:(new Date().getFullYear()+1)+'-01-01'}})
let data,host,context,cfg,view,epoch=0,forecast=[],forecastAt=0

let revision=null,advice=null,notice='',fetching=false
const projected=()=>Object.fromEntries(['mode','levels','policy','fires','budget','off','plan'].filter(k=>Object.hasOwn(cfg,k)).map(k=>[k,cfg[k]]))
function remotePanel(){
 const active=Date.parse(advice?.until)>Date.now()
 return '<details><summary>Synchronizace návrhů · '+esc(notice||'Místní')+'</summary><p>Návrhy správce bez povelů. Načtení nahradí místní návrh.</p>'+btn('pull','Načíst společný plán')+(revision!==null?btn('push','Uložit společný plán'):'')+'<p>'+esc(active?advice.label:'Bez čerstvého doporučení')+(active&&advice.start?' · '+date(advice.start):'')+'</p>'+(active?(advice.model||[]).map(x=>'<small>'+esc(x.room)+' · natápění '+fmt(x.speed,'°C/h')+' · noční chladnutí τ '+fmt(x.tau,'h')+' · '+fmt(x.nights,'nocí')+'</small>').join(''):'')+'</details>'
}
async function sync(push=false,initial=false){
 if(fetching||!host?.isConnected||!H30.profile.owner)return
 let el=host, local=JSON.stringify(projected()),user=H30
 if(push&&revision===null)return
 fetching=true
 try{
 const r=await H30.rpc('plan52',push?{expected:revision,draft:projected()}:{})
 if(el!==host||user!==H30||!H30.profile.owner||!Number.isInteger(r?.rev)||JSON.stringify(projected())!==local||host.dataset.dirty)return
 if(initial&&cfg.unsent){revision=cfg.base===r.rev?r.rev:null;notice='Místní návrh čeká na rozhodnutí';return}
 revision=r.rev;advice=r.advice
 if(r.cfg){delete cfg.off;delete cfg.plan;Object.assign(cfg,r.cfg);cfg.unsent=false;cfg.base=revision;homeVault.setItem(key,JSON.stringify(cfg))}
 notice='Verze '+revision
 }catch(e){if(host===el){notice=e.message?.includes('conflict')?'Konflikt · načtěte verzi správce':'Místní · server nedostupný';revision=null;advice=null}}
 finally{fetching=false;if(host===el&&!host.dataset.dirty&&!host.querySelector('#action52 form')){draw();if(!initial)host.lastElementChild.open=true}}
}
function load(){try{return JSON.parse(homeVault.getItem(key))||defaults()}catch{return defaults()}}
function save(note){if(!H30.profile.owner)return;delete host.dataset.dirty;cfg.base=revision;cfg.unsent=true;notice="Místní změny";advice=null;cfg.fires=cfg.fires.slice(-200);cfg.history.unshift([Date.now(),note]);cfg.history=cfg.history.slice(0,200);homeVault.setItem(key,JSON.stringify(cfg));draw()}
function fresh(id){const [t,n]=data.live[id]||[];return ok(n)&&t<=Date.now()&&Date.now()-t<([8310,8314,8326,8700].includes(+id)?360000:2400000)?n:null}
const modeName=(k,v)=>!ok(v)?'—':k==642||k==643?(v?v%100+'. '+Math.floor(v/100)+'.':'vypnuto'):k==648?['Mráz','Redukovaný','Jmenovitý'][v]||'—':k==10000?['Vyp','Zap'][v]||'—':k==700?(['0 · Ochrana','1 · Automatický','2 · Útlum','3 · Komfort'][v]||'—'):k==780?['Vyp','Do útlumu','Do ochrany'][v]||'—':k==726?['Vyp','Zap'][v]||'—':fmt(v,params[k][2],2)
function room(k,metric='temp'){const r=data.ht47[k],age=Date.now()-Date.parse(r?.[metric+'_ts']);return age>=0&&age<(r?.usb?900000:9000000)&&ok(r[metric])?r[metric]:null}
function planning(){
 const a=['prizemi','patro'],hum=a.map(k=>room(k,'rh')),actual=a.map(k=>room(k))
 const m=M.learn(data.rooms,context.diary,data.weather,cfg.fires)
 const humidity=hum.every(ok)?Math.max(...hum):null
 let text=cfg.plan?'Návrat '+date(cfg.plan.when)+' · '+fmt(cfg.plan.goal,'°C'):'Návrat není naplánovaný.'
 if(cfg.plan){let r=M.plan({learned:m,now:Date.now(),arrival:cfg.plan.when,goal:cfg.plan.goal,actual,out:fresh(8700),forecast:Date.now()-forecastAt<3600000?forecast:[],lower:cfg.levels[2],moist:humidity})
 text+=' · '+(cfg.plan.when<=Date.now()?'Termín již uplynul.':cfg.off?'Při vypnutí nelze předpokládat udržení útlumové teploty.':r.why||('Odhad začátku '+date(r.start)+(r.start<Date.now()?' · předstih už nestačí':'')+(r.weather?' · s předpovědí':' · bez předpovědi')))}
 return '<p>'+esc(text)+'</p><small>'+esc('Úseky teploty • přízemí '+m.prizemi.length+' / patro '+m.patro.length+(humidity>=70?' · Vysoká vlhkost, zkontrolujte větrání.':''))+'</small>'
}
// Přehled na úvodní stránce: co kotel dělá, kdo ho řídí, teploty, základní ovládání a poslední povel.
let posledniPovel=null
const STAV_POVELU={verified:'ověřeno',restored:'návrat ověřen',mismatch:'nesouhlasí','manual-check':'kontrola na panelu',unverified:'nepotvrzeno',blocked:'odmítnuto'}
const md=t=>{const d=new Date(t);return (d.getMonth()+1)*100+d.getDate()}
const pred=t=>{const m=Math.round((Date.now()-t)/60000);return m<1?'právě teď':m<60?'před '+m+' min':m<1440?'před '+Math.floor(m/60)+' h '+(m%60)+' min':date(t)}
// Animace kotle: plamen podle modulace (8326), proudění při běžícím čerpadle (8304) nebo hořáku,
// radiátory žhnou podle teploty vody (8310), při ohřevu TUV teče voda do zásobníku. Bez spojení vše šedé.
function kotelSvg({spojeni,mod,voda,zpat,cerpadlo,tuv,mist}){
 const hori=spojeni&&mod>0,tece=spojeni&&(cerpadlo||hori),topi=tece&&!tuv&&ok(voda)&&voda>30
 const zar=topi?Math.max(0,Math.min(1,(voda-30)/40)):0,ohen=0.85+Math.min(100,mod||0)/400
 const tepla=`rgb(${Math.round(120+135*zar)},${Math.round(130-40*zar)},${Math.round(140-100*zar)})`
 const potrubi=(d,c,on,id)=>'<path d="'+d+'" class="tr52" stroke="'+c+'"/>'+(on?'<path d="'+d+'" class="tok52'+(id?' '+id:'')+'"/>':'')
 const rad=(x,y,i)=>{let f='';for(let j=0;j<7;j++)f+='<rect x="'+(x+6+j*11)+'" y="'+(y+4)+'" width="7" height="34" rx="3" fill="'+tepla+'"/>'
  const v=topi?[0,1,2].map(j=>'<path class="vlna52" style="animation-delay:'+(j*0.6)+'s" d="M'+(x+18+j*22)+' '+(y-4)+' q4 -6 0 -12 q-4 -6 0 -12" />').join(''):''
  return '<g><rect x="'+x+'" y="'+y+'" width="88" height="42" rx="6" class="rad52"/>'+f+v+'<text x="'+(x+44)+'" y="'+(y+58)+'" class="t52">'+esc(mist[i])+'</text></g>'}
 const plamen=hori?'<g class="plamen52" style="transform:scale('+ohen.toFixed(2)+')"><path d="M60 118 c-14 -10 -10 -26 0 -40 c3 12 12 14 10 26 c4 -4 4 -10 3 -14 c8 10 8 24 -13 28z" fill="#ff8a1f"/><path d="M60 116 c-7 -6 -5 -15 0 -22 c2 7 7 9 5 15 c-1 4 -3 6 -5 7z" fill="#ffd34d"/></g>':'<path d="M48 118 h24" stroke="#5a6b70" stroke-width="3" stroke-linecap="round"/>'
 return '<svg class="k52'+(spojeni?'':' off52')+'" viewBox="0 0 360 200" role="img" aria-label="'+esc((hori?'Hořák hoří, ':'Hořák nehoří, ')+(tece?'voda proudí, ':'voda stojí, ')+(topi?'radiátory topí':tuv&&hori?'ohřívá se teplá voda':'radiátory netopí'))+'">'
  +potrubi('M96 36 H214 V120 H236',"#e4572e",tece&&!tuv)+potrubi('M214 36 H236','#e4572e',tece&&!tuv)
  +potrubi('M236 54 H204 V144','#3a86c8',tece&&!tuv)+potrubi('M236 144 H96','#3a86c8',tece&&!tuv)
  +potrubi('M96 176 H124','#e4572e',tece&&tuv)
  +rad(236,16,0)+rad(236,106,1)
  +'<rect x="124" y="156" width="40" height="40" rx="12" class="tuv52'+(tuv&&hori?' horka52':'')+'"/><text x="144" y="181" class="t52">TUV</text>'
  +'<rect x="24" y="22" width="72" height="150" rx="10" class="kotel52"/><rect x="36" y="62" width="48" height="68" rx="6" class="okno52"/>'+plamen
  +'<text x="60" y="48" class="t52">Kotel</text><text x="60" y="152" class="t52 m52">'+(hori?'plyn '+fmt(mod,'%',0):'plyn')+'</text>'
  +'<path d="M60 172 V194 H6" class="tr52" stroke="#d9b13b"/>'+(hori?'<path d="M6 194 H60 V172" class="tok52 plyn52"/>':'')
  +'<text x="155" y="27" class="t52 m52">'+(ok(voda)?fmt(voda,'°C',0):'')+'</text><text x="155" y="137" class="t52 m52">'+(ok(zpat)?fmt(zpat,'°C',0):'')+'</text>'
  +'</svg>'
}
function prehled(){
 const L=data.live,popis=k=>String(L[k]?.[2]||''),r700=fresh(700),z=fresh(642),k=fresh(643),p648=fresh(648),dnes=md(Date.now())
 const vsechno=Object.values(L).map(x=>x?.[0]).filter(ok),posledni=vsechno.length?Math.max(...vsechno):null
 const spojeni=ok(fresh(8310))||ok(fresh(8700))
 const dovolena=z>0&&k>0&&(z<=k?dnes>=z&&dnes<=k:dnes>=z||dnes<=k)
 const zadana=fresh(8741),komf=fresh(710),utl=fresh(712),mod=fresh(8326),stavKotle=ok(fresh(8005))?popis(8005):''
 const faze=!ok(zadana)?'':zadana===komf?'komfort '+fmt(zadana,'°C'):zadana===utl?'útlum '+fmt(zadana,'°C'):'žádaná '+fmt(zadana,'°C')
 const kdo=dovolena?'Dovolená do '+modeName(643,k)+' · '+(['Mráz (jen ochrana)','útlum','komfort'][p648]||'')
  :r700===1?'Podle programu kotle':r700===2?'Ručně: trvale útlum':r700===3?'Ručně: trvale komfort':r700===0?'Ochranný režim (vypnuto)':'Režim neznámý'
 const co=!spojeni?'Bez spojení s kotlem':mod>0?(/TUV|vod/i.test(stavKotle)?'Ohřívá vodu':'Topí'):'Netopí'
 const barva=!spojeni?'chyba':dovolena||r700!==1?'pozor':'ok'
 const chip=t=>t?'<span>'+esc(t)+'</span>':''
 const mist=['prizemi','patro'].map((x,i)=>{const t=room(x),ts=Date.parse(data.ht47[x]?.temp_ts);return tile(['Přízemí','Patro'][i],fmt(t,'°C'),(ok(zadana)?'cíl '+fmt(zadana,'°C')+' · ':'')+(ok(ts)?pred(ts):'bez údaje'))})
 const smi=window.FULNEK_RW1?.includes(700),dov=window.FULNEK_RW1?.includes(648),plan2=serverPlany?.find(x=>['waiting','running','sent'].includes(x.status))
 const natapi=plan2?.code===700&&r700===3
 const ovladani=smi?'<div class="ovl52">'+btn('r700-1','Program',r700===1&&!dovolena)+btn('r700-3',natapi?'Natápí':'Komfort',r700===3&&!dovolena)+btn('r700-2','Útlum',r700===2&&!dovolena)
  +btn('natopit','Natopit',natapi)+btn('vikend',serverRada?'Víkend do '+dm(serverRada.az):'Víkend',!!serverRada)+(dov?(dovolena?btn('dovkonec','Zapnout')+btn('dovkonec','Dovolená do '+modeName(643,k),true):btn('vypnout','Vypnout')+btn('odjezd','Dovolená')):'')+'</div>':''
 const teplota=smi&&window.FULNEK_RW1.includes(710)&&ok(komf)?'<div class="krok52"><span>Komfortní teplota</span>'+btn('k710-','−')+'<button type="button" class="hodnota52" data-do="k710=" title="Zadat teplotu">'+fmt(komf,'°C')+'</button>'+btn('k710+','+')+'</div>':''
 const akce=dov?'<div class="chips">'+btn('plan','Naplánovat návrat')+'</div>':''
 const pp=posledniPovel,plan=serverPlany?.find(x=>['waiting','running','sent'].includes(x.status))
 const povely='<div class="line52 prov52"><span>Poslední povel</span><b>'+(pp?esc((params[pp.code]?.[0]||pp.code)+': '+modeName(pp.code,pp.from)+' → '+modeName(pp.code,pp.to)):'—')+'<small>'+(pp?esc(pred(Date.parse(pp.sent))+' · '+(STAV_POVELU[pp.final]||'probíhá')):'')+'</small></b></div>'
  +(serverRada?'<div class="line52 prov52"><span>Víkend</span><b>'+esc('do '+dm(serverRada.az))+'<small>'+esc(serverRada.dalsi?'další Komfort '+date((serverRada.dalsi-115)*1000):'bez dalšího Komfortu')+(serverRada.posledni?.status==='skipped'?' · naposledy vynecháno ('+(DUVOD_RADY[serverRada.posledni.result]||serverRada.posledni.result)+')':'')+'</small></b></div>':'')
  +'<div class="line52 prov52"><span>Naplánováno</span><b>'+(plan?esc('natápění '+date((plan.until-115)*1000)):'nic')+'<small>'+(plan?esc(STAV_PLANU[plan.status]||plan.status):'')+'</small></b></div>'
 return '<div class="stav52 '+barva+'"><small>Kotel teď</small><h2>'+esc(co)+'</h2><p>'+esc(kdo+(faze&&!dovolena?' · '+faze:''))+'</p>'+kotelSvg({spojeni,mod,voda:fresh(8310),zpat:fresh(8314),cerpadlo:fresh(8304)===1,tuv:/TUV|vod/i.test(stavKotle),mist:['Patro '+fmt(room('patro'),'°C'),'Přízemí '+fmt(room('prizemi'),'°C')]})+ovladani+(!spojeni&&posledni?'<small>Poslední údaj '+esc(pred(posledni))+'</small>':'')+'</div>'
  +grid(mist)+modelInfo()+teplota+akce+(smi?'':'<small>Ovládání kotle je jen na zařízení přidaném pro povely (Nastavení › Uživatelé, oprávnění a zařízení).</small>')+povely
}
// Etapa 6: odhad modelu domu. Jen informace, nic nezapisuje. Bez nasazené migrace 17 se nezobrazí.
let model52=null
async function nactiModel(){try{model52=await H30.rpc('model52');if(host?.isConnected&&view==='home'&&!host.dataset.dirty)draw()}catch{model52=null}}
function modelInfo(){
 const m=model52?.mistnosti;if(!Array.isArray(m)||!m.length)return ''
 const jm={prizemi:'Přízemí',patro:'Patro'},doba=h=>h<1?Math.max(5,Math.round(h*60/5)*5)+' min':Math.floor(h)+' h'+(Math.round(h%1*60)>=5?' '+Math.round(h%1*60)+' min':'')
 const r=m.map(x=>{const n=+x.n7||0,ch=Number.isFinite(+x.chyba7)&&n>=10?' · přesnost ±'+(+x.chyba7).toFixed(1).replace('.',',')+' °C ('+n+' úseků)':' · přesnost se teprve měří'
  const nat=Number.isFinite(+x.natopeni_h)&&x.natopeni_h!==null?'22 °C asi za '+doba(+x.natopeni_h):'22 °C už má nebo odhad chybí'
  return '<div class="line52"><div><b>'+esc(jm[x.room]||x.room)+'</b><small>'+esc(nat+ch)+'</small></div></div>'}).join('')
 return '<details class="model52"><summary>Odhad modelu domu</summary>'+r+'<small>Model se učí z měření a nic nezapisuje do kotle.</small></details>'
}
async function nactiPovel(){try{const h=await (await import('./rw1.mjs')).povely();posledniPovel=h?.[0]||null;if(host?.isConnected&&view==='home'&&!host.dataset.dirty)draw()}catch{}}
function quick(){
 
 return '<div class="hero52"><small>Plán vytápění · bez zápisu</small><h2>Vytápění · '+(cfg.off?'Vypnutí prostoru':names[cfg.mode])+'</h2><small>Pokojový cíl '+(cfg.off?'—':fmt(cfg.levels[cfg.mode],'°C'))+' · Kotel řídí místní program.</small></div><div class="chips">'+[btn('0','Doma',cfg.mode===0&&!cfg.off),btn('1','Spánek',cfg.mode===1),btn('away','Odjíždíme',cfg.mode===2),btn('on','Zapnout vytápění'),btn('plan','Naplánovat návrat')].join('')+'</div><div id="action52"></div>'+planning()+planKotle()+(cfg.plan||serverPlany?.some(x=>x.status==='waiting')?btn('cancel','Zrušit plánovaný návrat'):'')+'<small>'+(window.FULNEK_RW1?.includes(648)?'Doma a Spánek ukládají jen návrh. Naplánovat návrat nastaví v kotli dovolenou a natopení.':'Volby ukládají jen návrh. Do regulátoru se nic neposílá.')+'</small>'
}
function panel(){
 let f=fresh(8310),r=fresh(8314),a=room('prizemi'),b=room('patro'),diff=ok(f)&&ok(r)&&Math.abs(data.live[8310][0]-data.live[8314][0])<16000?f-r:null
 const month=data.months.find(x=>x.kind==='month'&&+x.idx===0&&!x.reset&&x.n>=2)
 const cards=[tile('Režim kotle',modeName(700,fresh(700))),tile('Venku',fmt(fresh(8700),'°C')),tile('Přízemí',fmt(a,'°C'),fmt(room('prizemi','rh'),'% RH')),tile('Patro',fmt(b,'°C'),fmt(room('patro','rh'),'% RH')),tile('Komfort / útlum',fmt(fresh(710))+' / '+fmt(fresh(712),'°C')),tile('Kotel',fmt(f,'°C'),'8310','#bc3827'),tile('Zpátečka',fmt(r,'°C'),'8314','#1f69b0'),tile('Rozdíl ΔT',fmt(diff,'K')),tile('Modulace',fmt(fresh(8326),'%'),'Výkon v kW není měřen'),tile('Starty',fmt(fresh(8331)),fmt(fresh(8330),'h'))]
 if(month)cards.push(tile('Plyn · měřená část měsíce',fmt(month.total,'kWh'),ok(context.tariff?.price)&&ok(month.total)?'Odhad bez paušálu '+cz(context.tariff.price*month.total):'Cena není nastavená'))
 let table=Object.entries(params).map(([k,[name,help]])=>{
 const v=fresh(k),old=data.live[k],snap=cfg.snapshot,read=protectedIds.includes(+k)
 return '<div class="line52"><div><b>'+k+' · '+name+'</b><small>'+help+'</small></div><b>'+esc(modeName(k,v))+'<small>'+(!ok(v)&&old?'Starší '+esc(modeName(k,old[1]))+' · '+date(old[0]):ok(v)?date(old[0]):snap?'Archiv '+esc(snap.date)+' · '+esc(modeName(k,snap.values[k])):'Nedostupné')+'</small></b>'+(read?'<small>Jen čtení</small>':window.FULNEK_RW1?.includes(+k)&&ok(v)?btn('rw1-'+k,'Upravit'):'<button disabled title="Chybí ověřený rozsah a oprávnění">Upravit 🔒</button>')+'</div>'
 }).join('')
 return '<span class="cap">KOTEL / PLÁNOVÁNÍ • ZÁPIS UZAMČEN</span><h2>Vytápění</h2>'+grid(cards)+quick()+group('Režimy a inteligentní asistent','<div class="chips">'+btn('manual','Ruční',cfg.policy==='Ruční')+btn('advice','Inteligentní asistent',cfg.policy==='Asistent')+'<button disabled>Autonomní 🔒</button></div><form data-kind="levels">'+grid(names.map((s,i)=>field('l'+i,s+' · °C',cfg.levels[i],'number','step="0.1" min="5" max="30" '+(i===3?'':'required'))))+'<button>Uložit pokojové cíle</button></form><div class="chips">'+names.slice(2).map((s,i)=>btn(i+2,s,cfg.mode===i+2)).join('')+'</div>'+btn('fire','Zaznamenat přitápění krbem')+'<small>Po zaznamenání vyřadíme z učení následující čtyři hodiny.</small>',true)+group('Vyhodnocení provozu',insight(a,b),true)+group('Parametry regulátoru · 18','<p>Poslední data z cloudu. Úpravy jsou uzamčené, dokud nebude ověřen zápis, meze a krok.</p><label>Načíst soukromý odečet JSON do místního archivu<input type=file accept="application/json" id=archive52></label><small>Archivní odečet slouží pouze pro srovnání.</small>'+table)+group('Historie plánů a změn','<p>Žádný potvrzený zápis do kotle. Návrhy na tomto zařízení</p>'+cfg.history.map(([t,s])=>'<p>'+date(t)+' · '+esc(s)+'</p>').join(''))
}
function insight(a,b){
 let med=k=>M.median(data.series[k]?.map(x=>x[1]).filter(ok)||[]),counter=k=>{let v=data.series[k]?.map(x=>x[1]).filter(ok);return v?.length>1&&v.every((x,i)=>!i||x>=v[i-1])?v.at(-1)-v[0]:null}
 const days=data.daily.filter(x=>ok(x.heat)&&ok(x.water)&&ok(x.outside))
 let trends=days.filter(x=>x.outside<17).map(x=>x.heat/(18-x.outside))
 const cold=context.diary.filter(x=>ok(x.out)&&x.out<0)
 return grid([tile('Rozdíl pater',fmt(ok(a)&&ok(b)?Math.abs(a-b):null,'°C')),tile('Zpátečka · medián',fmt(med(8314),'°C')),tile('Modulace · medián',fmt(med(8326),'%')),tile('Přírůstek startů ≈',fmt(counter(8331)),fmt(counter(8330),'h')),tile('Topení / den',fmt(M.median(days.map(x=>x.heat)),'kWh')),tile('TUV / den',fmt(M.median(days.map(x=>x.water)),'kWh')),tile('Topení na denostupeň',fmt(M.median(trends),'kWh/K'),days.length+' úplných dnů'),tile('Ruční měření v mrazu',String(cold.length),fmt(cold.length?Math.min(...cold.map(x=>x.out)):null,'°C'))])+'<small>Agregovaná data za posledních 7 dní. U čítačů jde o rozdíl průměrů krajních intervalů.</small><p>'+(cfg.policy==='Asistent'&&ok(a)&&ok(b)&&Math.abs(a-b)>1?'Nejdřív prověřte rozdíl mezi patry a přitápění krbem. ':'')+'Křivku zatím neměňte. Pro porovnání potřebujeme celé cykly útlumu a dohřevu za podobného počasí. Úspora zatím není průkazná.</p>'
}
function gas(){
 const c=cfg.budget,m=M.budget(c,context.meter,context.diary,Date.now(),data.months,data.daily),pay=ok(c.paid)?c.paid:null
 const chart=(title,x,y,u,legend)=>{
 const max=Math.max(1,...m.series.flatMap(s=>[s[x],s[y]]).filter(ok))
 return '<h3>'+title+'</h3><small>'+legend+'</small><div class="bars">'+m.series.map(s=>'<div>'+[x,y].map(k=>'<i title="'+fmt(s[k],u)+'" style="height:'+(ok(s[k])?100*s[k]/max:0)+'%"></i>').join('')+'</div>').join('')+'</div><div class="labels">'+m.series.map(s=>'<span>'+(s.m+1)+'</span>').join('')+'</div>'
 }
 let settings='<form data-kind="budget">'+grid([field('start','Začátek',c.start,'date','required'),field('end','Konec mimo období',c.end,'date','required'),...Object.entries({advance:'Záloha Kč / měsíc',paid:'Skutečně zaplaceno Kč',price:'Plyn Kč/kWh bez DPH',delivery:'Distribuce Kč/kWh bez DPH',fixed:'Paušál Kč/měs. bez DPH',vat:'DPH %',factor:'Přepočet kWh/m³',reserve:'Rezerva Kč'}).map(([k,t])=>field(k,t,c[k],'number','min="0" step="any" '+(['advance','reserve'].includes(k)?'required':'')))])+'<button>Uložit rozpočet</button></form>'
 if(m.error)return '<p>'+m.error+'</p>'+settings
 for(let s of m.series){s.cost=ok(s.actual)&&m.tariff?s.actual*m.price+c.fixed*(1+c.vat/100):null}
 
 return '<span class="cap">PLYN / SEZÓNNÍ ODHAD</span><h2>Roční rozpočet a úspory</h2><div class="hero52"><small>12 × '+cz(c.advance)+'</small><h2>'+cz(m.budget)+'</h2><small>Rezerva '+cz(c.reserve)+'</small>'+(ok(m.cost)?'<meter value="'+m.cost+'" max="'+Math.max(1,m.budget,m.cost)+'"></meter>':'')+'</div>'+grid([tile('Zaplacené zálohy',cz(pay)),tile('Plynoměr',fmt(m.delta,'m³'),'Mezi dvěma krajními odečty'),tile('Náklad do odečtu ≈',cz(m.cost),m.last?.dt?.slice(0,10)),tile('Zbývá po rezervě',cz(m.left)),tile('Výhled za období',cz(m.expected),'Scénář s vysokou nejistotou'),tile('Saldo při 12 zálohách',cz(ok(m.expected)?m.budget-m.expected:null),'Plus znamená přeplatek'),tile('Zbývající spotřeba',fmt(m.kwh,'kWh',0),fmt(m.m3,'m³')),tile('Potřebná úspora',cz(m.save),fmt(m.expected>0?100*m.save/m.expected:null,'%'))])+(m.save>0?'<p class="warn52">Výhled překračuje cíl po rezervě. Prověřte dobu komfortu, porovnejte noční útlum včetně dohřevu a ověřte tarif.</p>':'')+'<p>'+(!m.exact?'Pro zbývající rozpočet chybí odečet v den začátku a další platný odečet. ':'')+(!m.tariff?'Doplňte tarif, DPH a přepočet z faktury. ':'')+'Výpočet předpokládá jeden tarif. Částky jsou odhady, skutečnou cenu určí vyúčtování.</p>'+group('Období, tarif a platby',settings,!m.tariff)+chart('Spotřeba plynu · kWh','actual','estimate','kWh','Zelená • kotel za dostupné části měsíců. Zlatá • sezónní scénář.')+chart('Čerpání rozpočtu · Kč','cost','limit','Kč','Zelená • odhad z kotle s paušálem. Zlatá • měsíční podíl cíle.')+group('Číselný přehled a metoda','<p>Scénář používá '+m.pairs+' intervalů deníku. Topení vážíme podle rozdílu proti 18 °C a orientační sezónní křivky. TUV má denní základ. Chybějící sloupce nejsou nuly.</p>'+m.series.map(s=>'<p>'+(s.m+1)+'. měsíc · kotel '+fmt(s.actual,'kWh')+' · scénář '+fmt(s.estimate,'kWh')+' · limit '+cz(s.limit)+'</p>').join(''))+'<p>Porovnání hlavního měřidla a kotle najdete ve stávající kontrole samoodečtů pod rozpočtem.</p>'
}
// Rozbalené sekce si aplikace pamatuje i po F5 a novém otevření, i když stránku sestaví znovu (např. po povelu RW1).
const rozbaleno=new Set((()=>{try{return JSON.parse(localStorage.getItem('sm52-rozbaleno')||'[]')}catch{return []}})())
const nazev=d=>d.querySelector(':scope>summary')?.textContent.split(' · ')[0]||''
function zapamatuj(e){const d=e.target;if(d.tagName!=='DETAILS'||!host?.contains(d))return;const n=nazev(d);if(!n)return;d.open?rozbaleno.add(n):rozbaleno.delete(n);try{localStorage.setItem('sm52-rozbaleno',JSON.stringify([...rozbaleno]))}catch{}}
document.addEventListener('toggle',zapamatuj,true)
if(window.Voda52)window.Voda52.prekresli=()=>{if((view==='gas'||view==='home')&&host?.isConnected&&!host.dataset.dirty)draw()}
if(window.Okno52)window.Okno52.prekresli=()=>{if(view==='home'&&host?.isConnected&&!host.dataset.dirty)draw()}
function draw(){
 if(!host?.isConnected||!H30.profile.owner)return
 host.innerHTML=(view==='gas'?gas()+(window.Voda52?.html()||'')+remotePanel():view==='home'?(window.Okno52?.upozorneni()||'')+(window.Voda52?.upozorneni()||'')+prehled()+group('Plánování a návrhy',quick()+remotePanel()):panel()+remotePanel())+(view==='heating'?group('Podepsaný odečet RW1','<label>Parametr<select data-code>'+Object.entries(params).map(([k,[name]])=>'<option value="'+k+'" '+(k==='710'?'selected':'')+'>'+k+' · '+esc(name)+'</option>').join('')+'</select></label>'+(window.FULNEK_READ52===true?btn('read52','Ověřit odečet'):'<small>Čeká na ověření RO2 a přístupových pravidel.</small>')+'<p data-result role="status"></p>')+group('Historie povelů RW1','<p data-hist52>Povely z tohoto účtu se načtou na vyžádání.</p>'+btn('hist52','Načíst historii')):'')
 for(const d of host.querySelectorAll('details'))if(rozbaleno.has(nazev(d)))d.open=true
}
async function actions(e){
 const k=e.target.closest('[data-do]')?.dataset.do;if(!k||!H30.profile.owner)return
 if(k.startsWith('rw1-')){const code=+k.slice(4);(await import('./rw1.mjs')).request(code,fresh(code),draw);return}
 const hotovo=()=>{nactiPovel();nactiPlany();draw()}
 if(k.startsWith('r700-')){let cil=+k.slice(5);const v=fresh(700);if(!ok(v))return alert('Chybí čerstvá hodnota režimu z kotle. Zkuste to za několik minut.');if(cil===v){if(cil===1)return;cil=1}(await import('./rw1.mjs')).request(700,v,hotovo,cil);return}
 if(k==='k710='){const v=fresh(710);if(!ok(v))return alert('Chybí čerstvá hodnota z kotle.');(await import('./rw1.mjs')).request(710,v,hotovo);return}
 if(k==='k710-'||k==='k710+'){const v=fresh(710);if(!ok(v))return alert('Chybí čerstvá hodnota z kotle.');(await import('./rw1.mjs')).request(710,v,hotovo,v+(k==='k710+'?0.5:-0.5));return}
 if(['odjezd','dovkonec','vypnout','natopit','vikend'].includes(k)){const R=await import('./rw1.mjs');R[{odjezd:'odjezd',dovkonec:'ukoncitDovolenou',vypnout:'vypnout',natopit:'natopit',vikend:'vikend'}[k]]({hodnoty:{642:poslední(642),643:poslední(643),648:poslední(648),700:fresh(700)},hotovo});return}
 if(k==='hist52'){const el=host.querySelector('[data-hist52]');el.textContent='Načítám…';try{await (await import('./rw1.mjs')).historie(el)}catch{el.textContent='Historie není dostupná.'}return}
 const dest=host.querySelector('#action52');if(k==='plan')dest?.closest('details')?.setAttribute('open','')
 if(k==='read52'){
 const el=host,user=H30,report=el.querySelector('[data-result]'),select=el.querySelector('[data-code]'),code=Number(select.value),button=e.target.closest('button')
 if(button.disabled||window.FULNEK_READ52!==true||!Object.hasOwn(params,code))return
 button.disabled=true;select.disabled=true;report.textContent='Čekám na přímý odečet…'
 try{
 const {readController}=await import('./read52.mjs')
 const r=await readController(code)
 if(host===el&&H30===user&&user.profile.owner)report.textContent=code+' · '+modeName(code,r.value)+' · přijato '+date(Date.now())+' · pouze odečet'
 }catch(err){report.textContent=({'bez-hodnoty':'Kotel hodnotu nevrátil. Parametr je asi vypnutý (---), nebo ho kotel nemá.',cas:'Odpověď z kotle nepřišla včas. Zkuste to znovu.','bez-vyzvy':'Olimex neposlal výzvu, je asi bez spojení. Zkuste to za chvíli.',locked:'Čtení je teď na serveru zamčené.',denied:'Na čtení nemáte oprávnění.'})[err?.duvod]||'Odečet nepotvrzen. Zkontrolujte připojení a oprávnění.'}
 finally{button.disabled=false;select.disabled=false}
 return
 }
 if(k==="pull"||k==="push")return sync(k==="push");if(k==='plan'){dest.innerHTML='<form data-kind="plan">'+field('when','Datum a čas návratu v místním čase','','datetime-local','required')+field('goal','Pokojový cíl °C',cfg.levels[0],'number','min="5" max="30" step="0.1" required')+'<button>Uložit návrat jako návrh</button></form>';return}
 if(k==='away'){dest.innerHTML='<p>Pouze návrh pro vytápění místností. TUV a ochrany zůstávají beze změny.</p>'+btn('2','Útlum na '+fmt(cfg.levels[2],'°C'))+btn('off','Vypnutí vytápění místností · návrh');return}
 if(k==='cancel'){delete cfg.plan;const w=serverPlany?.find(x=>x.status==='waiting');if(w&&confirm('Zrušit i uložené natápění v kotli? Dovolená v kotli zůstane, vypnete ji v Parametrech (642 → 0).'))(await import('./rw1.mjs')).zrusitPlan(w.id).then(nactiPlany);return save('Návrat zrušen')}
 if(k==='fire'){cfg.fires.push(Date.now());return save('Krb • začátek přitápění')}
 if(k==='advice'||k==='manual'){cfg.policy=k==='advice'?'Asistent':'Ruční';return save(cfg.policy)}
 if(k==='3'&&!ok(cfg.levels[3])){dest.textContent='Nejdřív nastavte teplotu dovolené.';return}
 cfg.off=k==='off';cfg.mode=cfg.off?2:k==='on'?0:Number(k);save(cfg.off?'Návrh vypnutí prostoru':names[cfg.mode])
}
// Etapa 5: plán návratu do kotle (dovolená 642/643/648 a předem podepsané natopení 648 → Jmenovitý).
let serverPlany=null,serverRada=null
const dm=t=>{const [,m,d]=String(t).split('-').map(Number);return d+'. '+m+'.'}
const DUVOD_RADY={dovolena:'dovolená nebo vypnuto','bez-dat':'chybí čerstvé údaje z kotle',hotovo:'už zapnuto','bez-komfortu':'Komfort ten den nezapnul Víkend',rucne:'ruční volba má přednost','rezim-2':'ručně útlum','rezim-3':'už komfort','rezim-0':'ochranný režim'}
const poslední=k=>{const v=data.live[k];return v&&ok(v[1])?v[1]:null}
function zacatek(){
 const a=['prizemi','patro'],hum=a.map(k=>room(k,'rh')),actual=a.map(k=>room(k)),m=M.learn(data.rooms,context.diary,data.weather,cfg.fires)
 const r=M.plan({learned:m,now:Date.now(),arrival:cfg.plan.when,goal:cfg.plan.goal,actual,out:fresh(8700),forecast:Date.now()-forecastAt<3600000?forecast:[],lower:cfg.levels[2],moist:hum.every(ok)?Math.max(...hum):null})
 return ok(r.start)?r.start:null
}
async function kotliNavrat(){
 if(!H30.profile.owner||!window.FULNEK_RW1?.includes(648)||!cfg.plan)return
 const start=zacatek()
 if(!start||start<Date.now()+600000)return alert('Návrat je uložen jako návrh. Natápění by muselo začít hned nebo dřív, než za 10 minut, proto se do kotle neposílá. Natopte ručně (648 → 2, případně 700 → 3).')
 if(!confirm('Nastavit plán návratu i v kotli?\nDovolená do dne příjezdu a natápění od '+date(start)+'.'))return
 const R=await import('./rw1.mjs')
 await R.naplanovatNavrat({prijezd:cfg.plan.when,start,hodnoty:{642:poslední(642),643:poslední(643),648:poslední(648)},hotovo:()=>{nactiPlany();draw()}})
}
async function nactiPlany(){if(!window.FULNEK_RW1?.includes(648))return;try{const R=await import('./rw1.mjs');serverPlany=await R.plany();serverRada=R.aktivniRada();if(host?.isConnected&&view==='home')draw()}catch{}}
const STAV_PLANU={waiting:'čeká',running:'odesílá se',sent:'odesláno, ověřuje se',verified:'provedeno a ověřeno',failed:'nepovedlo se',cancelled:'zrušeno',expired:'prošlé',skipped:'vynecháno'}
function planKotle(){
 const p=serverPlany?.find(x=>['waiting','running','sent'].includes(x.status))||serverPlany?.[0]
 if(!p)return ''
 return '<small>'+esc('Kotel: natápění '+date((p.until-115)*1000)+' · '+(STAV_PLANU[p.status]||p.status)+(p.result&&p.status==='failed'?' ('+p.result+')':''))+'</small>'
}
function submit(e){
 e.preventDefault();e.stopPropagation();if(!H30.profile.owner)return
 let entries=Object.fromEntries(new FormData(e.target)),n=k=>entries[k]===''?null:Number(entries[k])
 switch(e.target.dataset.kind){
 case 'levels':cfg.levels=names.map((_,i)=>n('l'+i));return save('Upraveny cíle místností')
 case 'plan':{const when=Date.parse(entries.when);if(!(when>Date.now()))return alert('Vyberte budoucí čas.');cfg.plan={when,goal:n('goal')};save('Návrat '+date(when));return kotliNavrat()}
 case 'budget':{const next=Object.fromEntries(Object.keys(entries).map(k=>[k,['start','end'].includes(k)?entries[k]:n(k)]))
 if(M.budget(next,[],[]).error||next.reserve>=next.advance*12)return alert('Zkontrolujte roční období a rezervu.');cfg.budget=next;return save('Uložen rozpočet')}
 }
}
let cache,stamp=0
async function getData(){
 if(cache&&Date.now()-stamp<300000)return cache
 let rpc=async(k,a)=>{try{return await H30.rpc(k,a)}catch{return null}}
 let series={},rooms={}
 await Promise.all(['prizemi','patro'].map(async sensor=>rooms[sensor]=await rpc('history35',{period:168,sensor})||[]))
 await Promise.all(['8700','8314','8326','8331','8330'].map(async metric=>series[metric]=(await rpc('graph',{hours:168,metric}))?.points||[]))
 let daily=window.ENABLE_DAYS52===true?(await rpc('days52'))||[]:[]
 let months=(await rpc('gas35')||[]).filter(r=>r.kind==='month')
 stamp=Date.now();return cache={daily,rooms,series,months,weather:series[8700]}
}
// Owner-only recovery warning, independent of the current application section.
let checkInFlight=false,checkedUser=null,lastCheck=0
async function watch710(){
 const user=window.H30,panel=document.getElementById('main30')
 let box=document.getElementById('rw1-alert710')
 if(!user?.profile?.owner||!panel||panel.hidden){box?.remove();checkedUser=null;return}
 if(document.hidden||checkInFlight||(checkedUser===user&&Date.now()-lastCheck<30000))return
 checkInFlight=true;checkedUser=user;lastCheck=Date.now()
 try{
  const {data,error}=await user.c.rpc('rw1_alert710')
  if(error||user!==window.H30||!user.profile?.owner||panel.hidden)return
  if(data==='locked'||data==='restored'){box?.remove();return}
  if(data!=='alarm'&&data!=='pending')return
  if(!box){box=document.createElement('div');box.id='rw1-alert710';box.setAttribute('role','alert');box.style.cssText='padding:14px;background:#75271d;color:white;font-weight:600;line-height:1.45';panel.prepend(box)}
  const message=data==='alarm'?'RW1 · Návrat na 22 °C není potvrzen. Další zápisy jsou zablokované. Na panelu kotle zkontrolujte parametr 710. Pokud zůstal na 21,5 °C po testu, obnovte místně původních 22 °C a ověřte údaj. Při jiné hodnotě nebo nejistotě kontaktujte servis.':'RW1 · Probíhá ověření návratu parametru 710. Nezadávejte další povely.'
  if(box.textContent!==message)box.textContent=message
 }catch{}finally{checkInFlight=false}
}
setTimeout(watch710,3500)
setInterval(watch710,60000)
document.addEventListener('visibilitychange',watch710)
async function mount(page,ctx){
 watch710()
 let seq=++epoch;host?.remove();host=null
 if(!['home','gas','heating'].includes(page)||!window.H30?.profile?.owner)return
 view=page;context=ctx;cfg=load();revision=null;notice="";advice=null
 host=document.createElement('section');host.className='sm52'
 if(page==='heating')document.querySelector('#heatingPanel .heatHead')?.after(host)
 else{const v=document.getElementById('view'),w=document.getElementById('ndfWeatherPanel');if(page==='home'&&w&&w.parentElement===v?.parentElement)w.after(host);else v.prepend(host)}
 host.onchange=async e=>{
 if(e.target.id!=='archive52')return
 const file=e.target.files[0];if(!file||file.size>8192)return
 try{
 const x=JSON.parse(await file.text())
 if(x.mode!=='read-only'||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||!ok(Date.parse(x.date))||Object.keys(params).some(k=>x.values[k]!==null&&!ok(x.values[k])))throw Error()
 cfg.snapshot={date:x.date,values:Object.fromEntries(Object.keys(params).map(k=>[k,x.values[k]]))}
 save('Načten soukromý archiv ze dne '+x.date)
 }catch{alert('Neplatný soubor odečtů.')}
 };host.onclick=actions;host.onsubmit=submit;host.oninput=()=>host.dataset.dirty="1"
 data={daily:[],live:{},ht47:{},rooms:{},weather:[],series:{},months:[]};draw()
 if(page==='home'||page==='heating')import('./rw1.mjs').then(m=>m.pripravit()).then(z=>{nactiPlany();if(page==='home'){nactiPovel();nactiModel()}if(z&&epoch===seq&&!host.dataset.dirty)draw()}).catch(()=>{})
 let query=async name=>{try{return await H30.rpc(name)}catch{return null}}
 let [history,live,status]=await Promise.all([getData(),query('live'),query('status35')])
 if(epoch!==seq)return; sync(false,true)
 data={...history,live:live||{},ht47:status?.ht47||{}}
 if(!host.querySelector(':focus,#action52 form')&&!host.dataset.dirty)draw()
}
window.smart52=mount
window.fulnekForecast52=j=>{forecast=(j.time||[]).map((t,i)=>[Date.parse(t),j.temperature_2m[i]]);forecastAt=Date.now()}
setInterval(()=>{if(host?.isConnected&&!document.hidden&&!host.querySelector(':focus,#action52 form,[data-code]:disabled')&&!host.dataset.dirty&&view!=='gas'){
 const open=[...host.querySelectorAll('details')].map(d=>d.open);let el=host
 Promise.all([H30.rpc('live'),H30.rpc('status35'),getData()]).then(([live,status,h])=>{if(host!==el||host.dataset.dirty||host.querySelector(':focus,#action52 form'))return;data={...h,live,ht47:status.ht47||{}};draw();host.querySelectorAll('details').forEach((d,i)=>d.open=!!open[i])}).catch(()=>{if(host===el){data.live={};data.ht47={};draw()}})
 }},60000)
})()
