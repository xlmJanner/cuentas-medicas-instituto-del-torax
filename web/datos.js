"use strict";
const Datos=(()=>{
 function calculate(kind,sources,config){
  return new Promise((resolve,reject)=>{
   const worker=new Worker("./calculo.js?v=20261220-8");
   modal("Procesando bases",'<progress style="width:100%" max="100" value="0"></progress><p id="pct" role="status">Preparando…</p>','<button id="cancel-job" class="btn">Cancelar</button>');
   const d=$("#modal"),pct=$("#pct"),bar=d.querySelector("progress");
   function finish(value,error){
    worker.terminate();d.removeEventListener("close",cancel);if(d.open)d.close();
    if(error)reject(Error(error));else resolve(value);
   }
   const cancel=()=>finish(null,"Cruce cancelado.");
   d.addEventListener("close",cancel);$("#cancel-job").onclick=cancel;
   worker.onmessage=({data})=>{
    if(data.progress!=null){bar.value=data.progress;pct.textContent=data.progress+" %";return;}
    finish(data.value,data.error);
   };
   worker.onerror=()=>finish(null,"No se pudo completar el cruce. Comprueba la conexión o reduce el tamaño de las bases.");
   try{worker.postMessage({kind,sources:sources.map(({book,file,...s})=>s),config});}catch(e){finish(null,e.message);}
  });
 }
 function configTools(box,bases,read,apply,clean,change){
  const el=document.createElement("section");el.className="subsection";
  el.innerHTML=`<label><input type="checkbox" ${clean?"checked":""}> Normalizar la primera clave (quitar espacios y puntuación, conservar ceros)</label>
   <p class="detail">Actívalo solo para identificaciones. Las claves que se repitan se marcarán para revisión.</p>
   <div class="line"><button class="btn" type="button">Guardar configuración</button><button class="btn" type="button">Recuperar configuración</button></div><p role="status"></p>`;
  box.prepend(el);el.querySelector("input").onchange=e=>change(e.target.checked);
  const msg=el.querySelector("p[role]"),[save,load]=el.querySelectorAll("button");
  async function key(){
   if(!bases.every(Boolean))throw Error("Prepara todas las bases.");
   const data=new TextEncoder().encode(JSON.stringify(bases.map(b=>b.headers)));
   return "config."+Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data))).join("-");
  }
  save.onclick=async()=>{try{const k=await key(),v=read();Mejoras.pref(k,v);msg.textContent=JSON.stringify(Mejoras.pref(k))===JSON.stringify(v)?"Guardada en este dispositivo para estos encabezados.":"No se pudo guardar.";}catch(e){msg.textContent=e.message;}};
  load.onclick=async()=>{try{const v=Mejoras.pref(await key());if(!v)throw Error("No hay configuración para estos encabezados y orden de bases.");apply(v);}catch(e){msg.textContent=e.message;}};
 }
 function picker(box,headers){
  const el=document.createElement("details");el.className="subsection";
  el.innerHTML='<summary>Elegir y ordenar columnas de salida</summary><button type="button" class="btn">Marcar / desmarcar todas</button>'+headers.map((h,i)=>`<div class="line"><label><input type="checkbox" checked value="${i}"> ${esc(h)}</label><button type="button" aria-label="Subir" data-dir="-1">↑</button><button type="button" aria-label="Bajar" data-dir="1">↓</button></div>`).join("");
  el.onclick=e=>{
   const b=e.target;if(b.tagName!=="BUTTON")return;
   if(!b.dataset.dir){const checked=!el.querySelector("input:checked");for(const i of el.querySelectorAll("input"))i.checked=checked;return;}
   const row=b.parentElement;if(b.dataset.dir==="1")row.nextElementSibling?.after(row);
   else if(row.previousElementSibling?.classList.contains("line"))row.previousElementSibling.before(row);
  };
  box.prepend(el);
  return rows=>{
   const selected=Array.from(el.querySelectorAll("input:checked"),x=>+x.value);
   if(!selected.length)throw Error("Selecciona al menos una columna.");
   return (function*(){for(const row of rows)yield selected.map(i=>row[i]);})();
  };
 }
 function compareSheets(a,b,key,other){
  const cols=a.headers.filter((h,i)=>i!==key&&b.headers.includes(h)&&h!==b.headers[other]);
  const map=(base,col)=>{
   const m=new Map();
   for(const r of base.rows){const k=String(r.v[col]??"").trim();if(!k||m.has(k))throw Error("Selecciona una clave única y completa. Revisa la fila "+r.n+".");m.set(k,r.v);}return m;
  };
  const x=map(a,key),y=map(b,other),r=[];
  if(!cols.length)throw Error("No hay encabezados comunes para comparar aparte de la clave.");
  const indexes=cols.map(h=>[h,a.headers.indexOf(h),b.headers.indexOf(h)]);
  for(const h of a.headers)if(h!==a.headers[key]&&!b.headers.includes(h))r.push(["","Columna eliminada",h,"",""]);
  for(const h of b.headers)if(h!==b.headers[other]&&!a.headers.includes(h))r.push(["","Columna agregada",h,"",""]);
  for(const [id,v] of x){
   if(!y.has(id)){r.push([id,"Eliminado","","",""]);continue;}
   for(const [h,i,j] of indexes){
    const prev=v[i]??"",next=y.get(id)[j]??"";
    if(prev!==next)r.push([id,"Modificado",h,prev,next]);
   }
  }
  for(const id of y.keys())if(!x.has(id))r.push([id,"Agregado","","",""]);
  return {h:["Clave","Cambio","Columna","Antes","Después"],r};
 }
 function names(value,pattern){
  const p=value.trim().split(/\s+/).filter(Boolean);
  if(p.length<2)return [value,"","Revisar"];
  const n=Math.min(p.length-1,Math.abs(pattern)),last=pattern>0?p.splice(-n):p.splice(0,n);
  return [p.join(" "),last.join(" "),"Verificar separación"];
 }
 function stage(x){
  if(!/^\d+$/.test(x)||+x>125)return "Revisar";
  return ["Primera infancia","Infancia","Adolescencia","Juventud","Adultez","Vejez"][[6,12,18,29,60,126].findIndex(n=>+x<n)];
 }
 function partition(rows,col,n){
  const parts=new Map();
  rows.forEach((r,i)=>{
   const k=n?"Parte "+(Math.floor(i/n)+1):r[col].trim()||"Sin valor";
   if(!parts.has(k))parts.set(k,[]);
   parts.get(k).push(r);
  });
  if(parts.size>200)throw Error("Se generarían más de 200 hojas. Agrupa los datos o aumenta el tamaño de cada parte.");
  return Array.from(parts);
 }
 return {configTools,calculate,picker,compareSheets,names,stage,partition};
})();
