// Podpis povelu RW1 v zařízení správce (Android i Windows, WebCrypto). Bez stavu a bez DOM, testuje se i v Node.
// Klíč vlastníka je v zařízení jen zašifrovaný. Klíč k šifře vznikne z místního tajemství (nevyjímatelné) a odemykací části ze serveru.
// Zablokované zařízení odemykací část nedostane, takže klíč vlastníka už nerozšifruje.
const S=globalThis.crypto.subtle,enc=new TextEncoder(),EC={name:'ECDSA',namedCurve:'P-256'},HASH={name:'ECDSA',hash:'SHA-256'}
export const hexB=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16))
export const bHex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('')
export const b64=b=>btoa(String.fromCharCode(...b))
export const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
export const FAKTOR={700:1,710:64,712:64,720:50,721:64,730:64,770:64,780:1,790:60,791:60,1610:64}

// Nové zařízení: vlastní podpisový klíč (nevyjímatelný) a místní tajemství (nevyjímatelné, jen pro odvození).
export async function noveZarizeni(){
 const par=await S.generateKey(EC,false,['sign','verify'])
 const spki=new Uint8Array(await S.exportKey('spki',par.publicKey))
 const syrove=crypto.getRandomValues(new Uint8Array(32))
 const mistni=await S.importKey('raw',syrove,'HKDF',false,['deriveKey']);syrove.fill(0)
 return {klic:par.privateKey,spki:b64(spki),mistni}
}
const obal=(mistni,odemceni,id)=>S.deriveKey({name:'HKDF',hash:'SHA-256',salt:hexB(odemceni),info:enc.encode('RW1 vlastnik v1|'+id)},mistni,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])

// Soubor s klíčem vlastníka: PKCS#8 v DER nebo PEM („PRIVATE KEY“).
export function nactiPkcs8(data){
 const t=typeof data==='string'?data:new TextDecoder().decode(data)
 const m=/-----BEGIN PRIVATE KEY-----([A-Za-z0-9+/=\s]+)-----END PRIVATE KEY-----/.exec(t)
 if(m)return unb64(m[1].replace(/\s/g,''))
 if(typeof data!=='string'&&data[0]===0x30)return new Uint8Array(data)
 throw Error('Klíč musí být PKCS#8 (PEM „PRIVATE KEY“ nebo DER).')
}

// Zašifruje klíč vlastníka pro toto zařízení. Odmítne klíč, který nepatří k pevnému veřejnému klíči vlastníka.
// Shodu ověří podpis náhodné výzvy; klíč se importuje jako nevyjímatelný, nic se neexportuje.
export async function zapecetit(pkcs8,mistni,odemceni,id,vlastnikSpki){
 const k=await S.importKey('pkcs8',pkcs8,EC,false,['sign'])
 const pub=await S.importKey('spki',unb64(vlastnikSpki),EC,false,['verify'])
 const vyzva=crypto.getRandomValues(new Uint8Array(32))
 if(!await S.verify(HASH,pub,await S.sign(HASH,k,vyzva),vyzva))throw Error('Klíč nepatří vlastníkovi.')
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const zasifrovano=new Uint8Array(await S.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('RW1|'+id)},await obal(mistni,odemceni,id),pkcs8))
 return {iv,zasifrovano}
}

// Rozšifruje klíč vlastníka do nevyjímatelného CryptoKey. Rozšifrované bajty hned přepíše.
export async function otevrit(zaznam,odemceni){
 if(!/^[0-9a-f]{64}$/.test(odemceni||'')||/^0+$/.test(odemceni))throw Error('Zařízení je zablokované.')
 const pkcs8=new Uint8Array(await S.decrypt({name:'AES-GCM',iv:zaznam.iv,additionalData:enc.encode('RW1|'+zaznam.id)},await obal(zaznam.mistni,odemceni,zaznam.id),zaznam.zasifrovano))
 try{return await S.importKey('pkcs8',pkcs8,EC,false,['sign'])}finally{pkcs8.fill(0)}
}

// Povel RW1S (40 B) ve formátu firmwaru č. 8.
export function povel({seq,until,code,from,to,lo,hi,step,trial}){
 const v=new DataView(new ArrayBuffer(40));[0x52,0x57,0x31,0x53].forEach((x,i)=>v.setUint8(i,x))
 v.setUint32(4,seq);v.setUint32(8,until);[code,from,to,lo,hi,step,trial].forEach((x,i)=>v.setInt32(12+4*i,x))
 return new Uint8Array(v.buffer)
}
// Podpis WebCrypto (r‖s) na DER, jak ho ověřuje firmware.
export function der(rs){
 const cast=b=>{let i=0;while(i<b.length-1&&b[i]===0)i++;b=b.subarray(i);return b[0]&0x80?Uint8Array.of(0,...b):b}
 const r=cast(rs.subarray(0,32)),s=cast(rs.subarray(32,64))
 return Uint8Array.of(0x30,r.length+s.length+4,0x02,r.length,...r,0x02,s.length,...s)
}
export async function podepsat(vlastnik,b40){
 const sig=der(new Uint8Array(await S.sign(HASH,vlastnik,b40)))
 const g=new Uint8Array(113);g.set(b40);g[40]=sig.length;g.set(sig,41)
 return g
}
// Druhý podpis zařízení: server podle něj pozná zablokované zařízení.
export async function podpisZarizeni(klic,grant,id){
 const hlava=enc.encode('RW1D|'+id+'|'),m=new Uint8Array(hlava.length+grant.length);m.set(hlava);m.set(grant,hlava.length)
 return b64(new Uint8Array(await S.sign(HASH,klic,m)))
}
// Návrh povelu o jeden krok podle veřejné politiky ze serveru. Vrací null, když politika parametr nepovoluje.
export function navrh(politika,code,fromRaw,smer,{posledni,cas,zkouska=false,to:cil}={}){
 const p=politika?.parametry?.[code]
 if(!p||politika.zamceno)return null
 if(zkouska){
  if(!p.zkouska||code!==710||fromRaw!==1408)return null
  return {seq:posledni+1,until:cas+115,code,from:1408,to:1376,lo:1376,hi:1408,step:32,trial:1}
 }
 // Cílová hodnota: změna o násobek kroku, nejvýš maxKrok (povel nese lo/hi = od/do, step = změna).
 if(cil!==undefined){
  const d=Math.abs(cil-fromRaw),mx=p.maxKrok??p.krok,mrizka=v=>v>=p.min&&v<=p.max&&(v-p.min)%p.krok===0
  if(!p.trvale||!d||d%p.krok||d>mx||!mrizka(fromRaw)||!mrizka(cil))return null
  return {seq:posledni+1,until:cas+115,code,from:fromRaw,to:cil,lo:Math.min(fromRaw,cil),hi:Math.max(fromRaw,cil),step:d,trial:0}
 }
 const to=fromRaw+smer*p.krok
 if(!p.trvale||![1,-1].includes(smer)||fromRaw<p.min||fromRaw>p.max||(fromRaw-p.min)%p.krok||to<p.min||to>p.max)return null
 return {seq:posledni+1,until:cas+115,code,from:fromRaw,to,lo:p.min,hi:p.max,step:p.krok,trial:0}
}

// Odeslání a výsledek se společnou absolutní lhůtou (výchozí 170 s od odeslání; server uzavře povel po 150 s, DB dohled po 160 s).
// volat(telo,ms) vrací {http,...json}. Povel se odešle jen jednou; po lhůtě nebo při nečekané odpovědi je výsledek nepotvrzený.
// Každá odpověď na výsledek musí nést id odeslaného povelu.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const KONECNE=['verified','restored','mismatch','manual-check','unverified','blocked']
const ODMITNUTO={400:['invalid'],403:['device-blocked','denied'],409:['locked','bad-signature','stale','expired','blocked','denied','unverified']}
export async function prubeh(volat,telo,{lhuta=170000,ted=()=>Date.now(),spat=ms=>new Promise(ok=>setTimeout(ok,ms))}={}){
 const konec=ted()+lhuta,zbyva=()=>konec-ted(),volani=ms=>Math.max(1,Math.min(150000,ms))
 let s
 try{s=await volat(telo,volani(zbyva()))}catch{return {status:'unverified'}}
 if(!(s?.http===202&&s.status==='sent'&&UUID.test(s.id||'')))return ODMITNUTO[s?.http]?.includes(s.status)?{status:s.status,id:s.id,value:s.value,reason:s.reason}:{status:'unverified',puvodni:s?.status,http:s?.http,reason:s?.reason}
 const id=s.id
 let r=s
 while(zbyva()>0){
  const pauza=Math.min(Number.isFinite(r.znovu)&&r.znovu>=0?r.znovu:5000,zbyva())
  if(pauza>0)await spat(pauza)
  if(zbyva()<=0)break
  try{r=await volat({op:'vysledek',id},volani(zbyva()))}catch{r={znovu:5000};continue}
  if(r?.id!==id)return {status:'unverified',id}
  if(r.http===200&&KONECNE.includes(r.status))return {status:r.status,id,value:r.value}
  if(!(r.http===202&&r.status==='pending'))return {status:'unverified',id}
 }
 return {status:'unverified',id,vyprselo:true}
}
