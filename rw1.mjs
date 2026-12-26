// Ruční povel RW1 (etapa 2). Podpis v tomto zařízení, odeslání a výsledek ve dvou voláních serveru.
// Klíč vlastníka je v zařízení jen zašifrovaný (rw1-klic.mjs). Co je povolené, určuje politika serveru, výchozí stav je uzamčeno.
import * as K from './rw1-klic.mjs'
const RW1='https://jhtqnvamwscjhmorqhvy.supabase.co/functions/v1/rw1'
const VLASTNIK='MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEjKPunf6f2mFJLbeVALiIMR7FkvuAcwCGEGhjoWnoLAeZ3aCazOcIJLhezhAAuechN1z4xtFTOozvTWkKc3YBFA=='
const DB='nas-dum-rw1',STORE='zarizeni'
let politika=null
const owner=()=>window.H30?.profile?.owner===true
const fmt=n=>Number(n).toLocaleString('cs-CZ',{maximumFractionDigits:2})
const dt=t=>new Date(t).toLocaleString('cs-CZ',{dateStyle:'short',timeStyle:'short'})
function idb(mode,fn){return new Promise((ok,no)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onerror=()=>no(r.error)
 r.onsuccess=()=>{const db=r.result,tx=db.transaction(STORE,mode),q=fn(tx.objectStore(STORE));tx.oncomplete=()=>{db.close();ok(q?.result)};tx.onerror=tx.onabort=()=>{db.close();no(tx.error)}}})}
const nacti=()=>idb('readonly',s=>s.get('toto'))
const uloz=z=>idb('readwrite',s=>s.put(z,'toto'))
const smaz=()=>idb('readwrite',s=>s.delete('toto'))
async function rpc(name,args){const {data,error}=await window.H30.c.rpc(name,args);if(error)throw error;return data}
// Diagnostický log do ro1.app_log (jen vlastník, bez klíčů a podpisů). Chyba logu nikdy nezastaví povel.
const REZIM700=['Ochranný','Automatický','Útlum','Komfort'],DOVOLENA=['Mráz','Redukovaný','Jmenovitý'],VYPZAP=['Vyp','Zap']
// Datum dovolené: hodnota MMDD (1224 = 24. 12.), 0 = vypnuto.
const datum=v=>v?v%100+'. '+Math.floor(v/100)+'.':'vypnuto'
function zDatumu(t){t=t.trim();if(t===''||t==='0'||/^vyp/i.test(t))return 0;const m=/^(\d{1,2})\.\s*(\d{1,2})\.?$/.exec(t);return m?Number(m[2])*100+Number(m[1]):NaN}
const platneDatum=v=>v===0||Number.isInteger(v)&&v%100>=1&&v%100<=[31,29,31,30,31,30,31,31,30,31,30,31][Math.floor(v/100)-1]
const popisHodnoty=(code,v,f)=>code===700?REZIM700[v]||fmt(v):code===642||code===643?datum(v):code===648?DOVOLENA[v]||fmt(v):code===10000?VYPZAP[v]||fmt(v):fmt(v/f)
const CACHE_VERZE='1.0.52-r22',RELACE=Math.random().toString(36).slice(2,10)
export function zaloguj(krok,zprava=null,data=null){try{window.H30?.c?.rpc('rw1_log',{relace:RELACE,krok,zprava:zprava&&String(zprava).slice(0,300),data}).then(()=>{},()=>{})}catch{}}
async function volej(body,ms=150000){
 const user=window.H30,{data,error}=await user.c.auth.getSession()
 if(error||!data?.session||user!==window.H30||!owner())throw Error('Přihlášení vypršelo.')
 const r=await fetch(RW1,{method:'POST',cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(ms)})
 const j=await r.json().catch(()=>({}))
 return {...(j&&typeof j==='object'?j:{}),http:r.status}
}
// Politiku načte jen zařízení přidané pro povely. Ostatní zůstávají u zamčených tlačítek bez volání serveru.
export async function pripravit(){
 if(!owner()||!await nacti().catch(()=>null))return false
 const r=await volej({op:'politika'},20000).catch(()=>null)
 politika=r?.status==='ok'?{...r,nacteno:Date.now()}:null
 const codes=politika&&!politika.politika.zamceno?Object.keys(politika.politika.parametry).map(Number):[]
 const zmena=JSON.stringify(codes)!==JSON.stringify(window.FULNEK_RW1||[])
 window.FULNEK_RW1=codes
 return zmena
}
const NEJISTE='Výsledek nepotvrzen. Před dalším pokynem zkontrolujte regulátor.'
const ZPRAVY={verified:'Regulátor potvrdil novou hodnotu nezávislým odečtem.',restored:'Nový odečet potvrdil návrat na původní hodnotu.',
 mismatch:'Odečet ukazuje jinou hodnotu, než byla požadována. Zkontrolujte regulátor.','manual-check':'Návrat není potvrzen. Další povely jsou zablokované. Zkontrolujte parametr na panelu kotle.',
 stale:'Hodnota v regulátoru se mezitím změnila. Nic se nezapsalo. Načtěte aktuální hodnoty.',locked:'Zápis je uzamčený politikou serveru.',
 'device-blocked':'Toto zařízení je zablokované. Povel nebyl odeslán.','bad-signature':'Podpis nesouhlasí. Povel nebyl odeslán.',
 blocked:'Povel byl odmítnut. Nic se nezapsalo.',expired:'Povel vypršel. Zkuste to znovu.',denied:'Přístup odepřen.',unverified:NEJISTE}
// Jeden povel najednou: druhý souběžný požadavek by spotřeboval jednorázový kód Olimexu a první povel by zařízení zahodilo.
let probiha=null
function stav(text){
 if(!text){probiha?.remove();probiha=null;return}
 if(!probiha){probiha=document.createElement('div');probiha.setAttribute('role','status');probiha.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;padding:14px 18px;border-radius:12px;background:#12343b;color:#fff;font-weight:600;box-shadow:0 4px 18px #0006';document.body.append(probiha)}
 probiha.textContent=text
}
export async function request(code,value,hotovo,predvolba=null){
 if(!owner()||!window.FULNEK_RW1?.includes(code)||!Number.isFinite(value))return
 if(probiha){zaloguj('druhy-stisk',null,{code});return alert('Povel se právě odesílá. Počkejte na výsledek.')}
 zaloguj('start',null,{code,value,verze:CACHE_VERZE})
 stav('Připravuji povel…')
 try{
  const z=await nacti()
  if(!z)return alert('Toto zařízení není přidané pro povely. Přidejte ho v Nastavení › Uživatelé, oprávnění a zařízení.')
  await pripravit()
  const p=politika?.politika?.parametry?.[code]
  zaloguj('politika',null,{zamceno:politika?.politika?.zamceno,kody:Object.keys(politika?.politika?.parametry||{}),posledni:politika?.posledni,cas:politika?.cas,volnoOd:politika?.volnoOd,hodiny:Date.now()})
  if(!p)return alert(ZPRAVY.locked)
  const f=p.faktor,fromRaw=Math.round(value*f)
  let smer=0,cil
  if(!p.zkouska){
   const mx=p.maxKrok??p.krok
   // 700 je volba režimu (1 Automatický, 2 Útlum, 3 Komfort). 0 Ochranný firmware č. 8 nepřijme.
   const n=predvolba!=null?String(predvolba):code===642||code===643?prompt('Parametr '+code+' · '+(code===642?'Začátek':'Konec')+' dovolené · nyní '+datum(value)+'\nZadejte datum jako 24.12. (bez roku), nebo 0 pro vypnutí:',value?datum(value).replace('. ','.'):'')
    :code===648?prompt('Parametr 648 · Provoz o dovolené · nyní '+(DOVOLENA[value]||value)+'\nZadejte číslo: 0 Mráz (dům vypnutý, jen ochrana), 1 Redukovaný (útlum 712), 2 Jmenovitý (komfort 710, natopit):',value===0?'2':'0')
    :code===10000?prompt('Parametr 10000 · Topení podle místností · nyní '+(VYPZAP[value]||value)+'\nZadejte 1 pro zapnutí (kotel dostává nejnižší teplotu v domě), 0 pro vypnutí:',value?'0':'1')
    :code===700?prompt('Parametr 700 · Provozní režim · nyní '+(REZIM700[value]||value)+'\nZadejte číslo:\n1 = Automatický (na panelu auto, podle programu)\n2 = Útlum (na panelu měsíc, trvale teplota 712)\n3 = Komfort (na panelu sluníčko, trvale teplota 710)',value===3?'1':'3')
    :prompt('Parametr '+code+' · nyní '+fmt(value)+'\nNová hodnota ('+fmt(p.min/f)+'–'+fmt(p.max/f)+', po '+fmt(p.krok/f)+', nejvýš o '+fmt(mx/f)+' najednou):',fmt((fromRaw+p.krok)/f))
   if(n===null){zaloguj('zruseno-zadani');return}
   cil=code===642||code===643?zDatumu(n):Math.round(Number(n.replace(',','.'))*f)
   const d=Math.abs(cil-fromRaw)
   if((code===642||code===643)&&!platneDatum(cil)){zaloguj('mimo-meze',null,{zadano:n});return alert('Zadejte platné datum jako 24.12., nebo 0 pro vypnutí dovolené.')}
   if(!Number.isFinite(cil)||!d||d%p.krok||d>mx||cil<p.min||cil>p.max){zaloguj('mimo-meze',null,{zadano:n});return alert('Zadejte hodnotu '+fmt(p.min/f)+'–'+fmt(p.max/f)+' po '+fmt(p.krok/f)+', nejvýš o '+fmt(mx/f)+' od současné.')}
  }
  // Pauzu porovnává s časem serveru, ne s hodinami zařízení (ty se mohou o sekundy lišit).
  const zbyva=politika.volnoOd-(politika.cas*1000+Date.now()-politika.nacteno)
  if(zbyva>1000){zaloguj('pauza',null,{zbyva});return alert('Další povel je možný od '+new Date(Date.now()+zbyva).toLocaleTimeString('cs-CZ')+'.')}
  const plan=K.navrh(politika.politika,code,fromRaw,smer,{posledni:politika.posledni,cas:politika.cas+Math.floor((Date.now()-politika.nacteno)/1000),zkouska:p.zkouska,to:cil})
  if(!plan){zaloguj('plan-nepovolen',null,{fromRaw,cil});return alert('Tento krok politika nepovoluje.')}
  stav(null)
  const popis=v=>popisHodnoty(code,v,f)
  if(!confirm('Parametr '+code+' · '+popis(plan.from)+' → '+popis(plan.to)+'\n'+(plan.trial?'Dočasná zkouška. Návrat ověří nový odečet.':'Trvalá změna.')+'\nPodepsat v tomto zařízení a odeslat?')){zaloguj('zruseno-potvrzeni');return}
  stav('Odesílám povel do kotle… Nezavírejte aplikaci, může to trvat až 3 minuty.')
  // Platnost povelu (120 s) počítá až od potvrzení, ne od otevření dialogu.
  plan.until=politika.cas+Math.floor((Date.now()-politika.nacteno)/1000)+115
  const vlastnik=await K.otevrit(z,await rpc('rw1_device_unlock',{dev:z.id}))
  const grant=await K.podepsat(vlastnik,K.povel(plan))
  // Společná lhůta pro odeslání i výsledek. Po ní se nic znovu neodesílá; povel uzavře server nebo dohled v DB.
  zaloguj('odesilam',null,{seq:plan.seq,until:plan.until,from:plan.from,to:plan.to,trial:plan.trial})
  const r=await K.prubeh(volej,{op:'odeslat',grant:K.bHex(grant),device:z.id,sig:await K.podpisZarizeni(z.klic,grant,z.id)})
  zaloguj('vysledek',r.status,{id:r.id,reason:r.reason,puvodni:r.puvodni,http:r.http,value:r.value,vyprselo:r.vyprselo})
  const duvod=[r.puvodni,r.reason].filter(Boolean).join(', ')
  alert((ZPRAVY[r.status]||NEJISTE)+(duvod?'\n(Důvod: '+duvod+')':''))
 }catch(e){zaloguj('chyba',e?.message||String(e));alert(/zablokované|Přihlášení/.test(e?.message||'')?e.message:NEJISTE)}
 finally{stav(null);hotovo?.()}
}

// Etapa 5: povel bez dialogu (pro plán návratu). Počká na pauzu serveru, při změně hodnoty jednou zopakuje s aktuální.
const spi=ms=>new Promise(r=>setTimeout(r,ms))
const casServeru=()=>politika.cas+Math.floor((Date.now()-politika.nacteno)/1000)
async function povelTiche(z,code,fromRaw,cil){
 for(let pokus=0;pokus<2;pokus++){
  if(fromRaw===cil)return 'verified'
  await pripravit()
  const zbyva=politika.volnoOd-(politika.cas*1000+Date.now()-politika.nacteno)
  if(zbyva>0){stav('Čekám na pauzu mezi povely…');await spi(zbyva+1500);await pripravit()}
  const plan=K.navrh(politika.politika,code,fromRaw,0,{posledni:politika.posledni,cas:casServeru(),to:cil})
  if(!plan)return 'locked'
  stav('Odesílám povel '+code+' ('+popisHodnoty(code,fromRaw,1)+' → '+popisHodnoty(code,cil,1)+')… Nezavírejte aplikaci.')
  const vlastnik=await K.otevrit(z,await rpc('rw1_device_unlock',{dev:z.id}))
  const grant=await K.podepsat(vlastnik,K.povel(plan))
  const r=await K.prubeh(volej,{op:'odeslat',grant:K.bHex(grant),device:z.id,sig:await K.podpisZarizeni(z.klic,grant,z.id)})
  zaloguj('plan-povel',r.status,{code,from:fromRaw,to:cil,id:r.id,value:r.value})
  if(r.status==='stale'&&Number.isFinite(r.value)){fromRaw=Math.round(r.value);continue}
  return r.status
 }
 return 'stale'
}
const mmdd=t=>{const d=new Date(t);return (d.getMonth()+1)*100+d.getDate()}
// Naplánovat návrat: dovolená od dneška do dne příjezdu v režimu Mráz (642, 643, 648) a předem podepsaný povel
// 648 → Jmenovitý na čas začátku natápění. Ten uloží server a odešle ho plánovač (etapa 5).
export async function naplanovatNavrat({prijezd,start,hodnoty,hotovo}){
 if(!owner())return
 if(probiha)return alert('Povel se právě odesílá. Počkejte na výsledek.')
 zaloguj('plan-start',null,{prijezd,start,verze:CACHE_VERZE})
 stav('Připravuji plán…')
 try{
  const z=await nacti()
  if(!z)return alert('Toto zařízení není přidané pro povely. Přidejte ho v Nastavení › Uživatelé, oprávnění a zařízení.')
  await pripravit()
  const par=politika?.politika?.parametry||{}
  if(!par[642]||!par[643]||!par[648])return alert('Plán návratu potřebuje firmware č. 9 a politiku s dovolenou (642, 643, 648).')
  if(![642,643,648].every(c=>Number.isFinite(hodnoty[c])))return alert('Chybí aktuální hodnoty dovolené z kotle. Zkuste to za několik minut.')
  const kon=mmdd(prijezd),zac=mmdd(Date.now()),fmtCas=t=>new Date(t).toLocaleString('cs-CZ',{weekday:'short',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})
  stav(null)
  if(!confirm('Plán návratu · podepsat v tomto zařízení\n\n1. Dovolená od dneška ('+datum(zac)+') do dne příjezdu ('+datum(kon)+'), dům v režimu Mráz (jen ochrana).\n2. '+fmtCas(start)+' kotel začne natápět (provoz o dovolené → Jmenovitý).\n3. Příjezd '+fmtCas(prijezd)+'. Po půlnoci dovolená skončí a dál jede program kotle.\n\nOdeslat tři povely teď a uložit povel k natopení?'))return zaloguj('plan-zruseno')
  for(const [code,cil] of [[648,0],[643,kon],[642,zac]]){
   const st=await povelTiche(z,code,Math.round(hodnoty[code]),cil)
   if(st!=='verified')return alert('Povel '+code+': '+(ZPRAVY[st]||NEJISTE)+'\nPlán nebyl dokončen.')
  }
  await pripravit()
  // Plánovač běží každou minutu; until = začátek minuty + 115 s, takže povel odejde v minutě začátku natápění.
  const posun=casServeru()-Math.floor(Date.now()/1000),until=Math.floor((Math.floor(start/1000)+posun)/60)*60+115
  const plan={seq:politika.posledni+10,until,code:648,from:0,to:2,lo:0,hi:2,step:2,trial:0}
  const vlastnik=await K.otevrit(z,await rpc('rw1_device_unlock',{dev:z.id}))
  const grant=await K.podepsat(vlastnik,K.povel(plan))
  const r=await volej({op:'naplanovat',grant:K.bHex(grant),device:z.id,sig:await K.podpisZarizeni(z.klic,grant,z.id)},30000)
  zaloguj('plan-ulozen',r.status,{id:r.id,reason:r.reason,until})
  alert(r.status==='planned'?'Dovolená nastavena. Natápění začne '+fmtCas(start)+' (povel uložen na serveru).':'Dovolená nastavena, ale povel k natopení server neuložil ('+(r.reason||r.status)+'). Natopte ručně: 648 → 2.')
 }catch(e){zaloguj('plan-chyba',e?.message||String(e));alert(NEJISTE)}
 finally{stav(null);hotovo?.()}
}
// Odjíždíme: dovolená od dneška do zadaného dne (642, 643) a provoz během ní (648). Ukončení: 642 a 643 na 0.
async function retez(povely,hotovo,zprava){
 if(!owner())return
 if(probiha)return alert('Povel se právě odesílá. Počkejte na výsledek.')
 try{
  const z=await nacti()
  if(!z)return alert('Toto zařízení není přidané pro povely. Přidejte ho v Nastavení › Uživatelé, oprávnění a zařízení.')
  for(const [code,od,cil] of povely){
   if(!Number.isFinite(od))return alert('Chybí aktuální hodnota '+code+' z kotle. Zkuste to za několik minut.')
   const st=await povelTiche(z,code,Math.round(od),cil)
   if(st!=='verified')return alert('Povel '+code+': '+(ZPRAVY[st]||NEJISTE)+'\nNastavení nebylo dokončeno.')
  }
  alert(zprava)
 }catch(e){zaloguj('retez-chyba',e?.message||String(e));alert(NEJISTE)}
 finally{stav(null);hotovo?.()}
}
export async function odjezd({hodnoty,hotovo}){
 if(!owner())return
 await pripravit()
 const par=politika?.politika?.parametry||{}
 if(!par[642]||!par[643]||!par[648])return alert('Dovolená potřebuje firmware č. 9 a politiku s parametry 642, 643 a 648.')
 const n=prompt('Odjíždíme · dovolená začne dnes\nZadejte poslední den dovolené (den příjezdu) jako 2.1.:','')
 if(n===null)return
 const kon=zDatumu(n)
 if(!kon||!platneDatum(kon))return alert('Zadejte platné datum jako 2.1.')
 const pr=prompt('Provoz během dovolené:\n0 = Mráz (dům vypnutý, jen ochrana proti mrazu)\n1 = Útlum (teplota 712)','0')
 if(pr===null)return
 const p=Number(pr)
 if(p!==0&&p!==1)return alert('Zadejte 0 nebo 1.')
 const zac=mmdd(Date.now())
 if(!confirm('Dovolená od dneška ('+datum(zac)+') do '+datum(kon)+', provoz '+(p?'Útlum':'Mráz')+'.\nOdeslat tři povely (648, 643, 642)? Trvá to několik minut.'))return
 zaloguj('odjezd',null,{kon,p})
 await retez([[648,hodnoty[648],p],[643,hodnoty[643],kon],[642,hodnoty[642],zac]],hotovo,'Dovolená nastavena do '+datum(kon)+'. Natopení před příjezdem nastavíte tlačítkem Naplánovat návrat.')
}
export async function ukoncitDovolenou({hodnoty,hotovo}){
 if(!owner()||!confirm('Ukončit dovolenou hned (642 a 643 → vypnuto)? Kotel se vrátí ke svému programu.'))return
 zaloguj('dovolena-konec')
 await retez([[642,hodnoty[642],0],[643,hodnoty[643],0]],hotovo,'Dovolená ukončena. Kotel jede podle svého programu.')
}
// Vypnout: dovolená v režimu Mráz od dneška, konec za 30 dní (lze změnit). Zapnout = Ukončit dovolenou.
export async function vypnout({hodnoty,hotovo}){
 if(!owner())return
 await pripravit()
 const par=politika?.politika?.parametry||{}
 if(!par[642]||!par[643]||!par[648])return alert('Vypnutí potřebuje firmware č. 9 a politiku s parametry 642, 643 a 648.')
 const d=new Date(Date.now()+30*86400000),n=prompt('Vypnout topení (režim Mráz, dům chrání jen ochrana proti mrazu).\nTeplá voda jede dál. Zapnete tlačítkem Zapnout.\nNejpozději do (den.měsíc.):',d.getDate()+'.'+(d.getMonth()+1)+'.')
 if(n===null)return
 const kon=zDatumu(n)
 if(!kon||!platneDatum(kon))return alert('Zadejte platné datum jako 2.1.')
 zaloguj('vypnout',null,{kon})
 await retez([[648,hodnoty[648],0],[643,hodnoty[643],kon],[642,hodnoty[642],mmdd(Date.now())]],hotovo,'Topení vypnuto (Mráz) nejpozději do '+datum(kon)+'. Zapnete tlačítkem Zapnout.')
}
// Natopit: Komfort hned (700 → 3) a předem podepsaný návrat na Program (700 → 1) za zvolený počet hodin, odešle ho plánovač.
export async function natopit({hodnoty,hotovo}){
 if(!owner())return
 if(probiha)return alert('Povel se právě odesílá. Počkejte na výsledek.')
 const n=prompt('Natopit · Komfort hned, potom zpět na Program.\nNa kolik hodin (1–8)?','2')
 if(n===null)return
 const h=Number(String(n).replace(',','.'))
 if(!(h>=1&&h<=8))return alert('Zadejte 1 až 8 hodin.')
 if(!confirm('Komfort hned a za '+h+' h zpět na Program?\nPovel na návrat se podepíše teď a uloží na serveru.'))return
 zaloguj('natopit',null,{h})
 await komfortDo(hodnoty,hotovo,()=>Math.floor((casServeru()+h*3600)/60)*60+115,'natopit')
}
// Víkend na období (migrace 18): každý všední den od–do Komfort 7:30–12:00 a pak zpět na Program.
// Program kotle se od víkendu liší jen ranním útlumem 7:30–12:00 (8741, ověřeno 18.–24. 12.).
// Telefon podepíše předem celou řadu: pokusy o Komfort po 30 min (zapne se i po návratu z výletu) a návrat ve 12:00.
// Server nic nepodepisuje, jen přeskočí: při dovolené nebo Vypnout, když není Program, a návrat, když Komfort nezapnul Víkend.
export const VIKEND={komfort:[[7,30],[8,0],[8,30],[9,0],[9,30],[10,0],[10,30],[11,0],[11,30]],navrat:[12,0],dnu:21,predem:6*60000,mezera:100}
const isoDen=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')
const zIso=t=>{const [y,m,d]=t.split('-').map(Number);return new Date(y,m-1,d)}
const denMesic=d=>d.getDate()+'. '+(d.getMonth()+1)+'.'
let posledniRady=null
export const aktivniRada=()=>posledniRady?.find(r=>r.status==='active')||null
// Časy řady (ms) pro všední dny v období; bez minulých pokusů a bez návratu v den, kdy už žádný pokus nezbyl.
export function casyVikendu(od,az,ted=Date.now()){
 const out=[]
 for(let d=zIso(od);d<=zIso(az);d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1)){
  if(d.getDay()===0||d.getDay()===6)continue
  const at=([h,m])=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),h,m).getTime()
  const k=VIKEND.komfort.map(at).filter(t=>t-ted>=VIKEND.predem)
  if(!k.length)continue
  for(const t of k)out.push({t,from:1,to:3})
  out.push({t:at(VIKEND.navrat),from:3,to:1})
 }
 return out
}
function vyberObdobi(){
 return new Promise(ok=>{
  const dnes=new Date(),max=new Date(dnes.getFullYear(),dnes.getMonth(),dnes.getDate()+VIKEND.dnu-1)
  const dlg=document.createElement('dialog');dlg.className='vikend52'
  dlg.innerHTML='<form method="dialog"><h3>Víkend na období</h3><p>Ve všední dny Komfort 7:30–12:00, pak dál program kotle jako o víkendu. Když mezitím vypnete topení nebo nastavíte dovolenou, Víkend ty dny vynechá a potom pokračuje.</p>'
   +'<label>Od <input type="date" name="od" required></label><label>Do (včetně) <input type="date" name="az" required></label>'
   +'<div class="ovl52"><button value="ne" formnovalidate>Zpět</button><button value="ano">Nastavit</button></div></form>'
  const [od,az]=dlg.querySelectorAll('input')
  od.value=od.min=isoDen(dnes);az.min=isoDen(dnes);od.max=az.max=isoDen(max)
  az.value=isoDen(new Date(dnes.getFullYear(),dnes.getMonth(),dnes.getDate()+(dnes.getDay()===5?3:dnes.getDay()===6?2:dnes.getDay()===0?1:0)))
  od.onchange=()=>{az.min=od.value;if(az.value<od.value)az.value=od.value}
  dlg.onclose=()=>{const v=dlg.returnValue==='ano'&&od.value&&az.value&&az.value>=od.value?{od:od.value,az:az.value}:null;dlg.remove();ok(v)}
  document.body.append(dlg);dlg.showModal()
 })
}
export async function vikend({hotovo}){
 if(!owner())return
 if(probiha)return alert('Povel se právě odesílá. Počkejte na výsledek.')
 const a=aktivniRada()
 if(a){
  if(!confirm('Víkend běží do '+denMesic(zIso(a.az))+(a.dalsi?' (další Komfort '+dt((a.dalsi-115)*1000)+')':'')+'.\nZrušit celé období? Kotel pojede podle svého programu.'))return
  const r=await volej({op:'zrusit-radu',id:a.id},20000).catch(()=>null)
  zaloguj('vikend-zrusit',r?.status)
  alert(r?.status==='cancelled'?'Víkend zrušen. Kotel jede podle svého programu.':'Zrušení se nepodařilo. Zkuste to znovu.')
  return hotovo?.()
 }
 const v=await vyberObdobi()
 if(!v)return
 stav('Připravuji Víkend…')
 try{
  const z=await nacti()
  if(!z)return alert('Toto zařízení není přidané pro povely. Přidejte ho v Nastavení › Uživatelé, oprávnění a zařízení.')
  await pripravit()
  if(!politika?.politika?.parametry?.[700])return alert('Režim 700 není v politice serveru povolený.')
  const casy=casyVikendu(v.od,v.az)
  if(!casy.length)return alert('V tomto období už není žádné všední dopoledne. Víkendy topí program kotle sám.')
  const dny=casy.filter(x=>x.to===1).length
  stav(null)
  if(!confirm('Víkend od '+denMesic(zIso(v.od))+' do '+denMesic(zIso(v.az))+' · '+dny+(dny===1?' všední den':dny<5?' všední dny':' všedních dnů')+'.\nKaždý z nich Komfort od 7:30 (nebo po návratu dopoledne) a ve 12:00 zpět na Program.\n\nPodepsat teď '+casy.length+' povelů a uložit je na serveru?'))return zaloguj('vikend-zruseno')
  stav('Podepisuji '+casy.length+' povelů…')
  const posun=casServeru()-Math.floor(Date.now()/1000)
  const vlastnik=await K.otevrit(z,await rpc('rw1_device_unlock',{dev:z.id}))
  const plany=[]
  for(const [i,x] of casy.entries()){
   const until=Math.floor((Math.floor(x.t/1000)+posun)/60)*60+115
   const grant=await K.podepsat(vlastnik,K.povel({seq:politika.posledni+10+i*VIKEND.mezera,until,code:700,from:x.from,to:x.to,lo:1,hi:3,step:2,trial:0}))
   plany.push({grant:K.bHex(grant),sig:await K.podpisZarizeni(z.klic,grant,z.id)})
  }
  stav('Ukládám Víkend na serveru…')
  const r=await volej({op:'naplanovat-radu',device:z.id,od:v.od,az:v.az,plany},60000)
  zaloguj('vikend-rada',r.status,{reason:r.reason,pocet:plany.length,od:v.od,az:v.az})
  const proc={'jina-rada':'už běží jiný Víkend',poradi:'mezitím přišel jiný povel, zkuste to znovu',cas:'období je moc daleko nebo moc blízko',obdobi:'neplatné období'}
  alert(r.status==='planned'?'Víkend nastaven do '+denMesic(zIso(v.az))+'. První Komfort '+dt(casy[0].t)+'.':'Víkend se neuložil ('+(proc[r.reason]||r.reason||r.status)+').')
 }catch(e){zaloguj('vikend-chyba',e?.message||String(e));alert(NEJISTE)}
 finally{stav(null);hotovo?.()}
}
async function komfortDo(hodnoty,hotovo,konec,druh){
 try{
  const z=await nacti()
  if(!z)return alert('Toto zařízení není přidané pro povely. Přidejte ho v Nastavení › Uživatelé, oprávnění a zařízení.')
  if(!Number.isFinite(hodnoty[700]))return alert('Chybí aktuální hodnota režimu z kotle. Zkuste to za několik minut.')
  if(Math.round(hodnoty[700])!==3){
   const st=await povelTiche(z,700,Math.round(hodnoty[700]),3)
   if(st!=='verified')return alert('Povel 700: '+(ZPRAVY[st]||NEJISTE))
  }
  await pripravit()
  const until=konec()
  const plan={seq:politika.posledni+10,until,code:700,from:3,to:1,lo:1,hi:3,step:2,trial:0}
  const vlastnik=await K.otevrit(z,await rpc('rw1_device_unlock',{dev:z.id}))
  const grant=await K.podepsat(vlastnik,K.povel(plan))
  const r=await volej({op:'naplanovat',grant:K.bHex(grant),device:z.id,sig:await K.podpisZarizeni(z.klic,grant,z.id)},30000)
  zaloguj(druh+'-plan',r.status,{id:r.id,reason:r.reason,until})
  alert(r.status==='planned'?'Komfort zapnut. Návrat na Program '+new Date((until-115)*1000).toLocaleTimeString('cs-CZ',{hour:'2-digit',minute:'2-digit'})+'.':'Komfort zapnut, ale návrat na Program se neuložil ('+(r.reason==='jiny-plan'?'už čeká jiný plán':r.reason==='cas'?'čas návratu je moc blízko':r.reason||r.status)+'). Vraťte ho ručně tlačítkem Program.')
 }catch(e){zaloguj(druh+'-chyba',e?.message||String(e));alert(NEJISTE)}
 finally{stav(null);hotovo?.()}
}
export async function povely(){return await rpc('rw1_commands')}
export async function plany(){const r=await volej({op:'plany'},20000).catch(()=>null);if(r?.status==='ok')posledniRady=Array.isArray(r.rady)?r.rady:null;return r?.status==='ok'?r.plany:null}
export async function zrusitPlan(id){const r=await volej({op:'zrusit-plan',id},20000).catch(()=>null);return r?.status==='cancelled'}

// Správa zařízení (Nastavení › Uživatelé, oprávnění a zařízení). node a button jsou pomocníci z gate52.js, vzhled zůstává stejný.
export async function zarizeni(host,{node,button}){
 const z=await nacti().catch(()=>null)
 let seznam
 try{seznam=await rpc('rw1_devices')}catch{node('p',host,'Správa zařízení zatím není na serveru dostupná.');return}
 node('p',host,'Povel do kotle podepisuje klíč vlastníka. V zařízení je uložený jen zašifrovaně, zablokované zařízení ho už neodemkne.')
 const znovu=async()=>{host.replaceChildren();node('h3',host,'Zařízení pro povely RW1');await zarizeni(host,{node,button})}
 for(const d of seznam){
  const row=node('p',host,d.label+' · přidáno '+dt(d.created)+(d.used?' · naposledy '+dt(d.used):'')+(d.blocked?' · zablokováno '+dt(d.blocked):''))
  if(z?.id===d.id)row.append(' · toto zařízení')
  if(!d.blocked)button(row,'Zablokovat',async()=>{
   if(!confirm('Trvale zablokovat zařízení '+d.label+'? Znovu ho lze jen přidat jako nové.'))return
   if(await rpc('rw1_device_block',{dev:d.id})!==true)throw Error()
   if(z?.id===d.id)await smaz()
   await znovu()
  })
 }
 if(z&&seznam.some(d=>d.id===z.id&&!d.blocked))return
 if(z)await smaz()
 const lbl=node('label',host,'Soubor s klíčem vlastníka (PKCS#8) '),file=node('input',lbl);file.type='file';file.accept='.pem,.key,.der,.p8'
 button(host,'Přidat toto zařízení pro povely',async()=>{
  const f=file.files[0];if(!f||f.size>4096)return alert('Vyberte soubor s klíčem vlastníka.')
  const pkcs8=K.nactiPkcs8(new Uint8Array(await f.arrayBuffer()));let nove=null
  try{
   const n=await K.noveZarizeni(),label=(localStorage.getItem('ndf30.label')||navigator.platform||'Zařízení').slice(0,60)
   nove=await rpc('rw1_device_add',{label,spki:n.spki})
   await uloz({id:nove.id,klic:n.klic,mistni:n.mistni,...await K.zapecetit(pkcs8,n.mistni,nove.unlock,nove.id,VLASTNIK),label})
   nove=null
   alert('Zařízení je přidané. Klíč vlastníka je v něm uložený jen zašifrovaně. Původní soubor bezpečně uložte mimo zařízení.')
  }catch(e){if(nove)await rpc('rw1_device_block',{dev:nove.id}).catch(()=>{});alert(/nepatří|PKCS/.test(e?.message||'')?e.message:'Zařízení se nepodařilo přidat.')}
  finally{pkcs8.fill(0);file.value=''}
  await znovu()
 })
}

const STAV={verified:'ověřeno',restored:'návrat ověřen',mismatch:'nesouhlasí','manual-check':'kontrola na panelu',unverified:'nepotvrzeno',blocked:'odmítnuto'}
export async function historie(el){
 const h=await rpc('rw1_commands')
 el.replaceChildren(...(h.length?h.map(x=>{const s=document.createElement('small');s.style.display='block'
  s.textContent=dt(x.sent)+' · '+x.code+' · '+fmt(x.from)+' → '+fmt(x.to)+(x.trial?' · zkouška':'')+' · '+(STAV[x.final]||'probíhá')+' · '+x.device;return s}):[document.createTextNode('Zatím žádné povely.')]))
}
