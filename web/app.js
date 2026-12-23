"use strict";
const E=MedEngine,F=MedFiles,$=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),ic=n=>'<svg class="ico" aria-hidden="true"><use href="#i-'+n+'"/></svg>';
let bases=[null,null],cfg={keys:[],fields:[]},groups=null,filter="all",query="",page=0,target=0,visible=[],pending=null,draft=null,baseSide=0,basePage=0;
let rawMode="all",rawColumn=0,rawRows=[];
const dedupBackups=new WeakMap();
let dedupPlan=null;
function deduplicateRecords(base,columns,keepLast=false){
  if(keepLast==="complete"){const ranked=base.rows.map((row,index)=>({row,index,filled:row.v.filter(v=>String(v??"").trim()!=="").length})).sort((a,b)=>b.filled-a.filled||a.index-b.index);const r=deduplicateRecords({...base,rows:ranked.map(x=>x.row)},columns,false),order=new Map(base.rows.map((row,index)=>[row,index]));r.kept.sort((a,b)=>order.get(a)-order.get(b));r.removed.sort((a,b)=>order.get(a)-order.get(b));return r;}
  if(!columns.length||new Set(columns).size!==columns.length||columns.some(c=>!Number.isInteger(c)||c<0||c>=base.headers.length))throw Error("Selecciona columnas distintas y válidas.");
  const seen=new Set(), kept=[], removed=[];
  let missing=0;
  for(let step=0;step<base.rows.length;step++){
    const index=keepLast?base.rows.length-1-step:step;
    const row=base.rows[index],parts=columns.map(c=>String(row.v[c]??"").trim());
    if(parts.some(v=>v==="")){missing++;kept.push(row);continue;}
    const key=JSON.stringify(parts);
    if(seen.has(key))removed.push(row);else{seen.add(key);kept.push(row);}
  }
  if(keepLast){kept.reverse();removed.reverse();}
  return {kept,removed,missing};
}
const navHash=route=>"#"+route;
function view() {
  const requested=location.hash.slice(1);
  if(requested==="mensajes"&&Portal.chat)return "mensajes";
  if(requested==="ayuda")return "ayuda";
  if(requested==="guia-facturacion")return "guia-facturacion";
  if(requested==="usuarios" && Portal.canManage)return "usuarios";
  if(requested==="asistencia"&&Portal.crossAllowed)return "asistencia";
  if(requested==="multicruce" && Portal.crossAllowed)return "cruce";

  if(requested==="tabla-dinamica"&&Portal.canExport&&Portal.crossAllowed)return requested;
  if(requested==="duplicados" && Portal.canExport&&Portal.crossAllowed)return "duplicados";
  if(requested==="cruce"&&Portal.crossAllowed)return "cruce";
  if(typeof Workspace!=="undefined"&&Workspace.allowed(requested))return requested;
  return typeof Workspace!=="undefined"?"inicio":Portal.start;
}

// Las rutas anteriores siguen funcionando; cada familia tiene un único acceso lateral.
const moduleGroups=[
 {id:"cruce",title:"Cruce de bases",tabs:[["cruce","CRUCE DE BASES"],["asistencia","HIPERTENSIÓN Y DIABETES"]]},
 {id:"excel",title:"Herramientas de Excel",tabs:[["excel","Herramientas"],["validacion","Validación de bases"]]},
 {id:"glosas",title:"Glosas y devoluciones",tabs:[["glosas","Glosas"],["devoluciones","Devoluciones"]]}
];
const moduleFor=v=>Portal.canCross?moduleGroups.find(g=>g.tabs.some(([id])=>id===v)):undefined;
function moduleTabs(v){
 const group=moduleFor(v);if(!group)return "";
 return '<nav class="workspace-tabs module-tabs" aria-label="'+esc(group.title)+'">'+group.tabs.map(([id,label])=>'<a href="#'+id+'"'+(id===v?' aria-current="page"':'')+'>'+esc(label)+'</a>').join("")+'</nav>';
}

const navItem=(id,label,icon)=>'<a class="nav-link" href="#'+id+'" data-nav="'+id+'">'+ic(icon)+esc(label)+'</a>';
const navSection=(label,icon,items)=>items.length?'<details class="nav-folder"><summary>'+ic(icon)+'<span>'+esc(label)+'</span><span class="nav-arrow">'+ic("right")+'</span></summary><nav aria-label="'+esc(label)+'">'+items.map(i=>navItem(...i)).join("")+'</nav></details>':"";
const workNav=[["guia-facturacion","Guía de facturación","book"],...(Portal.crossAllowed?[["cruce","Cruce de bases","merge"]]:[]),...(Portal.canExport&&Portal.crossAllowed?[["duplicados","Quitar duplicados","filter"]]:[]),...(Portal.crossAllowed?[["excel","Herramientas de Excel","sheet"]]:[]),...(Portal.canExport&&Portal.crossAllowed?[["tabla-dinamica","Tabla dinámica","grid"]]:[])];

const followNav=Portal.canCross?[["glosas","Glosas y devoluciones","alert"],["pagos","Conciliación de pagos","intersect"],["indicadores","Indicadores","grid"]]:[];
const adminNav=[...(Portal.canManage?[["usuarios","Usuarios y permisos","shield"]]:[]),...(Portal.canCross?[["historial","Historial de actividades","book"]]:[])];
if(typeof Workspace!=="undefined"){
const sc=$(".sidebar-content");for(const old of sc.querySelectorAll(":scope > nav,:scope > .nav-label"))old.remove();
sc.insertAdjacentHTML("afterbegin",navItem("inicio","Inicio","grid")+navItem("pendientes","Pendientes","book")+'<a class="nav-link" href="#mensajes" data-nav="mensajes">'+Mensajes.icon("bubble")+'Mensajes</a>'+navSection("Espacio de trabajo","layers",[...workNav,...(Portal.canCross?[["control-pagos","Control de pagos","sheet"]]:[])])+navSection("Administración","shield",adminNav)+navItem("configuracion","Configuración","settings"));
if(!Portal.chat)sc.querySelector('[data-nav="mensajes"]')?.remove();
for(const folder of sc.querySelectorAll(".nav-folder"))folder.addEventListener("toggle",()=>{if(folder.open)for(const other of sc.querySelectorAll(".nav-folder[open]"))if(other!==folder)other.open=false;});
$(".brand").href="#inicio";

}else{
document.querySelector('[data-nav="usuarios"]').hidden=!Portal.canManage;
document.querySelector('[data-nav="cruce"]').hidden=!Portal.canCross;


if(Portal.canExport){
  document.querySelector('[data-nav="cruce"]').insertAdjacentHTML("afterend",'<a class="nav-link" href="#duplicados" data-nav="duplicados">'+ic("filter")+'Quitar duplicados</a>');
}
$(".brand").href=navHash(Portal.start);
}
$(".skip").addEventListener("click",event=>{event.preventDefault();$("#main").focus();$("#main").scrollIntoView();});
const titles={"tabla-dinamica":"Tabla dinámica","guia-facturacion":"Guía de facturación",mensajes:"Mensajes",ayuda:"Centro de ayuda",...(typeof Workspace!=="undefined"?Workspace.sections:{}),cruce:"Cruce de bases",duplicados:"Quitar duplicados",usuarios:"Usuarios y permisos"};
const exportAction=action=>/^(?:export|xlsx|csv|rawExport|groupExport[01])$/.test(action);
function actionAllowed(action) {
  if(action.startsWith("dedup"))return Portal.canExport;
  if(exportAction(action))return Portal.canExport;
  if(/^(?:preview|config$|run$|apply$|filter-|detail|add-|remove-|res(?:Prev|Next)|base(?:Prev|Next))/.test(action))return Portal.canCross;
  if(action.startsWith("user-"))return Portal.canManage;
  return true;
}
const btn=(action,label,icon,cls="btn",disabled=false)=>actionAllowed(action)?'<button class="'+cls+'" data-do="'+action+'" '+(disabled?"disabled":"")+'>'+ic(icon)+esc(label)+'</button>':"";
const options=(values,sel)=>values.map(([v,t])=>'<option value="'+esc(v)+'" '+(String(v)===String(sel)?"selected":"")+'>'+esc(t)+'</option>').join("");
const cols=(b,sel)=>options((b?.headers||[]).map((h,i)=>[i,h]),sel);
const table=(headers,rows)=>'<div class="tbl-wrap"><table class="tbl"><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
function modal(title,body,actions=""){const d=$("#modal");$("#modal-body").innerHTML='<header class="dialog-head"><h2 id="dialog-title">'+esc(title)+'</h2>'+btn("close","","close","icon-btn").replace("<button",'<button aria-label="Cerrar"')+'</header><div class="dialog-content">'+body+'</div>'+(actions?'<footer class="dialog-actions">'+actions+'</footer>':"");if(!d.open)d.showModal();}
function notify(s){const t=$("#toast");t.textContent=s;t.hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.hidden=true,4500);}
const sample=()=>bases.some(b=>b?.demo);
function art(){return '<div class="hero-art" aria-hidden="true"><div class="art-orbit"></div>'+["a","b"].map((x,i)=>'<div class="art-card art-'+x+'"><div class="art-head">'+ic("sheet")+'Base '+(i+1)+'</div><div class="art-lines">'+'<i></i>'.repeat(12)+'</div></div>').join("")+'<span class="art-check">'+ic("check")+'</span></div>';}
function uploadZone(id,label="Seleccionar archivo",multiple=false,attrs=""){
 return '<label class="upload-zone" data-file-zone>'+ic("upload")+'<strong>'+esc(label)+'</strong><span>Arrastra o haz clic para seleccionar</span><small>Excel (.xlsx), CSV, TSV o TXT</small><input class="upload-native" id="'+id+'" type="file" accept=".xlsx,.csv,.tsv,.txt" '+(multiple?"multiple ":"")+attrs+' aria-label="'+esc(label)+'"></label>';
}
const fileDate=ts=>ts?new Date(ts).toLocaleString("es-CO",{timeZone:"America/Bogota"}):"—";
const fileBadge=(label,good=false)=>'<span class="file-status '+(good?"ready":"")+'">'+esc(label)+'</span>';
function fileAction(action,label,icon,disabled=false){return actionAllowed(action)?'<button type="button" class="icon-btn file-action" data-do="'+action+'" title="'+esc(label)+'" aria-label="'+esc(label)+'" '+(disabled?"disabled":"")+'>'+ic(icon)+'</button>':"";}
function cards(){
 const suggested=sample()?0:Math.max(0,bases.findIndex(b=>!b));
 return '<div class="upload-panel panel"><div class="upload-config"><label class="field">Cargar en<select id="upload-target">'+options([[0,"Base 1"],[1,"Base 2"]],suggested)+'</select></label></div><button type="button" class="upload-zone" data-do="uploadSelected" data-drop-selected>'+ic("upload")+'<strong>Seleccionar archivo</strong><span>Arrastra o haz clic para seleccionar</span><small>Excel (.xlsx), CSV, TSV o TXT</small></button></div><div class="upload-panel panel"><div class="section-heading"><h2>Archivos cargados</h2><small>'+bases.filter(Boolean).length+' de 2 bases</small></div><div class="tbl-wrap upload-table"><table class="tbl"><thead><tr><th>Base</th><th>Archivo</th><th>Fecha de carga</th><th>Registros</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+bases.map((b,i)=>'<tr data-drop="'+i+'"><td>Base '+(i+1)+'</td><td class="file-name-cell"><strong>'+esc(b?.name||"Sin archivo")+'</strong><small>'+esc(b?.sheet||"")+'</small></td><td>'+fileDate(b?.loadedAt)+'</td><td>'+(b?b.rows.length.toLocaleString("es-CO"):"—")+'</td><td>'+fileBadge(b?.demo?"Ejemplo":b?"Cargado":"Pendiente",!!b&&!b.demo)+'</td><td><div class="file-actions">'+fileAction("upload"+i,b?"Cambiar archivo":"Cargar archivo","upload")+fileAction("preview"+i,"Vista previa","eye",!b)+(Portal.canExport?fileAction("downloadBase"+i,"Descargar Excel","download",!b):"")+fileAction("removeBase"+i,"Retirar del espacio de trabajo","trash",!b)+'</div></td></tr>').join("")+'</tbody></table></div><p class="file-note">Los originales se conservan en el archivo privado cuando está habilitado. Las selecciones y resultados de trabajo son temporales.</p></div>';
}
function renderHelp(){
 const sections=[["Cargar archivos","Selecciona una base vacía, arrastra o elige un archivo XLSX, CSV, TSV o TXT. Revisa hoja y encabezados antes de importar. No se cargan ejemplos. Los originales guardados están en el archivo compartido, si el servidor lo tiene habilitado."]];
 sections.push(["Mensajes","Busca un compañero activo y selecciona su nombre. Puedes enviar texto, adjuntar un archivo de hasta 10 MB o grabar una nota de voz de hasta tres minutos. Detén la grabación y revisa el audio antes de enviarlo. Evita compartir información de pacientes."],["Pendientes y recordatorios","En Pendientes puedes crear, editar y completar tareas. Los avisos se muestran dentro del portal solo el día del recordatorio, según la hora de Colombia. Las tareas vencidas continúan en Pendientes."]);
 if(Portal.canCross)sections.push(["CRUCE DE BASES","Comienza con dos bases y pulsa Añadir Base para comparar hasta ocho. Elige las columnas de identificación y comparación, ejecuta el cruce y revisa coincidencias, ausencias y diferencias."],["Herramientas de Excel","Carga tus archivos, elige las columnas y operaciones de limpieza o validación. Comprueba la vista previa antes de exportar."],["Control de pagos","Registra factura, fecha, valor, deducciones y fecha de pago según tu permiso. Eliminar marca la descripción con ⟦Papelera⟧ y mueve la factura a Papelera y reserva su número. Para recuperarla selecciona Papelera y pulsa Restaurar. Consulta el listado, filtra por estado y actualiza para ver los registros disponibles."],["Historial de actividades","Revisa las actividades según tu permiso."]);
 if(Portal.canExport&&Portal.crossAllowed)sections.push(["Tabla dinámica","Selecciona el libro de especialistas con los datos de 2026 en Particular, Póliza, PAC y Unisalud. La página actualiza las cuatro tablas, muestra los totales por mes y permite descargar una copia del libro completo."]);
 if(Portal.canExport)sections.push(["Quitar duplicados y exportar","Elige la clave y qué registro conservar. Revisa las filas retiradas, confirma y descarga una copia. Puedes deshacer la limpieza en la sesión."]);
 if(Portal.canManage)sections.push(["Usuarios y permisos","Administra las cuentas de acuerdo con tu nivel. No compartas credenciales. Los usuarios solo acceden a las funciones autorizadas."]);

 $("#page").innerHTML='<section class="hero"><div class="hero-copy"><h1>Centro de ayuda</h1><p>Aprende a utilizar las funciones disponibles para tu nivel, sin cargar datos de ejemplo.</p></div></section><section class="section panel form-card"><div class="guide-list">'+sections.map(([title,body])=>'<details class="work-fold"><summary>'+esc(title)+'</summary><p class="body-copy">'+esc(body)+'</p></details>').join("")+'</div></section>';
}
function render(){
 const v=view(),module=moduleFor(v),heading=module?.title||titles[v];$("#crumb").textContent=heading;document.querySelectorAll("[data-nav]").forEach(a=>{if(a.dataset.nav===(module?.id||v))a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});
 document.querySelectorAll(".nav-folder").forEach(folder=>{const current=!!folder.querySelector("[aria-current=page]");folder.classList.toggle("has-current",current);if(current)folder.open=true;else if(v==="inicio")folder.open=false;});
 Mensajes.leave();
 if(v==="mensajes"){Mensajes.render($("#page"));return;}
 if(v==="ayuda"){renderHelp();return;}
 if(v==="tabla-dinamica"){TablaDinamica.render($("#page"));return;}
 if(v==="guia-facturacion"){GuiaFacturacion.render($("#page"));return;}
 if(typeof Workspace!=="undefined"&&Workspace.allowed(v)){ $("#page").innerHTML='<section class="hero"><div class="hero-copy"><h1>'+esc(heading)+'</h1><p>Gestión de cuentas médicas</p></div></section>'+moduleTabs(v)+'<div id="work"></div>';Workspace.render($("#work"),v);return;}
 const desc={asistencia:"Cruza las marcas de hipertensión y diabetes con las atenciones para revisar la asistencia a citas.",multicruce:"Compara hasta ocho archivos por documento, factura y campos seleccionados.",cruce:"Compara dos archivos o pulsa Añadir Base para cruzar hasta ocho.",duplicados:"Depura los pacientes repetidos de una base, revisa las filas y conserva un registro por clave seleccionada.",usuarios:"Crea cuentas para tu equipo y asigna los permisos según sus funciones."};
 $("#page").innerHTML='<section class="hero"><div class="hero-copy">'+(v!=="usuarios" && v!=="multicruce" && v!=="asistencia" && sample()?'<span class="demo-tag">'+ic("flask")+'Datos de ejemplo</span>':'')+'<h1>'+esc(heading)+'</h1><p>'+desc[v]+'</p></div>'+art()+'</section>'+moduleTabs(v)+'<div id="work"></div>';
 if(v==="usuarios"){Users.render();return;}
 if(v==="asistencia"){Asistencia.render($("#work"));return;}
 if(v==="cruce"&&Multi.expanded()){Multi.render($("#work"));return;}

 $("#work").innerHTML='<section class="section"><div class="section-heading" style="flex-wrap:wrap;gap:12px"><h2>Bases de datos</h2>'+ (v==="cruce"?'<div class="actions" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn" id="more-base">Añadir Base</button>'+btn("config","Configurar cruce","settings","btn",!bases.every(Boolean))+'</div>':btn("clear","Vaciar sesión","trash"))+'</div>'+cards()+'</section>';
 if(v==="cruce")$("#more-base").onclick=()=>Multi.expand(bases,cfg,()=>{bases=[null,null];reset();render();});
 if(Portal.canCross)Archive.mount($("#work"),file=>pick(file,Number($("#upload-target").value)));
 if(v==="duplicados"){$("#work").insertAdjacentHTML("beforeend",'<div class="note">'+ic("info")+'Selecciona o carga una base y pulsa Quitar duplicados. Puedes conservar el primer o último registro, deshacer la limpieza y exportar el resultado.</div>');baseTable();return;}
 $("#work").insertAdjacentHTML("beforeend",'<div class="run-row"><span class="key-hint">'+ic("key")+'<span>'+(cfg.keys.length?'Clave de cruce · '+esc(cfg.keys.map(p=>bases[0].headers[p.a]).join(" + ")):"Selecciona tus bases y sus columnas de identificación.")+'</span></span>'+btn("run","Ejecutar cruce","play","btn primary",!bases.every(Boolean))+'</div><section class="section"><div class="section-heading"><h2>Resultados del cruce</h2>'+btn("export","Exportar","download","btn",!groups)+'</div><div id="result"></div></section>');
 if(!groups){$("#result").innerHTML='<div class="panel empty">Carga las dos bases, configura la clave y ejecuta el cruce.</div>';return;}
 const c=E.counts(groups);
 $("#result").innerHTML='<div class="summary">'+[["both","En ambas bases","intersect","violet"],["onlyA","Solo en base 1","side1","blue"],["onlyB","Solo en base 2","side2","green"],["different","Con diferencias","alert","gold"]].map(([k,l,i,t])=>'<button class="metric '+t+(filter===k?" active":"")+'" data-do="filter-'+k+'"><span class="metric-mark">'+ic(i)+'</span><strong class="metric-value">'+c[k]+'</strong><span class="metric-name">'+l+'</span></button>').join("")+'</div>'+(c.review?'<div class="note warn">'+ic("alert")+'<button class="inline" data-do="filter-attention">Revisar '+c.review+' resultados con claves o campos pendientes</button></div>':'')+'<div class="panel table-panel"><div class="table-tools"><label class="searchbox">'+ic("search")+'<input id="q" class="input" aria-label="Buscar en resultados" placeholder="Buscar por documento o valor" value="'+esc(query)+'"></label><select id="filter" class="select-small" aria-label="Filtrar resultados">'+options([["all","Todos los resultados"],["both","En ambas bases"],["onlyA","Solo en base 1"],["onlyB","Solo en base 2"],["different","Con diferencias"],["equal","Coincide"],["attention","Por revisar"]],filter)+'</select></div><div id="rows"></div></div>';results();
}
function results(){const q=E.fold(query);visible=groups.filter(g=>E.isVisible(g,filter)&&(!q||g.rows.some((rr,s)=>rr.some(i=>bases[s].rows[i].v.some(x=>E.fold(x).includes(q))))));const items=visible.slice(page*20,page*20+20);$("#rows").innerHTML=items.length?'<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Clave de cruce</th><th>Base 1</th><th>Base 2</th><th>Resultado</th><th>Detalle</th></tr></thead><tbody>'+items.map((g,j)=>'<tr><td class="mono">'+esc(g.key.join(" / ")||"Sin clave")+'</td>'+g.rows.map(r=>'<td>'+(r.length?'<span class="presence">'+ic("check")+'Presente'+(r.length>1?' ('+r.length+')':'')+'</span>':'<span class="dash">Ausente</span>')+'</td>').join("")+'<td><span class="state-pill '+g.status+'">'+esc(E.labels[g.status])+'</span>'+g.checks.map((s,i)=>s==="different"?'<small class="detail">'+esc(bases[0].headers[cfg.fields[i].a])+': '+esc(bases[0].rows[g.rows[0][0]].v[cfg.fields[i].a])+' ≠ '+esc(bases[1].rows[g.rows[1][0]].v[cfg.fields[i].b])+'</small>':"").join("")+'</td><td>'+btn("detail"+(page*20+j),"Ver","eye","base-act")+'</td></tr>').join("")+'</tbody></table></div>'+pager(page,visible.length,"res"):'<p class="empty">Ningún resultado coincide con la búsqueda.</p>';}
function pager(n,total,id){return '<div class="page-bar"><span>'+Math.min(n*20+1,total)+'–'+Math.min((n+1)*20,total)+' de '+total+'</span><div class="page-buttons">'+btn(id+"Prev","Anterior","left","btn",!n)+btn(id+"Next","Siguiente","right","btn",(n+1)*20>=total)+'</div></div>';}
function raw(b,rows){return table(["Fila",...b.headers],rows.map(r=>[r.n,...Array.from({length:b.headers.length},(_,i)=>r.v[i]??"")]));}
function resetRaw(side) {
  basePage = 0;
  rawMode = "all";
  rawRows = [];
  rawColumn = Math.max(0, bases[side]?.headers.findIndex(h => E.family(h) === "#0") ?? 0);
}
function baseTable() {
  const b = bases[baseSide];
  const selectors = btn("preview0","Base 1","sheet") + btn("preview1","Base 2","sheet");
  let body = '<p class="empty">Carga un archivo en esta base.</p>';
  if (b) {
    rawRows = E.auditRows(b, rawColumn, rawMode);
    const modes = [["all","Todos los registros"],["duplicate","Valores repetidos"],["missing","Valores vacíos"]];
    body = '<div class="lookup-header"><h3>' + esc(b.name) + '</h3>' +
      '<div class="actions">' + (view()==="duplicados"?btn("dedupOpen","Quitar duplicados","filter","btn primary",!b.rows.length) + (dedupBackups.has(b)?btn("dedupUndo","Deshacer limpieza","left")+btn("dedupRemoved","Descargar filas retiradas","download"):""):"") + downloadAction("rawExport","Exportar filas","download","btn",!rawRows.length) + '</div>' +
      '</div><div class="table-tools"><label class="field">Columna que se revisa<select id="rawColumn">' +
      cols(b, rawColumn) + '</select></label><label class="field">Mostrar<select id="rawMode">' +
      options(modes,rawMode) + '</select></label></div>' +
      (rawRows.length ? raw(b, rawRows.slice(basePage*20,basePage*20+20)) + pager(basePage,rawRows.length,"base") :
      '<p class="empty">Ningún registro cumple este filtro.</p>');
  }
  $("#work").insertAdjacentHTML("beforeend", '<section class="section"><div class="section-heading"><h2>Registros de la base</h2>' +
    '<div class="actions">' + selectors + '</div></div><div class="panel" id="baseview">' + body + '</div></section>');
}
function dedupDialog(plan){
  const b=plan.base;
  const extra=sel=>options([["","No combinar"],...b.headers.map((h,i)=>[i,h])],sel);
  let result="",valid=false;
  try{
    if(plan.doc==="")throw Error("Selecciona la columna del documento.");
    const columns=[plan.doc,plan.type,plan.extra].filter(v=>v!=="").map(Number);
    const r=deduplicateRecords(b,columns,plan.keep==="complete"?"complete":plan.keep==="last");
    valid=r.removed.length>0;
    result='<div class="note">'+esc(b.rows.length.toLocaleString("es-CO"))+' registros originales · '+esc(r.kept.length.toLocaleString("es-CO"))+' se conservan · '+esc(r.removed.length.toLocaleString("es-CO"))+' se retiran.</div>'+
      (r.missing?'<p class="body-copy">'+r.missing+' filas con alguna clave vacía se conservan para revisión.</p>':'')+
      (valid?'<h3 class="group-title">Filas que se retirarán (primeras 20)</h3>'+raw(b,r.removed.slice(0,20)):'<p>No hay duplicados con esta combinación de columnas.</p>');
  }catch(e){result='<p class="note error">'+esc(e.message)+'</p>';}
  modal("Eliminar duplicados · Base "+(plan.side+1),
    '<p class="body-copy">'+esc(b.name)+'</p><div class="note warn">'+ic("alert")+'Un mismo paciente puede tener varias facturas o atenciones válidas. Si necesitas conservarlas, combina el documento con la factura u otro identificador. El archivo original no cambia.</div>'+
    '<div class="form-grid"><label class="field">Documento del paciente<select id="dedupDoc">'+options([["","Seleccionar columna"],...b.headers.map((h,i)=>[i,h])],plan.doc)+'</select></label>'+
    '<label class="field">Tipo de documento (opcional)<select id="dedupType">'+extra(plan.type)+'</select></label>'+
    '<label class="field">Otra clave (ej. factura, opcional)<select id="dedupExtra">'+extra(plan.extra)+'</select></label>'+
    '<label class="field">Registro que se conserva<select id="dedupKeep">'+options([["first","Primera aparición"],["last","Última aparición"],["complete","Registro más completo"]],plan.keep)+'</select></label></div>'+result,
    btn("close","Cancelar","close")+btn("dedupApply","Quitar duplicados de esta base","check","btn primary",!valid));
}
function refreshAfterDedup(){
  groups=null;visible=[];query="";filter="all";page=0;resetRaw(baseSide);render();
}
function downloadAction(action,label,icon,cls="btn",disabled=false) {
  if (!Portal.canExport) return "";
  if (disabled) return btn(action,label,icon,cls,true);
  return '<a href="#descarga" download data-do="'+action+'" class="'+cls+'">'+ic(icon)+esc(label)+'</a>';
}
function prepareDownload(link, blob, filename) {
  const url=URL.createObjectURL(blob);
  link.href=url;
  link.download=filename;
  setTimeout(()=>URL.revokeObjectURL(url),120000);
}
function exportOriginal(b,records,name) {
  function* output() {
    yield ["Fila de origen",...b.headers];
    for (const record of records) yield [String(record.n),...b.headers.map((_,i)=>record.v[i]??"")];
  }
  modal("Descargar filas",'<p>El archivo de Excel contiene '+records.length+' registros de la base seleccionada.</p>','<a id="authorized-download" class="btn primary" download>'+ic("download")+'Descargar Excel</a>');
  prepareDownload($("#authorized-download"),F.xlsxReport(output()),name+".xlsx");
}


let pickColumns;
function config(){const pair=(p,k,i)=>'<div class="pair '+(k==="fields"?"has-mode":"")+'">'+["a","b"].map((s,n)=>'<label class="field">Base '+(n+1)+'<select data-p="'+k+' '+i+' '+s+'">'+cols(bases[n],p[s])+'</select></label>').join("")+(k==="fields"?'<label class="field">Comparación<select data-p="fields '+i+' mode">'+options(Object.entries(E.modeLabels),p.mode)+'</select></label>':'')+btn("remove-"+k+"-"+i,"","trash","icon-btn").replace("<button",'<button aria-label="Quitar par"')+'</div>';modal("Configurar cruce",'<p class="body-copy">Relaciona las columnas de los dos archivos. Puedes combinar documento y factura para distinguir varias cuentas de un paciente.</p>'+[["keys","Clave de cruce"],["fields","Campos que se comparan"]].map(([k,l])=>'<section class="subsection"><h3>'+l+'</h3>'+draft[k].map((p,i)=>pair(p,k,i)).join("")+btn("add-"+k,"Añadir par","plus","quiet-btn")+'</section>').join("")+'<div id="cfgerror" role="alert"></div>',btn("close","Cancelar","close")+btn("apply","Aplicar y cruzar","merge","btn primary"));
 Datos.configTools($("#modal .dialog-content"),bases,()=>{E.checkConfig(bases,draft);return draft;},v=>{E.checkConfig(bases,v);draft=v;config();},draft.clean,v=>draft.clean=v);
}
let importSeq=0;
async function pick(file,s){const seq=++importSeq;try{const book=await F.openFile(file);if(seq!==importSeq)return;pending={s,name:file.name,book,index:0,sep:"",header:1};await importPreview();}catch(e){notify(e.message);}}
async function importPreview(){const p=pending,rev=p.rev=(p.rev||0)+1;try{const m=await p.book.sheet(p.index,p.sep);if(p!==pending||rev!==p.rev)return;p.matrix=m;importDialog();}catch(e){if(p===pending&&rev===p.rev){p.matrix=[];importDialog(e.message);}}}
function importDialog(error=""){const p=pending;if(!p)return;modal("Importar en base "+(p.s+1),'<p class="body-copy">'+esc(p.name)+'</p><div class="form-grid">'+(p.book.type==="xlsx"?'<label class="field">Hoja<select id="sheet">'+options(p.book.sheets.map((s,i)=>[i,s]),p.index)+'</select></label>':'<label class="field">Separador<select id="sep">'+options([["","Automático"],[";","Punto y coma"],[",","Coma"],["\t","Tabulación"],["|","Barra vertical"]],p.sep)+'</select></label>')+'<label class="field">Fila de encabezados<input type="number" id="headerrow" min="1" class="input" value="'+p.header+'"></label></div>'+(error?'<p class="note error">'+esc(error)+'</p>':'')+(Portal.canCross&&p.matrix.length?table(["Fila","Vista previa"],Array.from({length:Math.min(5,Math.max(0,p.matrix.length-p.header+1))},(_,j)=>[p.header+j,(p.matrix[p.header-1+j]||[]).slice(0,8).join("  ·  ")])):'')+(p.matrix.formulas?'<div class="note warn">Hay fórmulas sin valor guardado. Recalcula y guarda el libro en Excel para incluir sus resultados.</div>':'')+(sample()?'<div class="note">'+ic("info")+'Al importar tu primer archivo se retiran ambas bases de ejemplo.</div>':''),btn("close","Cancelar","close")+btn("import","Usar esta base","check","btn primary",!p.matrix.length));}
function reset(){if(view()==="duplicados"&&!bases[baseSide]&&bases[1-baseSide])baseSide=1-baseSide;groups=null;query="";filter="all";page=0;resetRaw(baseSide);cfg=Portal.canCross?E.suggest(bases):{keys:[],fields:[]};}
async function run(){try{const root=$("#work"),result=await Datos.calculate("pair",bases,cfg);if(!root.isConnected)return;groups=result;query="";filter="all";page=0;render();Workspace.record("Cruce",groups.length);notify("Cruce completado · "+groups.length+" resultados.");}catch(e){notify(e.message);}}
document.addEventListener("click",async ev=>{const b=ev.target.closest("[data-do]");if(!b)return;const a=b.dataset.do;
 if(!actionAllowed(a)){ev.preventDefault();return;}
 if(a.startsWith("user-delete-")){Users.remove(a.slice(12));return;}
 if(a==="user-new"||a.startsWith("user-edit-")){Users.edit(a==="user-new"?"":a.slice(10));return;}
 if(["run","config","apply"].includes(a) && !await Portal.authorize("cruce"))return;
 if(["export","csv","xlsx","dedupRemoved"].includes(a)){ev.preventDefault();if(!await Portal.authorize("exportacion"))return;}
 if(a==="close"){$("#modal").close();return;}
 if(a==="guide"){location.hash="#ayuda";return;}
 if(a==="uploadSelected"){target=Number($("#upload-target").value);$("#upload-file").value="";$("#upload-file").click();return;}
 if(a.startsWith("removeBase")){const i=Number(a.slice(-1));if(!bases[i]||!confirm("¿Retirar esta base y sus resultados?"))return;bases[i]=null;reset();render();return;}
 if(a.startsWith("downloadBase")){const i=Number(a.slice(-1)),b=bases[i];if(!b||!Portal.canExport||!await Portal.authorize("exportacion")||bases[i]!==b)return;exportOriginal(b,b.rows,"Base_"+(i+1));return;}
 if(a.startsWith("upload")){target=+a.slice(-1);$("#upload-file").value="";$("#upload-file").click();return;}
 if(a.startsWith("preview")){baseSide=+a.slice(-1);resetRaw(baseSide);if(view()==="duplicados")render();else if(bases[baseSide])modal("Vista previa · "+bases[baseSide].name,raw(bases[baseSide],bases[baseSide].rows.slice(0,20)));return;}
 if(a==="config"||(a==="run"&&!cfg.keys.length)){draft=structuredClone(cfg);config();return;}
 if(a.startsWith("add-")){const k=a.split("-")[1],first=(s,side)=>Math.max(0,bases[side].headers.findIndex((_,n)=>!draft[k].some(p=>p[s]===n)));draft[k].push({a:first("a",0),b:first("b",1),...(k==="fields"?{mode:"text"}:{})});config();return;}
 if(a.startsWith("remove-")){const [,k,i]=a.split("-");draft[k].splice(+i,1);config();return;}
 if(a==="apply"){try{E.checkConfig(bases,draft);cfg=draft;run();}catch(e){$("#cfgerror").textContent=e.message;}return;}
 if(a==="run"){run();return;}
 if(a==="import"){try{const p=pending;const base=E.makeBase(p.matrix,p.name,+$("#headerrow").value,p.book.sheets[p.index]||"");if(sample())bases=[null,null];base.loadedAt=Date.now();bases[p.s]=base;reset();$("#modal").close();render();if(typeof Workspace!=="undefined")Workspace.record("Carga de base",base.rows.length);notify("Base "+(p.s+1)+" cargada.");}catch(e){importDialog(e.message);}return;}
 if(a.startsWith("filter-")){const k=a.slice(7);filter=filter===k?"all":k;page=0;render();return;}
 if(a.startsWith("detail")){const g=visible[+a.slice(6)];const paired=g.rows.every(r=>r.length===1);modal("Detalle · "+(g.key.join(" / ")||"Sin clave"),'<p class="body-copy">'+esc(E.labels[g.status])+'</p>'+(paired&&cfg.fields.length?table(["Campo","Base 1","Base 2","Verificación"],cfg.fields.map((p,i)=>[bases[0].headers[p.a],bases[0].rows[g.rows[0][0]].v[p.a],bases[1].rows[g.rows[1][0]].v[p.b],E.fieldLabels[g.checks[i]]])):'')+g.rows.map((r,i)=>r.length?'<h3 class="group-title">Base '+(i+1)+' · '+r.length+' registros</h3>'+raw(bases[i],r.slice(0,25).map(n=>bases[i].rows[n]))+(r.length>25?'<p>Vista previa de 25 filas. La exportación incluye todas.</p>':''):'').join(""));return;}
 if(a==="dedupOpen"){
   const side=baseSide,base=bases[side];
   if(!base||!await Portal.authorize("exportacion")||bases[side]!==base||view()!=="duplicados"||baseSide!==side)return;
   const detect=family=>{const i=base.headers.findIndex(h=>E.family(h)===family);return i<0?"":String(i);};
   dedupPlan={side,base,doc:detect("#0"),type:detect("#6"),extra:"",keep:"first"};
   dedupDialog(dedupPlan);return;
 }
 if(a==="dedupApply"){
   const p=dedupPlan;
   if(!p||!await Portal.authorize("exportacion")||dedupPlan!==p||!$("#modal").open||bases[p.side]!==p.base||view()!=="duplicados"||baseSide!==p.side)return;
   try{
     if(p.doc==="")throw Error("Selecciona la columna del documento.");
     const r=deduplicateRecords(p.base,[p.doc,p.type,p.extra].filter(v=>v!=="").map(Number),p.keep==="complete"?"complete":p.keep==="last");
     if(!r.removed.length)return;
     const clean={...p.base,rows:r.kept};
     dedupBackups.set(clean,p.base);bases[p.side]=clean;dedupPlan=null;$("#modal").close();refreshAfterDedup();
     if(typeof Workspace!=="undefined")Workspace.record("Quitar duplicados",r.removed.length);notify(r.removed.length+" filas duplicadas retiradas. "+r.kept.length+" registros conservados.");
   }catch(e){notify(e.message);}
   return;
 }
 if(a==="dedupRemoved"){const current=bases[baseSide],original=dedupBackups.get(current);if(!original||!Portal.canExport)return;const kept=new Set(current.rows),removed=original.rows.filter(row=>!kept.has(row));exportOriginal(original,removed,"Duplicados_retirados");Workspace.record("Exportación",removed.length);return;}
 if(a==="dedupUndo"){
   const side=baseSide,base=bases[side],backup=dedupBackups.get(base);
   if(!backup||!await Portal.authorize("exportacion")||bases[side]!==base||view()!=="duplicados"||baseSide!==side)return;
   bases[side]=backup;refreshAfterDedup();if(typeof Workspace!=="undefined")Workspace.record("Deshacer duplicados");notify("Limpieza deshecha. Registros restaurados.");return;
 }
 if(a==="clear"){modal("¿Vaciar la sesión?","Se retirarán las dos bases y el resultado actual de esta pestaña.",btn("close","Cancelar","close")+btn("confirmClear","Vaciar sesión","trash","btn danger"));return;}
 if(a==="confirmClear"){bases=[null,null];reset();$("#modal").close();render();return;}
 if(a==="rawExport" || a.startsWith("groupExport")){
   ev.preventDefault();
   if(!await Portal.authorize("exportacion"))return;
   try {
     if(a==="rawExport")exportOriginal(bases[baseSide],rawRows,"Registros_base_"+(baseSide+1));
     else {
       const side=Number(a.slice(-1)),base=bases[side];
       const data=visible.flatMap(g=>g.rows[side].map(i=>base.rows[i]));
       exportOriginal(base,data,"Registros_filtrados_base_"+(side+1));
     }
   } catch(e){ev.preventDefault();notify(e.message);}
   return;
 }
 if(a==="export"){modal("Exportar resultados",'<p>'+visible.length+' resultados según los filtros actuales. El informe incluye filas de origen y valores de cada campo en ambas bases.</p><section class="subsection"><h3>Registros originales del filtro</h3><div class="actions">'+[0,1].map(s=>downloadAction('groupExport'+s,'Filas de la base '+(s+1),'sheet','btn',!visible.some(g=>g.rows[s].length))).join('')+'</div></section>',downloadAction("csv","Descargar CSV","download")+downloadAction("xlsx","Descargar Excel","download","btn primary"));pickColumns=Datos.picker($("#modal .dialog-content"),E.reportRows([],bases,cfg).next().value);return;}
 if(a==="csv"||a==="xlsx"){try{const rows=pickColumns(E.reportRows(visible,bases,cfg)),blob=a==="csv"?F.csvReport(rows):F.xlsxReport(rows);Gestion.download(blob,"Cruce_cuentas_medicas."+a);Workspace.record("Exportación",visible.length);}catch(e){ev.preventDefault();notify(e.message);}return;}
 const m=a.match(/^(res|base)(Prev|Next)$/);if(m){const d=m[2]==="Next"?1:-1;if(m[1]==="res"){page+=d;results();}else if(m[1]==="base"){basePage+=d;render();}}
});
document.addEventListener("input",e=>{if(e.target.id==="q"){query=e.target.value;page=0;results();}});
document.addEventListener("change",e=>{const t=e.target;if(dedupPlan&&["dedupDoc","dedupType","dedupExtra","dedupKeep"].includes(t.id)){const k={dedupDoc:"doc",dedupType:"type",dedupExtra:"extra",dedupKeep:"keep"}[t.id];dedupPlan[k]=t.value;dedupDialog(dedupPlan);return;}if(t.id==="rawColumn"||t.id==="rawMode"){if(t.id==="rawColumn")rawColumn=+t.value;else rawMode=t.value;basePage=0;render();return;}if(t.id==="upload-file"&&t.files[0])pick(t.files[0],target);if(t.id==="filter"){filter=t.value;page=0;render();}if(t.dataset.p){const [k,i,s]=t.dataset.p.split(" ");draft[k][i][s]=s==="mode"?t.value:+t.value;}if(t.id==="sheet"||t.id==="sep"){if(t.id==="sheet")pending.index=+t.value;else pending.sep=t.value;pending.header=1;importPreview();}if(t.id==="headerrow"){pending.header=Math.max(1,Math.floor(+t.value)||1);importDialog();}});

document.addEventListener("dragover",e=>{const zone=e.target.closest("[data-drop],[data-drop-selected],[data-file-zone]");if(zone){e.preventDefault();zone.classList.add("drag");}});
document.addEventListener("dragleave",e=>{const zone=e.target.closest("[data-drop],[data-drop-selected],[data-file-zone]");if(zone&&!zone.contains(e.relatedTarget))zone.classList.remove("drag");});
document.addEventListener("drop",e=>{const zone=e.target.closest("[data-drop],[data-drop-selected],[data-file-zone]");if(!zone)return;e.preventDefault();zone.classList.remove("drag");const files=e.dataTransfer.files;if(!files.length)return;if(zone.hasAttribute("data-file-zone")){const input=zone.querySelector('input[type="file"]');if(!input||input.disabled)return;try{const transfer=new DataTransfer();for(const file of Array.from(files).slice(0,input.multiple?files.length:1))transfer.items.add(file);input.files=transfer.files;input.dispatchEvent(new Event("change",{bubbles:true}));}catch{notify("Selecciona el archivo mediante el botón de carga.");}return;}if(files.length>1)notify("Se cargará el primer archivo en la base seleccionada.");pick(files[0],zone.hasAttribute("data-drop-selected")?Number($("#upload-target").value):Number(zone.dataset.drop));});
function menu(open){$("#sidebar").classList.toggle("open",open);$("#scrim").hidden=!open;$("#menu").setAttribute("aria-expanded",String(open));}
$("#menu").onclick=()=>menu($("#scrim").hidden);$("#scrim").onclick=()=>menu(false);$("#sidebar").onclick=e=>{if(e.target.closest("a,button"))menu(false);};$("#modal").addEventListener("close",()=>{if(!$("#modal").open)$("#modal-body").replaceChildren();pending=null;dedupPlan=null;importSeq++;});window.addEventListener("hashchange",()=>{menu(false);if(view()==="duplicados"){if(!bases[baseSide]&&bases[1-baseSide])baseSide=1-baseSide;resetRaw(baseSide);}render();window.scrollTo(0,0);});render();
