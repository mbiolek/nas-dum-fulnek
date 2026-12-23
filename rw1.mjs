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
const CACHE_VERZE='1.0.52-r14',RELACE=Math.random().toString(36).slice(2,10)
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
export async function request(code,value,hotovo){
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
   const n=code===642||code===643?prompt('Parametr '+code+' · '+(code===642?'Začátek':'Konec')+' dovolené · nyní '+datum(value)+'\nZadejte datum jako 24.12. (bez roku), nebo 0 pro vypnutí:',value?datum(value).replace('. ','.'):'')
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
