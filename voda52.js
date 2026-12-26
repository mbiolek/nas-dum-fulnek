// Voda ze SmVaK: denní spotřeba, stav od vyúčtování v Kč a import CSV z portálu SmVaK (Naměřené stavy → Export do CSV).
// Nic se nestahuje z portálu automaticky, heslo k portálu aplikace nezná.
(()=>{
'use strict';
const ok=Number.isFinite,esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const fmt=(n,u='',d=2)=>ok(n)?n.toLocaleString('cs-CZ',{maximumFractionDigits:d})+(u?' '+u:''):'—'
const dm=s=>{const [y,m,d]=String(s).slice(0,10).split('-');return +d+'. '+(+m)+'.'}
const MES=['leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec']
let data=null,stav='',nacita=false
async function nacti(){
 if(nacita||!window.H30?.profile)return;nacita=true
 try{data=await window.H30.rpc('water52')}catch{data=null}finally{nacita=false}
 window.Voda52.prekresli?.();window.Voda52.hero?.()
}
// Měsíc pro dlaždici na hlavní stránce: spotřeba od 1. dne měsíce podle denních dat SmVaK a odhad za celý měsíc.
// Vrátí null, když data nejsou (dlaždice pak použije ruční odečty).
function mesic(now=new Date()){
 if(data===null&&!nacita)nacti()
 const dny=data?.days,cena=+data?.bill?.price
 if(!Array.isArray(dny)||!dny.length)return null
 const praha=now.toLocaleDateString('sv-SE',{timeZone:'Europe/Prague'}),klic=praha.slice(0,7)
 const [y,m]=klic.split('-').map(Number),vMesici=new Date(Date.UTC(y,m,0)).getUTCDate()
 const tento=dny.filter(x=>String(x[0]).slice(0,7)===klic&&ok(+x[1]))
 if(!tento.length)return null
 const m3=tento.reduce((a,x)=>a+ +x[1],0),posl=tento[tento.length-1][0],den=+String(posl).slice(8,10)
 const odhad=tento.some(x=>x[2]),zbyva=Math.max(0,vMesici-den)
 const p30=dny.filter(x=>ok(+x[1])&&!x[2]).slice(-30),prumer=p30.length?p30.reduce((a,x)=>a+ +x[1],0)/p30.length:m3/tento.length
 const celkem=m3+prumer*zbyva
 return {total:m3,estimated:odhad,last:posl,predictedM3:celkem,cost:ok(cena)?m3*cena:null,predicted:ok(cena)?celkem*cena:null,price:ok(cena)?cena:null,
  source:'SmVaK: denní data do '+dm(posl)+(ok(cena)?', odhad podle průměru 30 dní a ceny '+fmt(cena,'Kč/m³')+' s DPH':'')}
}
// Řádek CSV: datum (d.m.rrrr), volitelně čas, a číslo s desetinnou čárkou. Se časem = stav vodoměru, bez času = denní spotřeba.
function rozeber(text){
 const states=[],days=[]
 for(const line of String(text).split(/\r?\n/)){
  const t=line.match(/(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);if(!t)continue
  const zbytek=line.slice(t.index+t[0].length),cisla=[...zbytek.matchAll(/-?\d+[,.]\d{1,6}/g)].map(x=>+x[0].replace(',','.'))
  if(!cisla.length)continue
  const den=t[3]+'-'+t[2].padStart(2,'0')+'-'+t[1].padStart(2,'0')
  if(t[4]!==undefined){const v=cisla[cisla.length-1];if(v>=0&&v<1e6)states.push([den+'T'+t[4].padStart(2,'0')+':'+t[5]+':'+(t[6]||'00'),v])}
  else{const v=cisla[0];if(v>=0&&v<50)days.push([den,v,false])}
 }
 return {states,days}
}
function graf(dny){
 const d=dny.slice(-31),max=Math.max(0.1,...d.map(x=>+x[1]))
 return '<div class="bars">'+d.map(x=>'<div><i title="'+esc(dm(x[0])+' · '+fmt(+x[1],'m³',3)+(x[2]?' · dopočet':''))+'" style="height:'+(100*x[1]/max)+'%;'+(x[2]?'opacity:.45':'')+'"></i></div>').join('')+'</div><div class="labels">'+d.map((x,i)=>'<span>'+(i%5===0?esc(dm(x[0])):'')+'</span>').join('')+'</div>'
}
function html(){
 if(!window.H30?.profile)return ''
 if(data===null&&!nacita)nacti()
 const owner=!!window.H30.profile.owner,b=data?.bill,l=data?.last,s=data?.since,dny=data?.days||[]
 const p30=dny.slice(-31,-1),prumer=p30.length?p30.reduce((a,x)=>a+ +x[1],0)/p30.length:null
 const tile=(a,v,c='')=>'<div class="tile52"><small>'+a+'</small><strong>'+esc(v)+'</strong><small>'+esc(c)+'</small></div>'
 let o='<span class="cap">VODA / SMVAK</span><h2>Spotřeba vody</h2>'
 if(!data)o+='<p>'+(nacita?'Načítám…':'Data o vodě zatím nejsou.')+'</p>'
 else{
  o+='<div class="grid">'+[
   tile('Od vyúčtování',fmt(s?.m3,'m³',3),b?'od odečtu '+dm(b.date):'Vyúčtování není zadané'),
   tile('Od vyúčtování v Kč',ok(+s?.kc)?fmt(+s.kc,'Kč',0):'—',b?fmt(+b.price,'Kč/m³')+' s DPH':''),
   tile('Průměr za den',fmt(prumer,'m³',3),'posledních 30 dní'),
   tile('Stav vodoměru',fmt(+l?.state,'m³',3),l?new Date(l.ts).toLocaleString('cs-CZ',{dateStyle:'short',timeStyle:'short'}):'')
  ].join('')+'</div>'
  if(dny.length)o+='<h3>Denní spotřeba</h3><small>Posledních 31 dní, světlejší = dopočet SmVaK</small>'+graf(dny)
  const m=(data.months||[]).slice(-12).reverse()
  if(m.length)o+='<details><summary>Měsíce</summary>'+m.map(x=>{const [y,mm]=x[0].split('-');return '<div class="line52"><div><b>'+MES[+mm-1]+' '+y+'</b><small>'+x[2]+' dní'+(x[3]?', '+x[3]+' dopočteno':'')+'</small></div><b>'+fmt(+x[1],'m³',1)+'</b><b>'+(b?fmt(x[1]*b.price,'Kč',0):'')+'</b></div>'}).join('')+'</details>'
 }
 if(owner)o+='<details><summary>Nahrát odečty SmVaK</summary><small>V portálu SmVaK otevřete Smart Metering → Naměřené stavy, zvolte období a Export do Excelu (CSV). Soubor sem nahrajte.</small><label>Soubor CSV<input type="file" accept=".csv,text/csv,text/plain" data-voda-soubor></label><p role="status">'+esc(stav)+'</p></details>'
  +'<details><summary>Poslední vyúčtování</summary><form data-voda-uctovani><div class="grid"><label class="wide52">Datum odečtu<input name="date" type="date" required value="'+esc(b?.date||'')+'"></label><label>Stav vodoměru m³<input name="state" type="number" step="0.001" min="0" required value="'+esc(b?.state??'')+'"></label><label>Cena Kč/m³ s DPH<input name="price" type="number" step="0.01" min="0" required value="'+esc(b?.price??'')+'"></label></div><button>Uložit vyúčtování</button></form></details>'
 return '<section class="voda52">'+o+'</section>'
}
async function importuj(days,states,bill){
 const r=await window.H30.rpc('water52_import',{days,states,bill})
 data=null;await nacti();return r
}
document.addEventListener('change',async e=>{
 const f=e.target.closest?.('[data-voda-soubor]');if(!f||!f.files?.[0])return
 try{
  const {states,days}=rozeber(await f.files[0].text())
  if(!states.length&&!days.length){stav='V souboru jsem nenašel žádné odečty.';window.Voda52.prekresli?.();return}
  stav='Nahrávám '+states.length+' stavů a '+days.length+' dní…';window.Voda52.prekresli?.()
  const r=await importuj(days,states,null)
  stav='Uloženo: '+(r?.stavy||0)+' stavů, '+(r?.dny||0)+' dní, dopočteno '+(r?.dopocteno||0)+' dní.'
 }catch{stav='Nahrání se nepovedlo.'}
 window.Voda52.prekresli?.()
},true)
document.addEventListener('submit',async e=>{
 const f=e.target.closest?.('[data-voda-uctovani]');if(!f)return
 e.preventDefault();e.stopPropagation();const v=Object.fromEntries(new FormData(f))
 try{await importuj([],[],{date:v.date,state:+v.state,price:+v.price});stav='Vyúčtování uloženo.'}catch{stav='Uložení se nepovedlo.'}
 window.Voda52.prekresli?.()
},true)
// Týdenní připomínka: stav vodoměru starší než 7 dní. „Později“ odloží připomínku o 1 den.
const ODLOZENO='voda52-odlozeno'
function upozorneni(){
 if(!window.H30?.profile?.owner)return ''
 if(data===null){if(!nacita)nacti();return ''}
 const ts=data?.last?.ts?Date.parse(data.last.ts):0,stari=Date.now()-ts
 let odl=0;try{odl=+localStorage.getItem(ODLOZENO)||0}catch{}
 if(stari<7*864e5||Date.now()<odl)return ''
 const dni=ts?Math.floor(stari/864e5):null
 return '<div class="warn52" data-voda-upozorneni><b>Odečty vody</b><small>'+(dni===null?'V aplikaci zatím nejsou stavy vodoměru.':'Poslední stav vodoměru je '+dni+' dní starý.')+' Přihlaste se do portálu SmVaK, v Naměřených stavech dejte Export do CSV a soubor nahrajte sem.</small>'
  +'<div class="grid"><a class="ghost" style="display:block;text-align:center;padding:10px;border-radius:11px;border:1px solid;text-decoration:none" href="https://zis.smvak.cz/" target="_blank" rel="noopener noreferrer">Otevřít portál SmVaK</a>'
  +'<label class="ghost" style="display:block;text-align:center;padding:10px;border-radius:11px;border:1px solid;cursor:pointer">Nahrát CSV<input type="file" accept=".csv,text/csv,text/plain" data-voda-soubor hidden></label>'
  +'<button type="button" class="ghost" data-voda-pozdeji>Později</button></div>'+(stav?'<p role="status">'+esc(stav)+'</p>':'')+'</div>'
}
document.addEventListener('click',e=>{
 if(!e.target.closest?.('[data-voda-pozdeji]'))return
 e.preventDefault();e.stopPropagation()
 try{localStorage.setItem(ODLOZENO,String(Date.now()+864e5))}catch{}
 window.Voda52.prekresli?.()
},true)
// Jednorázová připomínka: samoodečet plynoměru ke změně dodavatele plynu od 1. 1. 2027 (zobrazí se 31. 12. 2026 – 5. 1. 2027).
const PLYN='plyn52-odecet-2027'
function plyn(){
 if(!window.H30?.profile?.owner)return ''
 const t=Date.now();if(t<Date.parse('2026-12-31T00:00:00+01:00')||t>=Date.parse('2027-01-06T00:00:00+01:00'))return ''
 try{if(localStorage.getItem(PLYN))return ''}catch{}
 return '<div class="warn52" data-plyn-upozorneni><b>Samoodečet plynu ke změně dodavatele</b><small>Vyfoťte plynoměr tak, aby byl vidět stav i čas, a do 5. 1. pošlete stav e-mailem dosavadnímu dodavateli. Předmět: „Odečet ke změně dodavatele od 1. 1. 2027“. Stav si zapište i do odečtů v aplikaci.</small><button type="button" class="ghost" data-plyn-hotovo>Hotovo, odesláno</button></div>'
}
document.addEventListener('click',e=>{
 if(!e.target.closest?.('[data-plyn-hotovo]'))return
 e.preventDefault();e.stopPropagation()
 try{localStorage.setItem(PLYN,String(Date.now()))}catch{}
 window.Voda52.prekresli?.()
},true)
window.Voda52={html,upozorneni:()=>plyn()+upozorneni(),nacti,rozeber,mesic,prekresli:null,hero:null}
})();
