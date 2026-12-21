// Solo se almacena la pantalla sin conexión, nunca el panel ni respuestas privadas.
const cacheName="torax-acceso-v8";
self.addEventListener("install",e=>e.waitUntil((async()=>{
 await (await caches.open(cacheName)).add("./sin-conexion.html");
 await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith("torax-acceso-")&&k!==cacheName)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
 if(e.request.mode==="navigate"&&e.request.url.startsWith(self.registration.scope)){
  e.respondWith(fetch(e.request,{cache:"no-cache"}).catch(async()=>await caches.match("./sin-conexion.html")||Response.error()));
 }
});
