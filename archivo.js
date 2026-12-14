"use strict";
const Archive=(()=>{
 const enabled=document.body.dataset.archive==="true"&&Portal.canCross;
 const restored=new WeakSet(),originalOpen=MedFiles.openFile;
 const request=async(path,opts={})=>{const r=await Access.response(path,opts);if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.error||"No se pudo acceder al archivo guardado.");}return r;};
 async function save(file){
  if(!enabled||restored.has(file))return;
  const r=await request("/api/archivos",{method:"POST",headers:{"Content-Type":"application/octet-stream","X-File-Name":encodeURIComponent(file.name)},body:file});
  await r.json();restored.add(file);
 }
 // Los archivos originales se archivan después de comprobar que el formato puede abrirse.
 MedFiles.openFile=async file=>{const book=await originalOpen(file);if(enabled)await save(file);return book;};
 async function list(){
  let cursor=null,files=[];const seen=new Set();
  do{const q=cursor?"?cursor="+encodeURIComponent(cursor):"";const d=await (await request("/api/archivos"+q)).json();files.push(...d.files);cursor=d.cursor;if(cursor&&seen.has(cursor))throw Error("No se pudo completar el listado de archivos.");seen.add(cursor);}while(cursor);
  return files;
 }
 async function get(item){const r=await request("/api/archivos/"+item.id);const f=new File([await r.arrayBuffer()],item.name);restored.add(f);return f;}
 function mount(root,use){
  if(!Portal.canCross)return;
  const panel=document.createElement("details");panel.className="work-fold";panel.innerHTML='<summary>Archivos guardados en el servidor</summary><p class="note" data-archive-msg role="status"></p><div data-archive-list></div>';
  root.prepend(panel);const msg=panel.querySelector("[data-archive-msg]"),out=panel.querySelector("[data-archive-list]");
  if(!enabled){msg.textContent="Almacenamiento privado pendiente de habilitar en el servidor. Las cargas actuales son temporales.";return;}
  async function draw(){
   msg.textContent="Consultando archivos guardados…";out.replaceChildren();
   try{
    const items=await list();if(!panel.isConnected)return;
    msg.textContent=items.length?"Archivo compartido: los usuarios autorizados pueden consultar los originales reales guardados. Selecciona uno para volver a usarlo; no se carga automáticamente.":"Todavía no hay archivos guardados.";
    const filter=document.createElement("input");filter.className="input";filter.placeholder="Buscar archivos por nombre";filter.setAttribute("aria-label","Buscar archivo guardado");out.append(filter);const select=document.createElement("select");select.className="input";select.setAttribute("aria-label","Archivo guardado");const fill=()=>{const term=filter.value.trim().toLowerCase();select.replaceChildren(new Option("Seleccionar archivo",""),...items.map((x,i)=>({x,i})).filter(({x})=>x.name.toLowerCase().includes(term)).map(({x,i})=>new Option(x.name+" · "+Math.ceil(x.size/1024)+" KB · "+fileDate(x.created),String(i))));};filter.oninput=fill;fill();out.append(select);
    const actions=document.createElement("div");actions.className="actions";out.append(actions);
    const button=(label,fn)=>{const b=document.createElement("button");b.type="button";b.className="btn";b.textContent=label;actions.append(b);b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){msg.textContent=e.message;}finally{b.disabled=false;}};};
    const chosen=()=>{if(select.value==="")throw Error("Selecciona un archivo.");return items[Number(select.value)];};
    if(use)button("Usar archivo",async()=>{const item=chosen();const f=await get(item);if(panel.isConnected)await use(f);});
    if(Portal.canManage)button("Eliminar archivo guardado",async()=>{const item=chosen();if(!confirm("¿Eliminar permanentemente "+item.name+" del archivo compartido?"))return;await request("/api/archivos/"+item.id,{method:"DELETE"});await draw();});
    button("Actualizar lista",draw);
   }catch(e){msg.textContent=e.message;}
  }
  panel.addEventListener("toggle",()=>{if(panel.open)draw();});
 }
 return {enabled,mount,list,get};
})();
