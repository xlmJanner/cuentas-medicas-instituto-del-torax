"use strict";
/* No se guardan filas ni resultados en el almacenamiento del navegador. */
const Productivity=(()=>{
 const api=(path,method="GET",body)=>Portal.request(path,{method,...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
 const panel=(title,html)=>'<section class="section panel form-card"><h2>'+esc(title)+'</h2>'+html+'</section>';
 const note=s=>'<p class="note">'+esc(s)+'</p>';
 const btn=(id,label)=>'<button type="button" class="btn" id="'+id+'">'+esc(label)+'</button>';
 const q=(root,id)=>root.querySelector("#"+id);
 const kinds={pago:"Control de pagos",sesion:"Sesión",carga:"Carga de base",cruce:"Cruce",consulta:"Consulta",duplicados:"Duplicados",excel:"Excel",exportacion:"Exportación",auditoria:"Auditoría",automatizacion:"Automatización",plantilla:"Plantilla",pendiente:"Pendiente",archivo_carga:"Archivo guardado",archivo_eliminacion:"Archivo eliminado",archivo_lectura:"Archivo abierto",usuario_creacion:"Usuario creado",usuario_edicion:"Usuario editado",usuario_eliminacion:"Usuario eliminado",perfil:"Perfil",salida:"Salida"};
 function record(action,count=0){
  const a=String(action).toLowerCase();
  const kind=a.includes("export")?"exportacion":a.includes("duplic")?"duplicados":a.includes("cruce")?"cruce":a.includes("consulta")?"consulta":a.includes("plantilla")?"plantilla":a.includes("auditor")?"auditoria":a.includes("automat")?"automatizacion":a.includes("pendiente")?"pendiente":a.includes("carga")?"carga":a.includes("herramienta")?"excel":null;
  if(!kind)return;
  api("/api/actividad","POST",{kind,quantity:Math.max(0,Math.min(10000000,Math.floor(Number(count)||0)))}).catch(()=>{});
 }
 async function history(root){
  root.innerHTML=panel("Historial centralizado",note("Las operaciones del servidor y las informadas por el cliente se distinguen. No incluye documentos, nombres de pacientes ni valores.")+btn("audit-refresh","Actualizar")+'<div id="audit-data" role="status">Consultando…</div>');
  const load=async()=>{const out=q(root,"audit-data");try{
   const {events,scope}=await api("/api/actividad");if(!root.isConnected)return;
   out.innerHTML=note((scope==="equipo"?"Equipo completo":scope==="operativo"?"Actividad operativa del equipo":"Actividad de tu cuenta")+" · últimos 500 eventos")+'<label class="field">Filtrar actividad o usuario<input class="input" id="audit-filter"></label><div id="audit-rows"></div>';
   const draw=()=>{const term=q(out,"audit-filter").value.toLowerCase();q(out,"audit-rows").innerHTML=table(["Fecha","Usuario","Operación","Cantidad","Origen"],events.filter(e=>[e.actor,kinds[e.kind],e.source].join(" ").toLowerCase().includes(term)).map(e=>[fileDate(e.ts*1000),e.actor,kinds[e.kind]||e.kind,e.quantity,e.source]));};
   q(out,"audit-filter").oninput=draw;draw();
  }catch(e){out.textContent="Historial central no disponible: "+e.message+" El registro de sesión continúa disponible debajo.";}};q(root,"audit-refresh").onclick=load;await load();
 }
 const clock=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota",year:"numeric",month:"2-digit",day:"2-digit"});
 const today=()=>clock.format(new Date());
 const due=t=>!t.done&&t.due<=today();
 const state=t=>t.done?"Completada":t.due<today()?"Vencida":t.due===today()?"Para hoy":"Pendiente";
 const priority={Alta:0,Media:1,Baja:2};
 let cache=[],version=0,alerts,view,offline=false;
 function paintTasks(){
  const active=cache.filter(t=>t.canEdit!==false&&due(t));
  if(alerts){
   const html=active.length?'<strong>Recordatorios · '+active.length+'</strong>'+active.map(t=>
    '<div class="task-reminder"><div><small>'+state(t)+' · '+esc(t.due)+' · '+esc(t.priority)+'</small><b>'+esc(t.title)+'</b></div><button class="btn primary" data-task="'+esc(t.id)+'" data-done="1">Completada</button></div>').join(""):"";
   const content=html+(offline?note("No pudimos actualizar tus recordatorios. Reintentaremos en un minuto."):"");
   if(alerts.lastContent!==content){
    alerts.innerHTML=content;
    alerts.hidden=!content;
    alerts.lastContent=content;
   }
  }
  if(view?.out.isConnected)view.draw();
  else view=null;
 }
 async function refreshTasks(){
  const request=++version;
  try{
   const result=await Registro.request("/api/pendientes");
   if(request!==version)return;
   cache=result.tasks.sort((a,b)=>Number(a.done)-Number(b.done)||a.due.localeCompare(b.due)||priority[a.priority]-priority[b.priority]);
   offline=false;
  }catch{
   if(request!==version)return;
   offline=true;
  }
  paintTasks();
 }
 async function mutateTask(e){
  const button=e.target.closest("button[data-task]");
  if(!button||button.disabled)return;
  const id=button.dataset.task,remove=button.dataset.done==="delete";
  if(!cache.some(t=>String(t.id)===id&&t.canEdit!==false))return;
  if(remove&&(cache.some(t=>String(t.id)===id&&due(t))||!confirm("¿Eliminar este pendiente?")))return;
  button.disabled=true;
  try{
   const done=button.dataset.done==="1";
   await Registro.request("/api/pendientes/"+encodeURIComponent(id),remove?"DELETE":"PATCH",remove?undefined:{done});
   if(remove)cache=cache.filter(t=>String(t.id)!==id);
   else cache=cache.map(t=>String(t.id)===id?{...t,done}:t);
   record("Pendiente",1);
   paintTasks();
   await refreshTasks();
  }catch(err){notify(err.message);}
  finally{button.disabled=false;}
 }
 function mountTasks(){
  if(!Portal.canCross||!document.querySelector("#main")||alerts)return;
  alerts=document.createElement("aside");
  alerts.id="task-alerts";
  alerts.hidden=true;
  alerts.setAttribute("aria-label","Recordatorios pendientes");
  alerts.setAttribute("aria-live","polite");
  alerts.onclick=mutateTask;
  document.querySelector("#main").before(alerts);
  const tick=()=>{if(!document.hidden){paintTasks();refreshTasks();}};
  document.addEventListener("visibilitychange",tick);
  window.addEventListener("online",tick);
  setInterval(tick,60000);
  tick();
 }
 async function tasks(root,notifications=false){
  root.innerHTML=panel(notifications?"Mis notificaciones":"Pendientes del equipo",
   note("Consulta las tareas disponibles según tu permiso. Solo puedes modificar las que te pertenecen. Los avisos personales aparecen en la fecha elegida (hora de Colombia) hasta completar la tarea. Evita datos de pacientes.")+
   (notifications?"":'<form id="task-form"><div class="form-grid"><label class="field">Tarea<input class="input" name="title" required maxlength="100"></label><label class="field">Fecha del recordatorio<input class="input" name="due" type="date" required value="'+today()+'"></label><label class="field">Prioridad<select class="input" name="priority"><option>Alta</option><option selected>Media</option><option>Baja</option></select></label></div><button class="btn primary">Crear pendiente</button></form><div class="task-filters"><label class="field">Mostrar<select class="input" id="task-state"><option value="open">Sin completar</option><option value="due">Hoy y vencidas</option><option value="done">Completadas</option><option value="all">Todas</option></select></label><label class="field">Filtrar por día<input class="input" type="date" id="task-day"></label>'+btn("task-today","Hoy")+btn("task-clear","Todas las fechas")+'</div>')+
   btn("task-refresh","Actualizar")+'<div id="task-rows" role="status">Cargando pendientes…</div>');
  const out=q(root,"task-rows"),day=q(root,"task-day"),filter=q(root,"task-state");
  const draw=()=>{
   const items=cache.filter(t=>notifications?(t.canEdit!==false&&due(t)):(!day.value||day.value===t.due)&&(filter.value==="all"||(filter.value==="due"?due(t):Boolean(t.done)===(filter.value==="done"))));
   const html=(offline?"":note(Registro.status("pendientes")))+(offline?note("No se pudo sincronizar. Los datos pueden estar desactualizados."):"")+(items.length?
    '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tarea</th><th>Responsable</th><th>Fecha</th><th>Prioridad</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+items.map(t=>
     '<tr><td>'+esc(t.title)+'</td><td>'+esc(Registro.ownerName(t,"pendientes"))+'</td><td>'+esc(t.due)+'</td><td>'+esc(t.priority)+'</td><td>'+state(t)+'</td><td>'+(t.canEdit===false?'Solo consulta':'<button class="btn" data-task="'+esc(t.id)+'" data-done="'+Number(!t.done)+'">'+(t.done?"Reabrir":"Completada")+'</button> '+(due(t)?"":'<button class="btn" data-task="'+esc(t.id)+'" data-done="delete">Eliminar</button>'))+'</td></tr>').join("")+'</tbody></table></div>':offline?"":note("No hay pendientes en esta vista."));
   if(out.lastContent!==html){out.innerHTML=html;out.lastContent=html;}
  };
  view={draw,out};
  out.onclick=mutateTask;
  const form=q(root,"task-form");
  if(form){
   day.onchange=filter.onchange=draw;
   q(root,"task-today").onclick=()=>{day.value=today();filter.value="open";draw();};
   q(root,"task-clear").onclick=()=>{day.value="";draw();};
   form.onsubmit=async e=>{
    e.preventDefault();
    const b=form.querySelector("button"),data=Object.fromEntries(new FormData(form));
    data.title=data.title.trim();
    if(!data.title)return notify("Escribe la tarea.");
    b.disabled=true;
    try{
     await Registro.request("/api/pendientes","POST",data);
     form.reset();form.elements.due.value=today();day.value="";filter.value="open";
     record("Pendiente",1);notify("Pendiente guardado.");
     await refreshTasks();
    }catch(err){notify(err.message);}finally{b.disabled=false;}
   };
  }
  q(root,"task-refresh").onclick=refreshTasks;
  await refreshTasks();
 }
 function workflow(root,audit=false){
  const available=bases.filter(b=>b&&!b.demo);
  root.innerHTML=panel(audit?"Auditoría de datos":"Automatización de limpieza",note("Trabaja sobre una copia de una base real previamente cargada. No modifica el original.")+(available.length?'<div class="form-grid"><label class="field">Base<select id="flow-base" class="input">'+options(available.map((b,i)=>[i,b.name]),0)+'</select></label><label class="field">Columna de identificación<select id="flow-col" class="input"></select></label></div>'+(audit?'<label class="field">Fecha opcional a verificar<select id="flow-date" class="input"></select></label>':'<label class="checkrow"><input type="checkbox" id="flow-trim" checked>Limpiar espacios y filas vacías</label><label class="checkrow"><input type="checkbox" id="flow-doc" checked>Normalizar documento (sin quitar ceros iniciales)</label><label class="checkrow"><input type="checkbox" id="flow-dedup">Retirar duplicados de la identificación elegida</label>')+btn("flow-run","Ejecutar")+'<div id="flow-result"></div>':note("Carga primero una base en Bases cargadas.")+'<a href="#bases" class="btn">Ir a bases cargadas</a>'));
  if(!available.length)return;
  const choose=()=>{const b=available[+q(root,"flow-base").value];q(root,"flow-col").innerHTML=options(b.headers.map((h,i)=>[i,h]),0);if(audit)q(root,"flow-date").innerHTML=options([["","No validar"],...b.headers.map((h,i)=>[i,h])],"");};q(root,"flow-base").onchange=choose;choose();
  q(root,"flow-run").onclick=async()=>{if(!await Portal.authorize("cruce")||!root.isConnected)return;
   const b=available[+q(root,"flow-base").value],c=+q(root,"flow-col").value;let headers=[...b.headers],rows=b.rows.map(r=>headers.map((_,i)=>String(r.v[i]??"")));
   if(audit){const counts=new Map();for(const r of rows){const k=r[c].trim();if(k)counts.set(k,(counts.get(k)||0)+1);}const dc=q(root,"flow-date").value;const validDate=s=>{const m=s.trim().match(/^(\d{4})[-\/]?(\d{2})[-\/]?(\d{2})$/);if(!m)return false;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3];};headers.push("Hallazgos");rows=rows.map(r=>{const k=r[c].trim(),issues=[];if(!k)issues.push("Identificación vacía");if(k&&counts.get(k)>1)issues.push("Identificación repetida");if(dc!==""&&!validDate(r[+dc]))issues.push("Fecha inválida");return [...r,issues.join("; ")||"Correcto"];});}
   else{if(q(root,"flow-trim").checked)rows=rows.map(r=>r.map(v=>v.trim().replace(/\s+/g," "))).filter(r=>r.some(Boolean));if(q(root,"flow-doc").checked)rows=rows.map(r=>{r[c]=r[c].trim().replace(/[\s.-]/g,"");return r;});if(q(root,"flow-dedup").checked){const seen=new Set();rows=rows.filter(r=>{const k=r[c];if(!k)return true;if(seen.has(k))return false;seen.add(k);return true;});}}
   record(audit?"Auditoría":"Automatización",rows.length);const out=q(root,"flow-result");out.innerHTML=note(b.rows.length+" filas de entrada · "+rows.length+" de salida")+table(headers,rows.slice(0,30))+(Portal.canExport?btn("flow-export","Exportar Excel"):"");const exp=q(out,"flow-export");if(exp)exp.onclick=async()=>{if(!await Portal.authorize("exportacion")||!root.isConnected)return;try{const url=URL.createObjectURL(F.xlsxReport([headers,...rows])),a=document.createElement("a");a.href=url;a.download=(audit?"auditoria":"limpieza")+".xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);record("Exportación",rows.length);}catch(e){notify(e.message);}};
  };
 }
 
 async function templates(root){
  root.innerHTML=panel("Plantillas de trabajo del equipo",note("Solo se guardan los índices de columnas y modos de comparación. Usa nombres administrativos, sin datos de pacientes. Antes de aplicar, comprueba que las columnas de tus archivos tengan el mismo orden.")+'<form id="pt-form"><label class="field">Nombre de plantilla<input class="input" name="label" maxlength="80" required></label><button class="btn primary">Guardar configuración actual</button></form>'+btn("pt-refresh","Actualizar")+'<div id="pt-result" role="status"></div>');
  const refresh=async()=>{const out=q(root,"pt-result");try{const {templates,scope}=await api("/api/plantillas");if(!root.isConnected)return;
   out.innerHTML=templates.length?'<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Plantilla</th><th>Creada por</th><th>Claves</th><th>Campos</th><th>Acciones</th></tr></thead><tbody>'+templates.map(t=>'<tr><td>'+esc(t.label)+'</td><td>'+esc(t.ownerName||(scope!=="equipo"||t.canEdit===true?Portal.name:"Nombre no disponible"))+'</td><td>'+t.config.keys.length+'</td><td>'+t.config.fields.length+'</td><td><button class="btn" data-apply="'+esc(t.id)+'">Aplicar</button> '+(t.canEdit===false?'':'<button class="btn" data-remove="'+esc(t.id)+'">Eliminar</button>')+'</td></tr>').join("")+'</tbody></table></div>':note("Todavía no hay plantillas disponibles.");
   out.onclick=async e=>{const b=e.target.closest("button");if(!b)return;try{if(b.dataset.remove){if(!templates.some(t=>t.id===b.dataset.remove&&t.canEdit!==false))return;if(!confirm("¿Eliminar plantilla?"))return;await api("/api/plantillas/"+b.dataset.remove,"DELETE");await refresh();return;}
    const t=templates.find(t=>t.id===b.dataset.apply);if(!t||!bases.every(x=>x&&!x.demo))throw Error("Carga primero dos bases reales.");if(!await Portal.authorize("cruce")||!root.isConnected)return;E.checkConfig(bases,t.config);
    const pairs=[...t.config.keys,...t.config.fields].map(p=>bases[0].headers[p.a]+" ↔ "+bases[1].headers[p.b]).join("\n");if(!confirm("Verifica las columnas antes de aplicar:\n"+pairs))return;cfg=structuredClone(t.config);groups=null;visible=[];record("Plantilla",1);location.hash="#cruce";
   }catch(err){notify(err.message);}};
  }catch(e){out.textContent="Servicio de plantillas no disponible: "+e.message;}};
  q(root,"pt-form").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector("button");b.disabled=true;try{if(!bases.every(x=>x&&!x.demo))throw Error("Carga y configura dos bases reales.");E.checkConfig(bases,cfg);await api("/api/plantillas","POST",{label:new FormData(form).get("label"),config:cfg});record("Plantilla",1);form.reset();await refresh();}catch(err){notify(err.message);}finally{b.disabled=false;}};
  q(root,"pt-refresh").onclick=refresh;await refresh();
 }

 
 async function batchLookup(root){
  const section=document.createElement("section");section.className="section panel form-card";root.append(section);
  section.innerHTML='<h2>Consulta por lotes en archivos guardados</h2>'+note("Busca hasta 100 valores exactos, uno por línea, en hasta ocho archivos privados seleccionados. No altera las bases activas. La hoja y la fila de encabezados se aplican a todos los archivos.")+'<div id="bl-files" role="status">Consultando archivo privado…</div>';
  const filesEl=q(section,"bl-files");
  if(!Archive.enabled){filesEl.textContent="El almacenamiento privado aún no está habilitado.";return;}
  let items;try{items=await Archive.list();if(!section.isConnected)return;}catch(e){filesEl.textContent=e.message;return;}
  filesEl.innerHTML='<label class="field">Archivos privados (selección múltiple)<select class="input" id="bl-select" multiple size="5">'+options(items.map((x,i)=>[i,x.name]),"")+'</select></label><label class="field">Documentos o valores, uno por línea<textarea class="input" id="bl-values" rows="4" maxlength="5000"></textarea></label><div class="form-grid"><label class="field">Encabezado de identificación (vacío: detectar documento)<input class="input" id="bl-column" maxlength="100"></label><label class="field">Número de hoja<input class="input" type="number" min="1" max="100" id="bl-sheet" value="1"></label><label class="field">Fila de encabezados<input class="input" type="number" min="1" max="1000" id="bl-header" value="1"></label></div>'+btn("bl-run","Buscar")+'<div id="bl-result" role="status"></div>';
  q(section,"bl-run").onclick=async()=>{const b=q(section,"bl-run"),out=q(section,"bl-result");b.disabled=true;out.replaceChildren();
   try{if(!await Portal.authorize("consulta")||!section.isConnected)return;const selected=[...q(section,"bl-select").selectedOptions].map(o=>items[+o.value]);const values=new Set(q(section,"bl-values").value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean));const sheet=+q(section,"bl-sheet").value-1,header=+q(section,"bl-header").value,column=q(section,"bl-column").value.trim();
    if(!selected.length||selected.length>8||!values.size||values.size>100||!Number.isInteger(sheet)||sheet<0||sheet>99||!Number.isInteger(header)||header<1||header>1000)throw Error("Selecciona 1 a 8 archivos, 1 a 100 valores y una hoja y fila válidas.");
    let total=0;for(const item of selected){if(!section.isConnected)return;const box=document.createElement("div");box.className="section";box.textContent="Revisando "+item.name+"…";out.append(box);
     try{const file=await Archive.get(item),book=await F.openFile(file);if(sheet>=book.sheets.length)throw Error("La hoja seleccionada no existe.");const base=E.makeBase(await book.sheet(sheet),item.name,header,book.sheets[sheet]);const candidates=base.headers.map((h,i)=>({h,i})).filter(x=>column?E.fold(x.h)===E.fold(column):E.family(x.h)==="#0");if(candidates.length!==1)throw Error("No se encontró una columna de identificación única. Indica su encabezado exacto.");const idx=candidates[0].i;let n=0;const found=[];for(const row of base.rows){if(values.has(String(row.v[idx]??"").trim())){n++;if(found.length<2000)found.push(row);}}total+=n;
      box.innerHTML='<h3>'+esc(item.name)+'</h3>'+note(n+" registros encontrados · columna "+candidates[0].h+(n>2000?" · resultados limitados a 2.000 filas":""))+(found.length?table(["Fila",...base.headers],found.slice(0,20).map(row=>[row.n,...row.v])):"")+(Portal.canExport&&found.length?'<button type="button" class="btn">Exportar '+found.length+' filas</button>':"");
      const exp=box.querySelector("button");if(exp)exp.onclick=async()=>{if(!await Portal.authorize("exportacion")||!section.isConnected)return;try{const url=URL.createObjectURL(F.xlsxReport([base.headers,...found.map(row=>row.v)])),a=document.createElement("a");a.href=url;a.download="Consulta_lotes.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);record("Exportación",found.length);}catch(e){notify(e.message);}};
     }catch(e){box.textContent=item.name+": "+e.message;}
    }record("Consulta por lotes",total);
   }catch(e){out.textContent=e.message;}finally{b.disabled=false;}};
 }

 return {mountTasks,record,history,tasks,workflow,templates,batchLookup};
})();