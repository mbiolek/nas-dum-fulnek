export async function readController(code){
 if(![700,710,712,714,720,721,726,730,750,760,770,780,790,791,800,801,1610,6110].includes(code)||window.H30?.profile?.owner!==true)throw Error('Nepovolená žádost')
 const {data,error}=await window.H30.c.auth.getSession()
 if(error||!data?.session)throw Error('Přihlášení vypršelo')
 const response=await fetch('https://jhtqnvamwscjhmorqhvy.supabase.co/functions/v1/ro2-read',{method:'POST',cache:'no-store',redirect:'error',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({code}),signal:AbortSignal.timeout(55000)})
 if(!response.ok){const x=await response.json().catch(()=>null);const e=Error('Odečet nebyl potvrzen');e.duvod=x?.reason||x?.status||null;throw e}
 const r=await response.json()
 if(!r.id||r.status!=='observation'||r.code!==code||!Number.isFinite(r.value))throw Error('Neplatná odpověď')
 return r
}