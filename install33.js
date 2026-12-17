(()=>{
'use strict';
let offer=null,installed=false;
const mode=matchMedia('(display-mode: standalone)'),standalone=()=>installed||mode.matches||navigator.standalone===true;
function update(){
 document.querySelectorAll('.install32').forEach(button=>{
 let note=button.nextElementSibling;
 if(!note?.classList.contains('installed33')){note=document.createElement('small');note.className='installed33';note.textContent='Aplikace nainstalována';button.after(note)}
 button.hidden=standalone();note.hidden=!button.hidden;
 });
 const start=document.getElementById('installNow32');if(start)start.hidden=!offer||standalone();
}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();offer=event;update()});
window.addEventListener('pageshow',update);window.addEventListener('appinstalled',()=>{installed=true;offer=null;update();document.getElementById('help32')?.close()});
mode.addEventListener?.('change',update);
document.addEventListener('DOMContentLoaded',()=>{
 const dlg=document.getElementById('help32'),close=document.getElementById('close32');
 const ua=navigator.userAgent;
 const ios=/iPhone|iPad|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const platform=ios?'ios':/Android/i.test(ua)?'android':/Macintosh/.test(ua)&&/Safari/.test(ua)&&!/Chrome|Edg/.test(ua)?'mac':'pc';
 const section=document.getElementById('how-'+platform);section.open=true;document.getElementById('steps32').prepend(section);
 function help(){if(!dlg.open){if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','')}}
 close.onclick=()=>dlg.close?dlg.close():dlg.removeAttribute('open');
 async function install(){
 if(standalone())return;
 if(!offer)return help();
 const event=offer;offer=null;update();
 try{await event.prompt();const choice=await event.userChoice;if(choice.outcome==='accepted'&&dlg.open)dlg.close()}
 catch{help()}
 }
 document.querySelectorAll('.install32,#installNow32').forEach(b=>b.onclick=install);
 update()
});
})();
