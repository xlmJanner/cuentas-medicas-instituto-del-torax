"use strict";
const CiudadInforme=(()=>{
 function cityAt(map,latitude,longitude){
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude))return "";
  const {scale,translate}=map.transform;
  const x=(longitude-translate[0])/scale[0],y=(latitude-translate[1])/scale[1];
  // Cada arco de TopoJSON es compartido. La paridad de cruces no depende del sentido.
  const crosses=map.arcs.map(arc=>{
   let [a,b]=arc[0],odd=false;
   for(let i=1;i<arc.length;i++){
    const [dx,dy]=arc[i],end=b+dy;
    if((b>y)!==(end>y)&&x<a+dx*(y-b)/dy)odd=!odd;
    a+=dx;b=end;
   }
   return odd;
  });
  for(const [city,rings] of map.municipalities){
   let inside=false;
   for(const ring of rings)for(const id of ring)if(crosses[id<0?~id:id])inside=!inside;
   if(inside)return city;
  }
  return "";
 }
 let cached;
 async function municipalities(){
  if(cached)return cached;
  const response=await fetch("./municipios-co.json?v=1",{credentials:"omit",referrerPolicy:"no-referrer"});
  if(!response.ok)throw Error("No se pudo consultar el mapa.");
  return cached=await response.json();
 }
 function choose(){
  const dialog=$("#modal");
  modal("Exportar PDF de pagos",`<form id="pdf-city-form">
   <label class="field" for="pdf-city">Ciudad de exportación</label>
   <div class="line">
    <input id="pdf-city" class="input" required maxlength="50" placeholder="Escribe la ciudad" autocomplete="off" aria-describedby="pdf-city-hint">
    <button type="button" class="btn" id="pdf-locate"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="10" r="3"/><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/></svg>Usar mi ubicación</button>
   </div>
   <p class="detail" role="status" id="pdf-city-hint">Escribe la ciudad o usa tu ubicación para sugerir un municipio de Colombia. La app calcula la sugerencia en tu dispositivo.</p>
  </form>`,`<button type="button" class="btn" id="pdf-cancel">Cancelar</button>
   <button type="submit" form="pdf-city-form" class="btn primary" id="pdf-confirm">${ic("download")}Descargar PDF</button>`);
  const form=$("#pdf-city-form"),input=$("#pdf-city"),hint=$("#pdf-city-hint"),button=$("#pdf-locate");
  const manual="Escribe la ciudad desde la que exportas.";
  let version=0;
  const active=id=>id===version&&form.isConnected&&dialog.open;
  const locate=async()=>{
   const id=++version;
   button.disabled=true;
   hint.textContent="Buscando tu municipio… También puedes escribirlo.";
   try{
    const {coords}=await new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(ok,fail,{enableHighAccuracy:false,timeout:10000,maximumAge:0}));
    if(!active(id))return;
    const map=await municipalities();
    if(!active(id))return;
    const city=cityAt(map,coords.latitude,coords.longitude);
    if(city){
     input.value=city;input.setCustomValidity("");
     hint.textContent="Ciudad aproximada. Confírmala o corrígela antes de descargar.";
    }else hint.textContent="No se identificó un municipio de Colombia. "+manual;
   }catch(e){
    if(active(id))hint.textContent=(e?.code===1?"La ubicación está desactivada. ":"No se pudo detectar la ciudad. ")+manual;
   }finally{if(active(id))button.disabled=false;}
  };
  input.oninput=()=>{
   version++;button.disabled=false;input.setCustomValidity("");
   hint.textContent="La ciudad aparecerá junto a la fecha y la hora de exportación.";
  };
  button.onclick=locate;
  if(!navigator.geolocation){button.hidden=true;hint.textContent=manual;}
  else if(navigator.permissions?.query){
   // Solo se solicita un permiso nuevo al pulsar el botón de ubicación.
   Promise.resolve().then(()=>navigator.permissions.query({name:"geolocation"})).then(p=>{
    if(!active(0))return;
    if(p.state==="granted")locate();
    else if(p.state==="denied")hint.textContent="La ubicación está desactivada. "+manual;
   }).catch(()=>{});
  }
  return new Promise(resolve=>{
   function cancelled(){version++;resolve(null);}
   dialog.addEventListener("close",cancelled,{once:true});
   $("#pdf-cancel").onclick=()=>dialog.close();
   form.onsubmit=e=>{
    e.preventDefault();
    const city=input.value.normalize("NFC").trim().replace(/\s+/g," ");
    if(!/[a-zA-ZÀ-ÖØ-öø-ÿ]/.test(city)){
     input.setCustomValidity("Escribe el nombre de la ciudad.");input.reportValidity();return;
    }
    version++;dialog.removeEventListener("close",cancelled);
    dialog.close();resolve(city);
   };
  });
 }
 return {choose,cityAt};
})();
