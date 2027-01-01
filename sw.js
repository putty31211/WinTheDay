const cacheName='win-the-day-v18'
const assets=['./','./index.html','./app.js','./barcode.js','./reader.js','./fast.js','./zxing_reader.wasm','./hills.svg','./icon.svg','./manifest.webmanifest','./icon-192.png','./icon-512.png']
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const c=await caches.open(cacheName)
 await c.addAll(assets.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await caches.delete('win-the-day-v17')
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request
 if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return
 event.respondWith(fetch(req,{cache:'no-cache'}).catch(async()=> (await caches.open(cacheName)).match(req,{ignoreSearch:true}).then(r=>r||Response.error())))
})
