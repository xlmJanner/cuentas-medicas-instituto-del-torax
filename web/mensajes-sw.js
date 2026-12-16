self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>event.waitUntil((async()=>{
 await self.registration.showNotification("Cuentas Médicas",{
  body:"Tienes mensajes nuevos en el chat del equipo.",tag:"torax-chat",icon:"./marca.svg",renotify:true,silent:false
 });
 if(self.clients)for(const tab of await self.clients.matchAll({type:"window",includeUncontrolled:true})){
  if(tab.url.startsWith(self.registration.scope))tab.postMessage("aviso-recibido");
 }
})()));
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const base=self.registration.scope,target=new URL("./#mensajes",base).href;
  const tabs=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  const tab=tabs.find(c=>c.url.startsWith(base)&&!/[?#&](activar|restablecer)=/.test(c.url));
  if(tab){await tab.focus();tab.postMessage("abrir-mensajes");return;}
  await self.clients.openWindow(target);
 })());
});
