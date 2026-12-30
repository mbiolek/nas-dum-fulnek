// Náš dům Fulnek 1.0.52 r26 – rozpoznání otevřeného okna z čidel v patře a v přízemí.
// Jen upozornění v aplikaci. Nic nezapisuje do kotle ani do cloudu.
// Otevřené okno: teplota spadne aspoň o 0,9 °C rychlostí aspoň 1,5 °C/h během nejvýš 40 minut.
// Venkovní vzduch je suchý, proto musí zároveň klesnout vlhkost aspoň o 1 % (když ji čidlo měří).
// Chybné nulové údaje čidla (mimo 5–40 °C) se vynechají.
// Samovolné chladnutí (útlum, mráz venku) je pomalejší, asi 0,1–1 °C za hodinu.
// Čidla na baterie posílají údaj po změně o 0,5 °C, proto se okno pozná se zpožděním asi 10–20 minut.
(()=>{
const OKNO_MIN=40,POKLES=0.9,RYCHLOST=1.5,CERSTVE_H=3,SKRYTO='ndf52.okno.skryto'
const MISTA={prizemi:'Přízemí',patro:'Patro'}
let data=null,nacita=false,cas=0
const cislo=v=>{const n=typeof v==='string'?Number(v.replace(',','.')):Number(v);return Number.isFinite(n)?n:null}
const ts=v=>typeof v==='number'?v:Date.parse(v)
const fmt=(v,d=1)=>v.toFixed(d).replace('.',',')
const hm=t=>new Date(t).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'})
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])

// rows: [[čas,teplota,vlhkost]], topeni: [[čas,modulace %]]. Vrací seznam událostí od nejstarší.
function rozpoznej(rows,topeni=[]){
 const r=(rows||[]).map(x=>[ts(x[0]),cislo(x[1]),cislo(x[2])]).filter(x=>Number.isFinite(x[0])&&x[1]!==null&&x[1]>=5&&x[1]<=40).sort((a,b)=>a[0]-b[0])
 const m=(topeni||[]).map(x=>[ts(x[0]),cislo(x[1])]).filter(x=>Number.isFinite(x[0])&&x[1]!==null)
 const kandidati=[]
 for(let i=1;i<r.length;i++){
  let best=null
  for(let j=i-1;j>=0&&r[i][0]-r[j][0]<=OKNO_MIN*6e4;j--){
   const pokles=r[j][1]-r[i][1],h=(r[i][0]-r[j][0])/36e5
   if(h>0&&pokles>=POKLES-1e-9&&pokles/h>=RYCHLOST&&(!best||pokles>best.pokles))best={j,pokles}
  }
  if(best)kandidati.push({od:r[best.j][0],do:r[i][0],j:best.j,i})
 }
 const udalosti=[]
 for(const k of kandidati){
  const u=udalosti.at(-1)
  if(u&&k.od<=u.do){if(k.do>u.do){u.do=k.do;u.i=k.i}if(k.od<u.od){u.od=k.od;u.j=k.j}}else udalosti.push({...k})
 }
 return udalosti.map(u=>{
  const a=r[u.j],b=r[u.i],min=Math.max(1,Math.round((b[0]-a[0])/6e4))
  const vlhkost=a[2]!==null&&b[2]!==null?b[2]-a[2]:null
  const topi=m.some(([t,v])=>v>0&&t>=a[0]-15*6e4&&t<=b[0])
  return {od:a[0],do:b[0],t0:a[1],t1:b[1],pokles:a[1]-b[1],min,rychlost:(a[1]-b[1])/(min/60),
   vlhkost,topi}
 }).filter(u=>u.vlhkost===null||u.vlhkost<=-1)
}

async function nacti(){
 if(nacita||!window.H30?.rpc)return
 nacita=true
 try{
  const rpc=async(k,a)=>{try{return await window.H30.rpc(k,a)}catch{return null}}
  const [prizemi,patro,mod]=await Promise.all([rpc('history35',{sensor:'prizemi',period:24}),rpc('history35',{sensor:'patro',period:24}),rpc('graph',{hours:24,metric:'8326'})])
  const body=mod?.points||[]
  data={prizemi:rozpoznej(prizemi||[],body),patro:rozpoznej(patro||[],body)}
  cas=Date.now()
  window.Okno52.prekresli?.()
 }catch{data={prizemi:[],patro:[]};cas=Date.now()}finally{nacita=false}
}

function upozorneni(){
 if(!window.H30?.profile)return ''
 if(data===null||Date.now()-cas>10*6e4){if(!nacita)nacti();if(data===null)return ''}
 let skryto=0;try{skryto=+localStorage.getItem(SKRYTO)||0}catch{}
 const radky=[]
 for(const [k,jm] of Object.entries(MISTA)){
  const u=(data[k]||[]).at(-1)
  if(!u||Date.now()-u.do>CERSTVE_H*36e5||u.do<=skryto)continue
  radky.push({u,t:esc(jm+': '+hm(u.od)+'–'+hm(u.do)+' spadla teplota o '+fmt(u.pokles)+' °C za '+u.min+' min ('+fmt(u.t0)+' → '+fmt(u.t1)+' °C)'
   +(u.vlhkost!==null&&u.vlhkost<=-1?', vlhkost '+fmt(u.vlhkost,1)+' %':'')+(u.topi?', kotel přitom topil':'')+'.')})
 }
 if(!radky.length)return ''
 const posledni=Math.max(...radky.map(x=>x.u.do))
 return '<div class="warn52" data-okno-upozorneni><b>Otevřené okno?</b><small>'+radky.map(x=>x.t).join('<br>')
  +' Takhle rychle dům sám nechladne. Pokud se větrá, po zavření okna se teplota vrátí sama.</small>'
  +'<div class="grid"><button type="button" class="ghost" data-okno-skryt="'+posledni+'">Vím o tom</button></div></div>'
}

document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-okno-skryt]');if(!b)return
 e.preventDefault();e.stopPropagation()
 try{localStorage.setItem(SKRYTO,b.dataset.oknoSkryt)}catch{}
 b.closest('[data-okno-upozorneni]')?.remove()
})

window.Okno52={upozorneni,nacti,rozpoznej,prekresli:null}
})()
