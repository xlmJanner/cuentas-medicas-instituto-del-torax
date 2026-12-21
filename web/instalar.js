"use strict";
const Instalar=(()=>{
 let deferred;
 window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferred=e;});
 window.addEventListener("appinstalled",()=>{deferred=null;if(typeof notify==="function")notify("Aplicación instalada.");});
 if("serviceWorker" in navigator&&window.isSecureContext){
  navigator.serviceWorker.register("./aplicacion-sw.js",{scope:"./",updateViaCache:"none"}).catch(()=>{});
 }
 async function open(){
  if(deferred){
   try{await deferred.prompt();await deferred.userChoice;deferred=null;return;}catch{deferred=null;}
  }
  if(matchMedia("(display-mode: standalone)").matches||navigator.standalone)return notify("Ya estás usando la aplicación instalada.");
  modal("Instalar Cuentas Médicas",`<p>Abre esta misma página desde el navegador del dispositivo.</p>
  <section class="subsection"><h3>Windows</h3><p>En Edge o Chrome, pulsa el icono de instalación de la barra de direcciones. Confirma Instalar. Desde Inicio puedes anclar Cuentas Médicas a la barra de tareas.</p></section>
  <section class="subsection"><h3>Android</h3><p>En Chrome, abre el menú y elige Instalar aplicación o Añadir a pantalla de inicio.</p></section>
  <section class="subsection"><h3>iPhone</h3><p>En Safari, pulsa Compartir, Añadir a pantalla de inicio y Añadir.</p></section>
  <p>Se requiere conexión para ingresar y sincronizar con el equipo.</p>`);
 }
 return {open};
})();
