"use strict";
const Mejoras=(()=>{
 const G=Gestion,post=d=>G.send("/api/seguridad",d);
 const key=k=>"cm."+document.body.dataset.uid+"."+k;
 function pref(k,v){
  try{if(v===undefined)return JSON.parse(localStorage.getItem(key(k)));localStorage.setItem(key(k),JSON.stringify(v));}catch{}
 }
 function menuList(){
  return Array.from(document.querySelectorAll(".sidebar-content a[data-nav]")).filter(a=>!a.hidden).map(a=>[a.dataset.nav,a.textContent.replace(/\d+\+?$/,"").trim()]);
 }
 function shortcuts(root){
  const links=menuList().filter(([id])=>id!=="inicio"),favorites=pref("fav")||["cruce","excel","control-pagos","pendientes","mensajes"];
  root.innerHTML=`<div class="section-heading"><h2>Favoritos</h2><button type="button" class="btn">Personalizar</button></div><div class="home-shortcuts">${links.filter(([id])=>favorites.includes(id)).map(([id,label])=>`<a href="#${id}">${esc(label)}</a>`).join("")||"Selecciona tus accesos rápidos."}</div>`;
  root.querySelector("button").onclick=()=>{
   modal("Mis favoritos",links.map(([id,label])=>`<label class="line"><input type="checkbox" data-fav="${id}" ${favorites.includes(id)?"checked":""}>${esc(label)}</label>`).join(""),'<button class="btn primary" id="save-fav">Guardar</button>');
   $("#save-fav").onclick=()=>{pref("fav",Array.from(document.querySelectorAll("[data-fav]:checked"),b=>b.dataset.fav));shortcuts(root);$("#modal").close();};
  };
 }
 function report(rows,period){
  const all=rows.filter(p=>!p.description.startsWith("⟦Papelera⟧ ")),inPeriod=all.filter(p=>p.date.startsWith(period));
  const cash=all.flatMap(G.entries).filter(x=>x.date.startsWith(period));
  return {cash:G.sum(cash,x=>x.amount),gross:G.sum(inPeriod,p=>p.total),count:inPeriod.length,dispute:G.sum(inPeriod,p=>p.dispute),balance:G.sum(inPeriod,G.balance),late:inPeriod.filter(p=>G.balance(p)>0&&p.due&&p.due<G.today()).length};
 }
 function dashboard(root){
  const q=s=>root.querySelector(s);
  root.innerHTML=`<section class="dash section"><a href="#pendientes">Mis tareas para hoy<strong id="day-count">…</strong></a><a href="#pendientes">Mis tareas vencidas<strong id="late-count">…</strong></a>${Portal.chat?'<a href="#mensajes">Mensajes sin leer<strong id="unread-count">…</strong></a>':""}</section>
  ${Portal.level<=4?`<section class="panel section form-card"><div class="section-heading line"><h2>Facturación y recaudo</h2><div class="line"><input aria-label="Periodo" type="month" id="period" class="input" value="${G.today().slice(0,7)}"><button class="btn" id="all-time">Todo</button><button class="btn" id="reload-home">Actualizar</button></div></div><div id="totals" aria-live="polite">Consultando…</div></section>`:""}
  <section class="panel section form-card" id="favorites"></section>`;
  shortcuts(q("#favorites"));
  const tasks=()=>Portal.request("/api/pendientes").then(({tasks})=>{
   const active=tasks.filter(t=>!t.done).map(t=>t.snooze||t.due);
   q("#day-count").textContent=active.filter(v=>v===G.today()).length;
   q("#late-count").textContent=active.filter(v=>v<G.today()).length;
  }).catch(()=>{q("#day-count").textContent=q("#late-count").textContent="Sin conexión";});
  tasks();
  const interval=setInterval(()=>{
   if(!root.isConnected){clearInterval(interval);return;}
   if(!document.hidden){tasks();if(q("#reload-home")&&!q("#reload-home").disabled)load();}
  },60000);
  if(Portal.chat)Portal.request("/api/chat?resumen=1").then(r=>q("#unread-count").textContent=r.unread).catch(()=>q("#unread-count").textContent="Sin conexión");
  if(!q("#totals"))return;
  const period=q("#period"),out=q("#totals");
  let rows=[];
  const draw=()=>{
   const month=period.value,r=report(rows,month),last=month||G.today().slice(0,7);
   const months=Array.from({length:6},(_,i)=>{const d=new Date(last+"-01T12:00Z");d.setUTCMonth(d.getUTCMonth()+i-5);const k=d.toISOString().slice(0,7);return {k,...report(rows,k)};});
   const maximum=Math.max(1,...months.flatMap(x=>[Number(x.cash),Number(x.gross)])),prev=months.at(-2);
   out.innerHTML=`<div class="dash">${[["Recaudado",G.money(r.cash)],["Por cobrar",G.money(r.balance)],["Valor glosado",G.money(r.dispute)],["Facturas",r.count],["Vencidas con saldo",r.late]].map(([k,v])=>`<a href="#control-pagos">${k}<strong>${v}</strong></a>`).join("")}</div>
   <p class="detail">El recaudo se agrupa por fecha de pago. Los demás valores corresponden a las facturas emitidas ${month?"en el mes elegido":"en todos los periodos"}, con su saldo actual.</p>
   <h3>Últimos seis meses</h3><div class="trend">${months.map(v=>`<div><b>${v.k}</b>${["gross","cash"].map(k=>`<div><i style="width:${100*Number(v[k])/maximum}%"></i><small>${k==="gross"?"Facturado":"Recibido"} ${G.money(v[k])}</small></div>`).join("")}</div>`).join("")}</div>
   <p class="detail">Variación del recaudo en ${last} frente a ${prev.k} · ${G.money(months.at(-1).cash-prev.cash)}</p>`;
  };
  const load=async()=>{q("#reload-home").disabled=true;period.disabled=q("#all-time").disabled=true;
   try{rows=(await Registro.request("/api/pagos")).payments;draw();period.disabled=q("#all-time").disabled=false;}
   catch(e){out.textContent=e.message;}finally{q("#reload-home").disabled=false;}
  };
  period.onchange=draw;q("#all-time").onclick=()=>{period.value="";draw();};q("#reload-home").onclick=()=>{load();tasks();};load();
 }
 function search(){
  modal("Buscar",'<input id="find" class="input" type="search" placeholder="Módulo, factura o tarea"><div id="matches"></div>');
  const input=$("#find"),out=$("#matches"),links=menuList().map(([href,title])=>({href,title}));input.focus();
  const draw=()=>{
   const term=E.fold(input.value);
   const found=links.filter(l=>(!l.item||term)&&E.fold(l.title).includes(term)).slice(0,40);
   out.innerHTML=found.map((l,i)=>`<button class="nav-link" data-hit="${i}">${esc(l.title)}</button>`).join("")||"<p>Sin resultados</p>";
   out.onclick=e=>{const l=found[e.target.dataset.hit];if(!l)return;$("#modal").close();if(l.href==="control-pagos")G.focus=l.item;if(l.href==="pendientes")G.day=l.item;if(location.hash==="#"+l.href)render();else location.hash=l.href;};
  };
  input.oninput=draw;draw();
  for(const k of Portal.level<=4?["pagos","pendientes"]:["pendientes"])Registro.request("/api/"+k).then(r=>{
   const items=r.tasks?r.tasks.map(t=>({href:"pendientes",item:t.snooze||t.due,title:"Tarea · "+t.title})):r.payments.filter(p=>!p.description.startsWith("⟦Papelera⟧ ")).map(p=>({href:"control-pagos",item:p.id,title:"Factura · "+p.invoice+" "+p.description}));
   for(const entry of items)links.push(entry);draw();
  }).catch(()=>notify("No se pudo consultar "+k));
 }
 let idle,last=Date.now(),ping=last;
 async function security(){
  modal("Seguridad",'<div id="security">Consultando…</div>');
  const root=$("#security");
  try{
   const r=await Portal.request("/api/seguridad");
   root.innerHTML=`<label class="field">Cerrar sesión por inactividad<select class="input" id="idle">${options([5,15,30,60,120].map(n=>[n,n+" minutos"]),r.idle)}</select></label>
    <section class="subsection"><h3>Verificación en dos pasos · ${r.mfa?"Activa":"Desactivada"}</h3><form id="factor">
    <label class="field">Contraseña actual<input type="password" autocomplete="current-password" required class="input" name="password"></label>
    <div id="code"></div><button class="btn primary">${r.mfa?"Desactivar":"Configurar con una aplicación de autenticación"}</button></form></section>
    <p id="security-feedback" role="status"></p>
    <section class="subsection"><h3>Mis sesiones</h3>${table(["Equipo","Última actividad","Vencimiento"],r.sessions.map(s=>[(s.current?"Este dispositivo · ":"")+(s.device||"Anterior"),s.last?fileDate(s.last*1000):"—",fileDate(s.expires*1000)]))}<button class="btn" id="revoke">Cerrar las demás sesiones</button></section>
    ${Portal.level===1?`<section class="subsection"><h3>Copia diaria</h3><p>${r.backup?fileDate(r.backup.finished*1000)+" · "+r.backup.records+" registros":"Sin copia confirmada"}</p><small>Facturas, tareas, referencias de soportes y directorio básico. Las copias se realizan al primer acceso del día.</small><div class="line"><button id="backup" class="btn">Comprobar copia</button><button id="rules" class="btn">Permisos por acción</button></div></section>`:""}`;
   const feedback=$("#security-feedback"),form=$("#factor");
   const guard=async fn=>{try{feedback.textContent="Procesando…";await fn();}catch(e){feedback.textContent=e.message;}};
   $("#idle").onchange=e=>guard(async()=>{const n=+e.target.value;await post({action:"idle",idle:n});idle=n;feedback.textContent="Tiempo actualizado.";});
   $("#revoke").onclick=()=>guard(async()=>{await post({action:"revoke"});await security();});
   if($("#backup"))$("#backup").onclick=()=>guard(async()=>{await post({action:"backup"});await security();});
   if($("#rules"))$("#rules").onclick=()=>guard(rules);
   const code='<label class="field">Código de la aplicación'+(r.mfa?" o de recuperación":"")+'<input class="input" name="code" required autocomplete="one-time-code"></label>';
   if(r.mfa)$("#code").innerHTML=code;
   let ticket;
   form.onsubmit=e=>{
    e.preventDefault();const b=form.querySelector("button");b.disabled=true;
    guard(async()=>{
     const d=await post({action:r.mfa?"disable":ticket?"enable":"enroll",ticket,...Object.fromEntries(new FormData(form))});
     feedback.textContent="";
     if(d.secret){
      ticket=d.ticket;$("#code").innerHTML=`<p>Agrega una cuenta con clave manual y códigos basados en tiempo. Guarda esta clave de forma privada.</p><code>${esc(d.secret)}</code>${code}`;
      b.textContent="Verificar y activar";form.elements.code.focus();
     }else if(d.recovery)root.innerHTML=`<h3>Verificación activa</h3><p>Guarda este código de recuperación de un solo uso en un lugar privado. Solo se muestra una vez.</p><code>${esc(d.recovery)}</code>`;
     else await security();
    }).finally(()=>b.disabled=false);
   };
  }catch(e){root.textContent=e.message;}
 }
 async function rules(){
  const [{users},{rules,actions}]=await Promise.all(["usuarios","restricciones"].map(x=>Portal.request("/api/"+x)));
  const names={pago_editar:"Registrar y editar facturas",pago_eliminar:"Eliminar y restaurar facturas",soporte:"Soportes",mensajes:"Mensajes",exportacion:"Exportar",cruce:"Cruzar bases"};
  modal("Permisos por acción",`<p>Restringe permisos dentro del nivel de cada usuario. Al guardar se cierran sus sesiones.</p><select class="input" id="target">${options(users.filter(u=>u.level>1).map(u=>[u.id,u.name+" · Nivel "+u.level]),"")}</select><div id="rules-list"></div>`);
  const sel=$("#target"),box=$("#rules-list");
  sel.onchange=()=>{
   const u=users.find(u=>u.id===sel.value);if(!u){box.textContent="No hay cuentas para configurar.";return;}
   const denied=JSON.parse(rules.find(x=>x.uid===u.id)?.denied||"[]");
   box.innerHTML=actions.filter(a=>u.level<=({cruce:4,soporte:5,mensajes:5}[a]||3)).map(a=>`<label class="line"><input type="checkbox" value="${a}" ${denied.includes(a)?"":"checked"}>${names[a]}</label>`).join("")+'<button class="btn primary">Guardar permisos</button><p role="status"></p>';
   box.querySelector("button").onclick=async()=>{
    try{await G.send("/api/restricciones",{uid:u.id,denied:Array.from(box.querySelectorAll("input:not(:checked)"),b=>b.value)},"PATCH");$("#modal").close();notify("Permisos actualizados.");}
    catch(e){box.querySelector("p").textContent=e.message;}
   };
  };sel.onchange();
 }
 function mount(user){
  idle=user.idle||30;
  for(const name of ["pointerdown","keydown","wheel","touchstart","pointermove"])document.addEventListener(name,()=>{if(Date.now()-last>=idle*60000){Access.lock();return;}last=Date.now();},{passive:true});
  const check=()=>{
   if(Date.now()-last>=idle*60000){Access.lock();return;}
   if(last>ping&&Date.now()-ping>20000){ping=Date.now();post({action:"activity"}).catch(()=>{ping=0;});}
  };
  setInterval(check,5000);document.addEventListener("visibilitychange",check);
  G.send("/api/respaldo",{}).catch(()=>{});
  const bar=$(".topbar");
  bar.insertAdjacentHTML("afterbegin",'<button id="collapse" class="icon-btn" aria-label="Plegar o desplegar menú">'+ic("menu")+'</button>');
  $("#mi-cuenta").insertAdjacentHTML("beforebegin",'<button id="finder" class="icon-btn" aria-label="Buscar" title="Buscar · Ctrl K">'+ic("search")+'</button>');
  $(".sidebar-content").insertAdjacentHTML("beforeend",`<div class="prefs"><button id="sec">${ic("shield")}Seguridad</button><button id="night"></button><button id="install">${ic("download")}Instalar aplicación</button><small id="network" role="status"></small></div>`);
  $("#finder").onclick=search;$("#sec").onclick=security;$("#install").onclick=Instalar.open;
  $("#collapse").onclick=()=>document.documentElement.classList.toggle("collapsed");
  function theme(v){document.documentElement.classList.toggle("dark",!!v);$("#night").textContent=v?"☀  Modo claro":"☾  Modo oscuro";}
  theme(pref("dark"));$("#night").onclick=()=>{const v=!document.documentElement.classList.contains("dark");pref("dark",v);theme(v);};
  const net=()=>{$("#network").textContent=navigator.onLine?"En línea":"Sin conexión";document.body.classList.toggle("offline",!navigator.onLine);};
  window.addEventListener("online",net);window.addEventListener("offline",net);net();
  document.addEventListener("keydown",e=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!$("#modal").open){e.preventDefault();search();}
   if(e.key==="Escape")$(".expanded-table .expand-table")?.click();
  });
  const tables=()=>{
   for(const wrap of document.querySelectorAll(".tbl-wrap:not([data-tools])")){
    const t=wrap.querySelector("table");if(!t)continue;
    wrap.dataset.tools="1";
    if(!wrap.closest("[data-no-expand]")){
     const b=document.createElement("button");b.type="button";b.className="expand-table";b.textContent="⛶  Ampliar tabla";
     b.onclick=()=>{b.textContent=wrap.classList.toggle("expanded-table")?"✕  Cerrar":"⛶  Ampliar tabla";};
     wrap.prepend(b);
    }
    for(const th of t.querySelectorAll("thead th")){
     const grip=document.createElement("span");grip.className="grip";grip.title="Arrastra para ajustar el ancho";
     grip.onpointerdown=e=>{e.preventDefault();grip.setPointerCapture(e.pointerId);const x=e.clientX,w=th.offsetWidth;
      grip.onpointermove=ev=>{th.style.width=th.style.minWidth=th.style.maxWidth=Math.max(65,w+ev.clientX-x)+"px";};
      grip.onlostpointercapture=()=>grip.onpointermove=null;
     };th.append(grip);
    }
   }
  };
  const observer=new MutationObserver(items=>{if(items.some(i=>Array.from(i.addedNodes).some(n=>n.nodeType===1&&(n.matches(".tbl-wrap")||n.querySelector(".tbl-wrap")))))tables();});
  observer.observe(document.body,{childList:true,subtree:true});tables();
 }
 function undo(text,action){
  notify(text);clearTimeout(notify.timer);
  const el=$("#toast"),button=document.createElement("button");button.textContent="Deshacer";el.append(button);
  button.onclick=async()=>{button.disabled=true;try{await action();notify("Cambio revertido.");}catch(e){notify(e.message);}};
  notify.timer=setTimeout(()=>el.hidden=true,12000);
 }
 // Borradores solo en esta pestaña y cifrados con la sesión que los creó.
 function draft(form,kind,read,apply){
  const name="cm.form."+kind;
  let version=0;
  const clear=()=>{version++;try{sessionStorage.removeItem(name);}catch{}};
  const save=async()=>{
   const id=++version;
   try{
    const data=read(),iv=crypto.getRandomValues(new Uint8Array(12));
    const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv},await Access.draftKey(),new TextEncoder().encode(JSON.stringify(data)));
    if(id===version)sessionStorage.setItem(name,JSON.stringify([Array.from(iv),Array.from(new Uint8Array(bytes))]));
   }catch{if(id===version)notify("No se pudo conservar el borrador.");}
  };
  form.addEventListener("input",save);form.addEventListener("reset",clear);
  (async()=>{
   try{
    const value=sessionStorage.getItem(name);if(!value)return;
    const [iv,bytes]=JSON.parse(value);
    const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(iv)},await Access.draftKey(),new Uint8Array(bytes));
    if(!form.isConnected||version)return;
    const data=JSON.parse(new TextDecoder().decode(plain));
    if(confirm("Quedó un borrador sin guardar en esta pestaña. ¿Recuperarlo?"))apply(data);else clear();
   }catch{clear();}
  })();
  return {save,clear};
 }
 return {undo,draft,dashboard,mount,pref,report,security};
})();
