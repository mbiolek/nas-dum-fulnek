const CACHE='nas-dum-1.0.52-r29',FILES=['./rw1.mjs','./rw1-klic.mjs','./read52.mjs','./model52.js','./smart52.js','./voda52.js','./okno52.js','./smart52.css','./','./index.html','./style-1.0.13.css','./app-1.0.52.js','./heating-1.0.52.js','./heating-1.0.29.css','./vendor/supa-2.120.1.js','./cipher30.js','./house33.css','./overview-1.0.46.css','./gate52.js','./install33.js','./vendor/mqtt-5.18.0.min.js','./kotel/diary30.js','./weather-1.0.52.html','./energy-art-water-1.0.27.js','./energy-art-electric-1.0.27.js','./energy-art-gas-1.0.27.js','./energy-tanks-1.0.31.js','./energy-tanks-1.0.27.css','./compare-1.0.15.js','./gas-forecast-1.0.14.js','./quarter-1.0.11.js','./manifest.webmanifest?v=r21','./icon-house-v13-192.png','./icon-house-v13-512.png','./icon-house-v13-maskable-192.png','./icon-house-v13-maskable-512.png','./temperature-1.0.17.js','./kotel/index.html','./kotel/backup30.js'];
const scope=self.registration.scope;
const paths=new Set(FILES.map(url=>new URL(url,scope).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 await c.addAll(FILES.map(url=>new Request(new URL(url,scope),{cache:'reload'})));
 await self.skipWaiting()
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(/^nas-dum-1\.0\.\d+(-outdoor8700|-r[2-9]|-r1[0-9]|-r2[0-9])?$/.test(key)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||!r.url.startsWith(scope))return;
 const u=new URL(r.url);
 if(r.mode==='navigate'){
 e.respondWith((async()=>{
 const c=await caches.open(CACHE);
 const diary=u.pathname.endsWith('/kotel/')||u.pathname.endsWith('/kotel/index.html');
 const fallback=diary?'kotel/index.html':u.pathname.endsWith('weather-1.0.52.html')?'weather-1.0.52.html':'index.html';
 try{const response=await fetch(r,{cache:'no-store'});if(response.ok)return response;return await c.match(new URL(fallback,scope).href)||response}
 catch{return await c.match(new URL(fallback,scope).href)||Response.error()}
 })());return}
 if(!paths.has(r.url))return;
 e.respondWith((async()=>{const cache=await caches.open(CACHE);const hit=await cache.match(r);if(hit)return hit;
 const resp=await fetch(r,{cache:'reload'});if(resp.ok&&resp.type==='basic')await cache.put(r,resp.clone()).catch(()=>{});return resp})())
});

