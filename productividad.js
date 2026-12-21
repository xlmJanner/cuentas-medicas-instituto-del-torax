"use strict";
/* No se guardan filas ni resultados en el almacenamiento del navegador. */
const Productivity=(()=>{
 const api=(path,method="GET",body)=>Portal.request(path,{method,...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
 const panel=(title,html)=>'<section class="section panel form-card"><h2>'+esc(title)+'</h2>'+html+'</section>';
 const note=s=>'<p class="note">'+esc(s)+'</p>';
 const btn=(id,label)=>'<button type="button" class="btn" id="'+id+'">'+esc(label)+'</button>';
 const q=(root,id)=>root.querySelector("#"+id);
 const kinds={recuperacion_factor:"Recuperación de acceso",seguridad:"Seguridad",permisos:"Permisos",ingreso_fallido:"Ingreso fallido",soporte_carga:"Soporte adjuntado",soporte_descarga:"Soporte descargado",soporte_eliminado:"Soporte eliminado",soporte_restaurado:"Soporte restaurado",pago_eliminado:"Factura eliminada",pago_restaurado:"Factura restaurada",pago_editado:"Factura modificada",mensaje_eliminado:"Mensaje eliminado",chat_adjunto:"Adjunto abierto",pago:"Control de pagos",sesion:"Sesión",carga:"Carga de base",cruce:"Cruce",consulta:"Consulta",duplicados:"Duplicados",excel:"Excel",exportacion:"Exportación",auditoria:"Auditoría",automatizacion:"Automatización",plantilla:"Plantilla",pendiente:"Pendiente",archivo_carga:"Archivo guardado",archivo_eliminacion:"Archivo eliminado",archivo_lectura:"Archivo abierto",usuario_creacion:"Usuario creado",usuario_clave:"Contraseña temporal asignada",usuario_edicion:"Usuario editado",usuario_eliminacion:"Usuario eliminado",perfil:"Perfil",salida:"Salida"};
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
 const when=t=>t.snooze||t.due;
 const todayOnly=(t,date)=>t.canEdit===true&&!t.done&&when(t)===date;
 const due=t=>!t.done&&when(t)<=today();
 const state=t=>t.done?"Completada":when(t)<today()?"Vencida":when(t)===today()?"Para hoy":"Pendiente"; 
 const weekTag="↻ Semanal · ";
 const weekly=t=>t.title.startsWith(weekTag);
 const days=["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
 const weekday=s=>new Date(s+"T12:00:00Z").getUTCDay();
 function plus(s,n){
  const date=new Date(s+"T12:00:00Z");date.setUTCDate(date.getUTCDate()+n);
  if(!Number.isFinite(+date)||date.getUTCFullYear()>9999)throw Error("Fecha fuera del intervalo válido.");
  return date.toISOString().slice(0,10);
 }
 const month=t=>/^↻ Mensual ([1-9]|[12]\d|3[01]) · /.exec(t.title);
 const recurring=t=>weekly(t)||!!month(t);
 const cleanTitle=t=>weekly(t)?t.title.slice(weekTag.length):t.title.slice(month(t)?.[0].length||0);
 const cycle=t=>weekly(t)?"Cada "+days[weekday(t.due)]:month(t)?"Mensual · día "+month(t)[1]:"Una sola vez";
 function nextDue(t){
  if(!month(t))return plus(t.due,7);
  const d=new Date(t.due+"T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth()+2,0);
  d.setUTCDate(Math.min(+month(t)[1],d.getUTCDate()));
  if(d.getUTCFullYear()>9999)throw Error("Fecha fuera de rango.");
  return d.toISOString().slice(0,10);
 }
 const icons={
  later:["Posponer","M12 7v5l4 2M12 3a9 9 0 1 0 .1 0"],
  docs:["Soportes","M5 3h10l4 4v14H5zM9 12h6M9 16h6"],
  "1":["Completar","M5 12l4 4L19 6"],
  "0":["Reabrir","M3 11a9 9 0 1 1 2 7M3 4v7h7"],
  edit:["Editar recordatorio","M4 16L16 4l4 4L8 20H4zM13 7l4 4"],
  stop:["Finalizar serie","M5 5h14v14H5zM9 9h6v6H9z"],
  delete:["Eliminar","M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"]
 };
 function icon(t,op){
  const [label,path]=icons[op];
  return '<button type="button" class="task-icon" data-task="'+esc(t.id)+'" data-done="'+op+'" aria-label="'+label+'" title="'+label+'"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg></button>';
 }
 const actions=(t,alert=false)=>'<span class="task-actions">'+icon(t,t.done?"0":"1")+icon(t,"edit")+(!alert&&!t.done?icon(t,"later"):"")+(!alert&&Portal.support?icon(t,"docs"):"")+(!alert&&recurring(t)&&!t.done?icon(t,"stop"):"")+(!alert?icon(t,"delete"):"")+'</span>';
 const badge=t=>'<span class="task-badge '+(t.done?"finished":due(t)?"urgent":"future")+'">'+state(t)+'</span>';
 const taskLabel=t=>esc(cleanTitle(t))+(recurring(t)?'<small class="weekly">↻ '+cycle(t)+'</small>':"");
 const serialize=fn=>navigator.locks?navigator.locks.request("torax-pendientes",fn):fn();
 async function addTask(data,repeat=false){
  const {tasks}=await Registro.request("/api/pendientes");
  const mine=tasks.filter(t=>t.canEdit!==false&&t.title.toLowerCase()===data.title.toLowerCase());
  if(mine.some(t=>t.due===data.due)){
   if(repeat)return;
   throw Error("Ya tienes esta tarea para ese día.");
  }
  if(repeat&&mine.some(t=>t.due>data.due&&(month(data)||weekday(t.due)===weekday(data.due))))return;
  if(!repeat&&month(data)&&mine.some(t=>!t.done))throw Error("Ya tienes activa esa tarea mensual.");
  if(!repeat&&weekly(data)&&mine.some(t=>!t.done&&weekday(t.due)===weekday(data.due)))throw Error("Ya tienes activa esa tarea semanal.");
  await Registro.request("/api/pendientes","POST",data);
 }
 const priority={Alta:0,Media:1,Baja:2};
 let editId=null,cache=[],version=0,alerts,view,offline=false;
 function paintTasks(){
  const date=today(),active=cache.filter(t=>todayOnly(t,date));
  if(alerts){
   const html=active.length?'<strong>Recordatorios de hoy · '+active.length+'</strong>'+active.map(t=>
    '<div class="task-reminder"><div><small>'+state(t)+' · '+esc(when(t))+' · '+esc(t.priority)+'</small><b>'+taskLabel(t)+'</b></div>'+actions(t,true)+'</div>').join(""):"";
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
   cache=result.tasks.filter(t=>t.canEdit===true).sort((a,b)=>Number(a.done)-Number(b.done)||when(a).localeCompare(when(b))||priority[a.priority]-priority[b.priority]);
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
  const t=cache.find(x=>String(x.id)===id),stop=button.dataset.done==="stop";
  if(button.dataset.done==="docs")return Gestion.documents("pendientes",t);
  if(button.dataset.done==="later"){
   modal("Posponer recordatorio",'<label class="field">Nueva fecha de aviso<input type="date" class="input" id="snooze" min="'+plus(today(),1)+'" value="'+plus(when(t)>today()?when(t):today(),1)+'"></label><small>Se conserva la fecha original de la serie.</small><button id="postpone" class="btn">Posponer</button><p id="snooze-note"></p>');
   $("#postpone").onclick=async()=>{try{const snooze=$("#snooze").value;if(snooze<=today())throw Error("Elige una fecha posterior a hoy.");await Registro.request("/api/pendientes/"+id,"PATCH",{version:t.version,snooze});$("#modal").close();await refreshTasks();}catch(err){$("#snooze-note").textContent=err.message;}};return;
  }
  if((stop||button.dataset.done==="1")&&t.steps?.some(x=>!x.done)&&!confirm("Hay subtareas sin terminar. ¿Completar igualmente?"))return;
  if(stop&&!confirm("¿Completar esta tarea sin programar la siguiente?"))return;
  if(remove&&!confirm("¿Eliminar este recordatorio?"))return;
  button.disabled=true;
  try{
   const done=stop||button.dataset.done==="1";
   await serialize(async()=>{
    if(done&&recurring(t)&&!stop&&!t.done){
     const next={title:t.title,due:nextDue(t),priority:t.priority,steps:(t.steps||[]).map(x=>({...x,done:false}))};
     await addTask(next,true);
    }
   await Registro.request("/api/pendientes/"+encodeURIComponent(id)+(remove&&t.version?"?version="+t.version:""),remove?"DELETE":"PATCH",remove?undefined:{done,version:t.version}); 
   });
   if(done&&recurring(t)&&!stop)notify("Próxima fecha programada · "+nextDue(t));
   if(remove&&typeof Mejoras!=="undefined")Mejoras.undo("Pendiente eliminado",async()=>{await Registro.request("/api/pendientes/"+id,"PATCH",{restore:true,version:t.version+1});await refreshTasks();});
   if(remove)cache=cache.filter(t=>String(t.id)!==id);
   else cache=cache.map(t=>String(t.id)===id?{...t,done}:t);
   record("Pendiente",1);
   paintTasks();
   await refreshTasks();
  }catch(err){notify(err.message);await refreshTasks();}
  finally{button.disabled=false;}
 }
 function mountTasks(){
  if(!document.querySelector("#main")||alerts)return;
  alerts=document.createElement("aside");
  alerts.id="task-alerts";
  alerts.hidden=true;
  alerts.setAttribute("aria-label","Recordatorios pendientes");
  alerts.setAttribute("aria-live","polite");
  alerts.onclick=e=>{
   const edit=e.target.closest('button[data-done="edit"]');
   if(!edit)return mutateTask(e);
   editId=edit.dataset.task;
   if(location.hash==="#pendientes"){
    const day=document.querySelector("#task-day"),filter=document.querySelector("#task-state");
    if(day&&filter){day.value="";filter.value="open";filter.onchange();
     const target=[...document.querySelectorAll('#task-rows button[data-done="edit"]')].find(b=>b.dataset.task===editId);
     editId=null;target?.click();}
   }else location.hash="#pendientes";
  };
  document.querySelector("#main").before(alerts);
  const tick=()=>{if(!document.hidden){paintTasks();refreshTasks();}};
  document.addEventListener("visibilitychange",tick);
  window.addEventListener("online",tick);
  setInterval(tick,60000);
  tick();
 }
 async function tasks(root){
  root.innerHTML=panel("Mis pendientes",
   note("Los avisos se muestran solo el día elegido (hora de Colombia). Las tareas vencidas permanecen en esta lista. Evita datos de pacientes.")+
   '<form id="task-form"><div class="form-grid"><label class="field">Tarea<input class="input" name="title" required maxlength="100"></label><label class="field">Fecha del recordatorio<input class="input" name="due" type="date" required value="'+today()+'"></label><label class="field">Prioridad<select class="input" name="priority"><option>Alta</option><option selected>Media</option><option>Baja</option></select></label><label class="field">Repetir<select name="repeat" class="input"><option value="">Una sola vez</option><option value="week">Cada semana</option><option value="month">Cada mes</option></select></label></div><label class="field">Subtareas, una por línea<textarea class="input" name="steps" rows="2"></textarea></label><p class="note" id="task-cycle"></p><div class="task-tools"><button class="btn primary">Crear pendiente</button><button type="button" hidden class="btn" id="task-cancel">Cancelar</button></div></form><details open class="subsection"><summary>Calendario y cumplimiento mensual</summary><div class="line"><input aria-label="Mes de tareas" type="month" class="input" id="task-month" value="'+today().slice(0,7)+'"><strong id="task-rate"></strong></div><div class="calendar" id="task-cal"></div></details><div class="task-filters"><label class="field">Mostrar<select class="input" id="task-state"><option value="open">Sin completar</option><option value="due">Hoy y vencidas</option><option value="done">Completadas</option><option value="all">Todas</option></select></label><label class="field">Filtrar por día<input class="input" type="date" id="task-day"></label>'+btn("task-today","Hoy")+btn("task-clear","Todas las fechas")+'</div>'+
   '<div class="task-tools">'+btn("task-refresh","Actualizar")+btn("task-bin","Papelera")+(Portal.canExport?btn("task-pdf","Exportar PDF"):"")+'</div><div id="task-rows" role="status">Cargando pendientes…</div>');
  const out=q(root,"task-rows"),day=q(root,"task-day"),filter=q(root,"task-state");
  const monthInput=q(root,"task-month"),calendar=q(root,"task-cal");
  const draw=()=>{
   const ym=monthInput.value||today().slice(0,7),monthRows=cache.filter(t=>when(t).startsWith(ym)),n=monthRows.length,finished=monthRows.filter(t=>t.done).length;
   const first=ym+"-01",daysCount=new Date(Date.UTC(+ym.slice(0,4),+ym.slice(5),0)).getUTCDate();
   q(root,"task-rate").textContent=n?finished+" de "+n+" completadas · "+Math.round(100*finished/n)+" %":"Sin tareas para este mes";
   const htmlCal=["L","M","X","J","V","S","D"].map(x=>"<b>"+x+"</b>").join("")+"<span></span>".repeat((weekday(first)+6)%7)+Array.from({length:daysCount},(_,i)=>{
    const d=ym+"-"+String(i+1).padStart(2,"0"),all=monthRows.filter(t=>when(t)===d),left=all.filter(t=>!t.done).length;
    return `<button data-date="${d}" aria-pressed="${day.value===d}" class="${d===today()?"current":""}">${i+1}${all.length?`<small>${left||"✓"}</small>`:""}</button>`;
   }).join("");
   if(calendar.innerHTML!==htmlCal)calendar.innerHTML=htmlCal;
   const items=cache.filter(t=>(!day.value||day.value===when(t))&&(filter.value==="all"||(filter.value==="due"?due(t):Boolean(t.done)===(filter.value==="done"))));
   const pdf=q(root,"task-pdf");
   if(pdf){
    pdf.disabled=offline||!items.length;
    pdf.onclick=()=>Informes.save("Pendientes",["Tarea","Responsable","Fecha","Prioridad","Estado","Frecuencia"],[225,150,90,75,95,145],items.map(t=>[cleanTitle(t),Registro.ownerName(t,"pendientes"),when(t),t.priority,state(t),cycle(t)]));
   }
   const html=(offline?"":note(Registro.status("pendientes")))+(offline?note("No se pudo sincronizar. Los datos pueden estar desactualizados."):"")+(items.length?
    '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tarea</th><th>Responsable</th><th>Fecha</th><th>Prioridad</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+items.map(t=>
     '<tr><td>'+taskLabel(t)+(t.steps||[]).map((step,i)=>`<label class="step"><input type="checkbox" data-step="${i}" data-id="${esc(t.id)}" ${step.done?"checked":""}>${esc(step.label)}</label>`).join("")+(t.completed?"<small class=detail>"+fileDate(t.completed*1000)+"</small>":"")+'</td><td>'+esc(Registro.ownerName(t,"pendientes"))+'</td><td>'+esc(when(t))+'</td><td>'+esc(t.priority)+'</td><td>'+badge(t)+'</td><td>'+actions(t)+'</td></tr>').join("")+'</tbody></table></div>':offline?"":note("No hay pendientes en esta vista."));
   if(out.lastContent!==html){out.innerHTML=html;out.lastContent=html;}
  };
  monthInput.onchange=()=>{day.value="";draw();};
  calendar.onclick=e=>{const b=e.target.closest("[data-date]");if(b){day.value=b.dataset.date;filter.value="all";draw();}};
  if(Gestion.day){day.value=Gestion.day;monthInput.value=day.value.slice(0,7);filter.value="all";Gestion.day=null;}
  out.onchange=async e=>{
   const b=e.target;if(!b.dataset.id)return;
   const t=cache.find(x=>x.id===b.dataset.id);if(!t)return;
   b.disabled=true;
   try{const steps=structuredClone(t.steps);steps[+b.dataset.step].done=b.checked;await Registro.request("/api/pendientes/"+t.id,"PATCH",{steps,version:t.version});}
   catch(err){b.checked=!b.checked;notify(err.message);}finally{b.disabled=false;await refreshTasks();}
  };
  q(root,"task-bin").onclick=async()=>{
   try{
    const {tasks}=await Registro.request("/api/pendientes?papelera=1");
    modal("Pendientes eliminados",'<div id="bin-tasks">'+(tasks.map((t,i)=>`<div class="line">${esc(t.title)} · ${esc(t.due)}<button class="btn" data-restore="${i}">Restaurar</button></div>`).join("")||"Papelera vacía")+'</div>');
    $("#bin-tasks").onclick=async e=>{const t=tasks[e.target.dataset.restore];if(!t)return;try{await Registro.request("/api/pendientes/"+t.id,"PATCH",{restore:true,version:t.version});$("#modal").close();await refreshTasks();}catch(err){e.target.textContent=err.message;}};
   }catch(err){notify(err.message);}
  };
  view={draw,out};
  let editing=null;
  out.onclick=e=>{
   const b=e.target.closest("button[data-task]");
   if(!b)return;
   if(b.dataset.done!=="edit")return mutateTask(e);
   const t=cache.find(x=>String(x.id)===b.dataset.task&&x.canEdit===true);
   if(!t)return;
   if(!form){editId=t.id;location.hash='#pendientes';return;}
   editing=t;
   const f=form.elements;
   f.steps.value=(t.steps||[]).map(x=>x.label).join("\n");f.title.value=cleanTitle(t);f.due.value=t.due;f.priority.value=t.priority;
   f.repeat.value=weekly(t)?"week":month(t)?"month":"";
   form.querySelector("button").textContent="Guardar cambios";
   q(root,"task-cancel").hidden=false;f.repeat.onchange();f.title.focus();
  };
  const form=q(root,"task-form");
  if(form){
   const fields=form.elements;
   function hint(){
    const day=weekday(fields.due.value);
    q(root,"task-cycle").textContent=!fields.repeat.value||!days[day]?"":fields.repeat.value==="month"?"Cada mes, el día "+anchor()+". Si no existe, se usa el último día. Al completar se crea la siguiente tarea.":"Cada "+days[day]+". Al completar se programa la semana siguiente.";
   }
   fields.repeat.onchange=fields.due.onchange=hint;
   function anchor(){return editing&&month(editing)&&editing.due===fields.due.value?+month(editing)[1]:Number(fields.due.value.slice(-2));}
   function reset(){editing=null;form.reset();fields.due.value=today();form.querySelector("button").textContent="Crear pendiente";q(root,"task-cancel").hidden=true;hint();}
   q(root,"task-cancel").onclick=reset;



   day.onchange=filter.onchange=draw;
   q(root,"task-today").onclick=()=>{day.value=today();filter.value="open";draw();};
   q(root,"task-clear").onclick=()=>{day.value="";draw();};
   form.onsubmit=async e=>{
    e.preventDefault();
    const b=form.querySelector("button"),data=Object.fromEntries(new FormData(form));
    data.steps=data.steps.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(label=>({label,done:!!editing?.steps?.find(x=>x.label===label)?.done}));
    data.title=data.title.trim();
    if(!data.title)return notify("Escribe la tarea.");
    if(recurring(data))return notify("Usa el selector Repetir para indicar la frecuencia.");
    if(data.repeat==="week")data.title=weekTag+data.title;
    if(data.repeat==="month")data.title="↻ Mensual "+anchor()+" · "+data.title;
    if(data.title.length>100)return notify("Acorta el título en "+(data.title.length-100)+" caracteres para esta frecuencia.");
    delete data.repeat;if(b.disabled)return;b.disabled=true;
    try{
     const current=editing;
     if(current)await Registro.request("/api/pendientes/"+encodeURIComponent(current.id),"PATCH",{...data,before:{title:current.title,due:current.due,priority:current.priority,done:current.done,version:current.version}});
     else await serialize(()=>addTask(data));
     if(editing===current)reset();day.value="";filter.value=current?.done?"done":"open";
     record("Pendiente",1);notify("Pendiente guardado.");
     await refreshTasks();
    }catch(err){notify(err.message);}finally{b.disabled=false;}
   };
  }
  q(root,"task-refresh").onclick=refreshTasks;
  await refreshTasks();
  Mejoras.draft(form,"tarea",()=>({id:editing?.id,version:editing?.version,data:Object.fromEntries(new FormData(form))}),d=>{
   if(d.id){
    const t=cache.find(x=>x.id===d.id);
    if(!t||t.version!==d.version)return notify("La tarea cambió. Revisa su versión actual.");
    day.value="";filter.value="all";draw();
    Array.from(out.querySelectorAll('[data-done="edit"]')).find(x=>x.dataset.task===t.id)?.click();
   }
   for(const k of ["title","due","priority","repeat","steps"])form.elements[k].value=d.data[k]||"";
   form.elements.repeat.onchange();
  });
  if(editId&&form&&root.isConnected){const b=[...out.querySelectorAll('[data-done="edit"]')].find(x=>x.dataset.task===editId);editId=null;b?.click();}
 }
 return {mountTasks,record,history,tasks};
})();
