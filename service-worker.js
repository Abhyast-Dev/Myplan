const key='my-plan-v11';
const assets=['./','index.html','manifest.json','icon-192.png','icon-512.png','logo.png','favicon.png','js/parser.js','js/app.js','css/styles.css','vendor/pdf.min.js','vendor/pdf.worker.min.js','vendor/chart.js','vendor/report.js'];
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(assets)));
self.onactivate=e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('my-plan-')&&k!==key)await caches.delete(k);await clients.claim()})());
self.onfetch=e=>{
 const r=e.request;
 if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
 e.respondWith(caches.open(key).then(async c=>(await c.match(r,{ignoreSearch:true}))||fetch(r)));
};
