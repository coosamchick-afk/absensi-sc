const CACHE="samchick-employee-prod-01g-rc1";
const ASSETS=["./employee.css?v=01G-PROD-RC1","./employee-redesign.css?v=01G-PROD-RC1","./employee-prayer.js?v=01G-PROD-RC1","./employee-navigation.js?v=01G-PROD-RC1","./employee-motion.css?v=01G-PROD-RC1","./employee-motion.js?v=01G-PROD-RC1","./brand-logo.jpg","./logo.webp","./logo.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&(k==="samchick-presensi-v1"||k.startsWith("sc-employee-")||k.startsWith("samchick-employee-prod-"))).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==self.location.origin||!ASSETS.some(a=>u.href===new URL(a,self.registration.scope).href))return;e.respondWith(fetch(r).catch(()=>caches.match(r)));});
