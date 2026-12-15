const C='adn-v10';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.mode!=='navigate')return;
 e.respondWith(fetch(e.request).then(r=>{if(r.headers.get('x-app')){const c=r.clone();caches.open(C).then(x=>x.put('/',c))}return r}).catch(()=>caches.match('/').then(r=>r||Response.error())))});
