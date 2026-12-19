const CACHE = "hanja-v10.18-pwa-private-r6";
const FILES = ["index.html", "style.css", "script.js", "hanja-data-loader.mjs", "pwa.js", "private-data.mjs", "data-integrity.json", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
const urls = new Set(FILES.map(f=>new URL(f,self.registration.scope).href));
self.addEventListener('install', event => {
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try {
   for(let i=0;i<FILES.length;i+=6) await cache.addAll(FILES.slice(i,i+6).map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'})));
  } catch(e) {await caches.delete(CACHE);throw e;}
 })());
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys()) if(key.startsWith('hanja-v10.18-pwa-')&&key!==CACHE) await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request; if(req.method!=='GET')return;
 const url=new URL(req.url); if(url.origin!==self.location.origin||!url.href.startsWith(self.registration.scope))return;
 if(req.mode==='navigate') {event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(new URL('index.html',self.registration.scope))||fetch(req);})());return;}
 if(urls.has(url.href)) event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(req)||fetch(req);})());
});
