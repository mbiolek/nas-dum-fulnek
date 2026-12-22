// Podpis povelu RW1 v zařízení správce (Android i Windows, WebCrypto). Bez stavu a bez DOM, testuje se i v Node.
// Klíč vlastníka je v zařízení jen zašifrovaný. Klíč k šifře vznikne z místního tajemství (nevyjímatelné) a odemykací části ze serveru.
// Zablokované zařízení odemykací část nedostane, takže klíč vlastníka už nerozšifruje.
const S=globalThis.crypto.subtle,enc=new TextEncoder(),EC={name:'ECDSA',namedCurve:'P-256'},HASH={name:'ECDSA',hash:'SHA-256'}
export const hexB=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16))
export const bHex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('')
export const b64=b=>btoa(String.fromCharCode(...b))
export const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const b64url=b=>b64(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
const SPKI_HLAVA='3059301306072a8648ce3d020106082a8648ce3d03010703420004'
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
export async function zapecetit(pkcs8,mistni,odemceni,id,vlastnikSpki){
 const k=await S.importKey('pkcs8',pkcs8,EC,true,['sign'])
 const jwk=await S.exportKey('jwk',k),pub=unb64(vlastnikSpki)
 if(bHex(pub.subarray(0,27))!==SPKI_HLAVA||b64url(pub.subarray(27,59))!==jwk.x||b64url(pub.subarray(59,91))!==jwk.y)throw Error('Klíč nepatří vlastníkovi.')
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
export function navrh(politika,code,fromRaw,smer,{posledni,cas,zkouska=false}){
 const p=politika?.parametry?.[code]
 if(!p||politika.zamceno)return null
 if(zkouska){
  if(!p.zkouska||code!==710||fromRaw!==1408)return null
  return {seq:posledni+1,until:cas+115,code,from:1408,to:1376,lo:1376,hi:1408,step:32,trial:1}
 }
 const to=fromRaw+smer*p.krok
 if(!p.trvale||![1,-1].includes(smer)||fromRaw<p.min||fromRaw>p.max||(fromRaw-p.min)%p.krok||to<p.min||to>p.max)return null
 return {seq:posledni+1,until:cas+115,code,from:fromRaw,to,lo:p.min,hi:p.max,step:p.krok,trial:0}
}
