const cacheName='p2-monitor-v4'
const assets=['./index.html','./monitor.js','./manifest.webmanifest','./icon.svg','./cloud.html','./cloud.js','./md5.js']
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets))))
self.addEventListener('fetch',e=>{
 if(assets.some(a=>new URL(a,self.location).href===e.request.url))
   e.respondWith(caches.open(cacheName).then(async c=>(await c.match(e.request)) || fetch(e.request)))
})
