export function request(code){
 const user=window.H30
 if(!user?.profile?.owner||!window.FULNEK_RW1?.includes(code))return
 const input=document.createElement('input')
 input.type='file';input.accept='.json'
 input.onchange=async()=>{
 try{
 const f=input.files[0];if(!f||f.size>512)throw Error()
 const {grant}=JSON.parse(await f.text())
 if(typeof grant!=='string'||!/^[a-f0-9]{226}$/.test(grant))throw Error()
 const b=new DataView(Uint8Array.from(grant.match(/../g),h=>parseInt(h,16)).buffer)
 const scale=({700:1,710:64,712:64,720:50,721:64,730:64,770:64,780:1,790:60,791:60,1610:64})[code]
 if(!scale||b.getUint32(12)!==code||b.getUint32(8)*1000<=Date.now()||b.getUint32(0)!==0x52573153)throw Error()
 if(!confirm('Parametr '+code+' · '+b.getInt32(16)/scale+' → '+b.getInt32(20)/scale+'\n'+(b.getInt32(36)?'Dočasná zkouška. Návrat je nutné ověřit.':'Trvalá změna.')+'\nOdeslat podepsaný pokyn?'))return
 const {data,error}=await user.c.auth.getSession()
 if(error||!data?.session||user!==window.H30||!user.profile.owner)throw Error()
 const r=await fetch('https://jhtqnvamwscjhmorqhvy.supabase.co/functions/v1/rw1',{method:'POST',cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({grant}),signal:AbortSignal.timeout(150000)})
 const x=await r.json()
 if(!r.ok||!x.id||x.status!==(b.getInt32(36)?'restored':'verified'))throw Error()
 if(!b.getInt32(36))return alert('Regulátor potvrdil novou hodnotu zpětným odečtem.')
 alert('Nový odečet potvrdil návrat na původní hodnotu.')
 }catch{alert('Výsledek nepotvrzen. Před dalším pokynem zkontroluj regulátor.')}
 }
 input.click()
}