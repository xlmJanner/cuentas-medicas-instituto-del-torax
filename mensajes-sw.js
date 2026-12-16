// Retirar el registro anterior de avisos de Mensajes.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.registration.unregister()));
