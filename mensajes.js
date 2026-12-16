"use strict";
const Mensajes=(()=>{
 const api="/api/chat",request=(path="",opts)=>Portal.request(api+path,opts);
 const paths={
  paper:"M20 11 11 20a5 5 0 0 1-7-7L14 3a3.5 3.5 0 0 1 5 5L9 18a2 2 0 0 1-3-3l9-9",
  mic:"M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8",
  send:"M3 3l18 9-18 9 3-9zM6 12h15",stop:"M6 6h12v12H6z",
  close:"M5 5l14 14M5 19 19 5",back:"M20 12H4m7-7-7 7 7 7",
  bubble:"M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 1-2M8 9h9M8 13h5"
 };
 const icon=k=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
 const button=(id,k,label)=>'<button type="button" class="msg-icon" id="msg-'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(k)+'</button>';
 const initials=name=>name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
 const avatar=name=>'<span class="msg-avatar">'+esc(initials(name))+'</span>';
 const time=new Intl.DateTimeFormat("es-CO",{timeZone:"America/Bogota",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
 const fold=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
 let ui=null,contacts=[],pending=false,initialized=false,error="",lastList=0;
 const labels={online:"En línea",away:"Ausente",muted:"No molestar",offline:"Desconectado"};
 const state=u=>u?.group?u.members+" integrantes":labels[u?.presence]||"Desconectado";
 const update=(path,data,method="POST")=>request(path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 let muted=false,owner="",activity=Date.now(),lastPing=0,enabled=false,busy=false,notice="",restored=false;
 const pref="torax-chat-push";
 let currentReg=null,highWater=null,lastPush=0,testing=false,remote=false;
 const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
 async function localAlert(test=false){
  if(!enabled||muted||!currentReg||window.Notification?.permission!=="granted")return false;
  const options={body:test?"Prueba de notificaciones de Mensajes.":"Tienes mensajes nuevos en el chat del equipo.",tag:test?"torax-prueba":"torax-chat",renotify:true,silent:false,icon:"./marca.svg"};
  try{await currentReg.showNotification("Cuentas Médicas",options);}
  catch{new Notification("Cuentas Médicas",options);}
  return true;
 }
 function checkIncoming(){
  const latest=contacts.reduce((n,c)=>Math.max(n,Number(c.incoming)||0),0);
  const previous=highWater;
  highWater=Math.max(previous||0,latest);
  const since=lastList;
  if(previous===null||latest<=previous||muted||!enabled||!since)return;
  setTimeout(async()=>{
   if(muted||!enabled||lastPush>=since||!contacts.some(c=>c.incoming===latest))return;
   try{
    const key=pref+"-seen-"+owner;
    if(Number(localStorage.getItem(key))>=latest)return;
    if(await localAlert())localStorage.setItem(key,String(latest));
   }catch{notice="No se pudo mostrar el aviso. Revisa los permisos de Windows.";controls();}
  },1500);
 }
 async function testAlert(){
  if(busy||testing||muted||!enabled)return;
  testing=true;notice="Probando aviso del sistema…";controls();
  const start=Date.now();
  try{
   let accepted=false;
   if(remote){
    try{accepted=(await update("/push/prueba",{})).accepted;}catch{}
    if(accepted)for(let i=0;i<24&&lastPush<start;i++)await wait(250);
   }
   if(lastPush>=start)notice="El navegador recibió el aviso. Si no lo ves, revisa las notificaciones de Windows.";
   else if(await localAlert(true))notice="Prueba local enviada. No se confirmó la recepción con la página cerrada.";
   else notice="Revisa el permiso de notificaciones del navegador.";
  }catch{notice="No se pudo mostrar la prueba. Revisa el permiso de notificaciones.";}
  finally{testing=false;controls();}
 }
 function controls(){
  const b=document.querySelector("#msg-alert"),d=document.querySelector("#msg-mute");
  if(!b||!d)return;
  b.disabled=d.disabled=busy||testing||!owner;
  const test=document.querySelector("#msg-test");
  if(test){test.hidden=!enabled;test.disabled=busy||testing||muted;}
  b.textContent=enabled?"Desactivar avisos":"Activar avisos";
  d.setAttribute("aria-pressed",String(muted));
  d.textContent=muted?"✓ No molestar":"No molestar";
  const s=document.querySelector("#msg-self");
  s.textContent=notice||(muted?"Avisos silenciados":(Date.now()-activity>=300000?"Ausente":"En línea")+(enabled?(remote?" · Avisos activos":" · Avisos con la página abierta"):""));
 }
 async function subscribe(remove=false){
  if(busy)return;
  busy=true;notice="";controls();
  try{
   if(!navigator.serviceWorker||!window.Notification)throw Error("Avisos no disponibles. En iPhone, abre la aplicación desde la pantalla de inicio.");
   if(!remove&&Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")throw Error("Permite los avisos en la configuración del navegador.");
   await navigator.serviceWorker.register("./mensajes-sw.js");
   const reg=await navigator.serviceWorker.ready;
   currentReg=reg;
   if(!remove){enabled=true;localStorage.setItem(pref,owner);}
   let sub=await reg.pushManager?.getSubscription();
   if(remove){
    if(sub){await update("/push",{endpoint:sub.endpoint},"DELETE");await sub.unsubscribe();}
    enabled=false;remote=false;localStorage.removeItem(pref);
   }else{
    const {key}=await request("/push");
    const bytes=Uint8Array.from(atob(key.replaceAll("-","+").replaceAll("_","/").padEnd(Math.ceil(key.length/4)*4,"=")),c=>c.charCodeAt(0));
    if(sub&&new Uint8Array(sub.options.applicationServerKey).join()!==bytes.join()){await sub.unsubscribe();sub=null;}
    sub||=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
    await update("/push",{endpoint:sub.endpoint});
    remote=true;
   }
  }catch(e){notice=enabled&&!remove?"Solo avisos con la página abierta. Prueba los avisos o vuelve a activarlos.":e.name==="Error"?e.message:"No se pudieron configurar los avisos. Revisa los permisos.";}
  finally{busy=false;controls();}
 }
 async function mute(){
  if(busy)return;
  busy=true;notice="";controls();
  try{muted=(await update("/presencia",{muted:!muted},"PATCH")).muted;}
  catch(e){notice=e.message;}
  finally{busy=false;controls();directory();}
 }
 function showBadge(){
  const nav=document.querySelector('[data-nav="mensajes"]');if(!nav)return;
  const count=contacts.reduce((n,u)=>n+Number(u.unread),0);
  let badge=nav.querySelector("strong");
  if(!badge){badge=document.createElement("strong");badge.className="msg-count";nav.append(badge);}
  badge.hidden=!count;badge.textContent=count>99?"99+":String(count);badge.setAttribute("aria-label",count+" mensajes sin leer");
 }
 async function directory(){
  if(pending)return;
  pending=true;
  try{
   const ping=initialized&&Date.now()-lastPing>=25000;
   const result=await request(ping?"?age="+Math.min(301,Math.floor((Date.now()-activity)/1000)):"");
   if(ping)lastPing=Date.now();
   contacts=result.group?[result.group,...result.contacts]:result.contacts;
   owner=result.me;if(!busy)muted=!!result.muted;
   if(owner&&!restored){
    restored=true;
    try{if(localStorage.getItem(pref)===owner&&window.Notification?.permission==="granted")subscribe();}catch{}
   }
   if(enabled&&window.Notification?.permission!=="granted"){enabled=remote=false;notice="Permite las notificaciones en el navegador.";}
   checkIncoming();controls();error="";lastList=Date.now();showBadge();
  }catch(e){error=e.message;}
  finally{pending=false;ui?.list();}
 }
 function tick(){
  if(document.hidden){if(Date.now()-lastList>=(enabled&&!muted?9000:30000))directory();return;}
  if(Date.now()-lastList>(ui||enabled?9000:29000))directory();
  ui?.refresh();
 }
 function start(){
  if(initialized)return;initialized=true;
  setInterval(tick,5000);document.addEventListener("visibilitychange",tick);
  const awake=()=>{const away=Date.now()-activity>=300000;activity=Date.now();if(away){lastPing=0;directory();}};
  for(const event of ["pointerdown","keydown","pointermove","scroll","focus","touchstart"])window.addEventListener(event,awake,{passive:true,capture:true});
  navigator.serviceWorker?.addEventListener("message",e=>{if(e.data==="aviso-recibido")lastPush=Date.now();if(e.data==="abrir-mensajes")location.hash="mensajes";});
  window.addEventListener("focus",tick);
  window.addEventListener("pagehide",e=>{if(!e.persisted)leave();});directory();
 }
 function leave(){ui?.dispose();ui=null;}
 function render(root){
  leave();
  root.innerHTML='<section class="msg panel"><div class="msg-directory"><h1>Mensajes</h1><div class="msg-controls"><button type="button" id="msg-mute" aria-pressed="false">No molestar</button><button type="button" id="msg-alert">Activar avisos</button><button type="button" id="msg-test" hidden>Probar aviso</button></div><small role="status" id="msg-self"></small><input type="search" class="input" id="msg-search" placeholder="Buscar compañero" aria-label="Buscar compañero"><div id="msg-info" role="status"></div><div id="msg-list"></div></div><section class="msg-thread" aria-label="Conversación"><div class="msg-empty">'+icon("bubble")+'<h2>Conversaciones del equipo</h2><p>Elige el grupo o inicia una conversación privada.</p></div></section></section>';
  const q=id=>root.querySelector("#msg-"+id),box=root.querySelector(".msg"),thread=box.querySelector(".msg-thread"),empty=thread.innerHTML;
  let session=null,signature="";
  function close(){
   const s=session;session=null;
   if(s){
    stop(s);for(const url of s.urls)URL.revokeObjectURL(url);
    if(s.preview)URL.revokeObjectURL(s.preview);
   }
   box.classList.remove("msg-open");thread.innerHTML=empty;
  }
  function list(){
   if(!root.isConnected)return;
   const term=fold(q("search").value.trim());
   if(session&&!contacts.some(u=>u.id===session.id))close();
   const results=contacts.filter(u=>fold(u.name+" "+u.username).includes(term));
   q("info").textContent=error||(!lastList?"Buscando compañeros…":!results.length?term?"Sin coincidencias.":"Aún no hay otros usuarios activos.":"");
   const html=results.map(u=>'<button class="msg-contact" data-contact="'+esc(u.id)+'" aria-pressed="'+(u.id===session?.id)+'">'+avatar(u.name)+'<span>'+esc(u.name)+'<small class="presence '+(u.group?'team':esc(u.presence||"offline"))+'">'+esc(state(u))+(u.group?'':' · @'+esc(u.username))+'</small></span>'+(u.unread?'<strong class="msg-count">'+u.unread+'</strong>':"")+'</button>').join("");
   if(signature!==html){signature=html;q("list").innerHTML=html;}
  }
  function active(s){return session===s&&root.isConnected;}
  function status(s,txt){if(active(s))q("status").textContent=txt;}
  async function media(s,m,node,save){
   if(!active(s))return;
   try{
    let url=s.urlsById.get(m.id);
    if(!url){
     const res=await Access.response(api+"/archivo/"+m.id);
     if(!res.ok)throw Error("No se pudo abrir el archivo.");
     const bytes=await res.blob();if(!active(s))return;
     const type=/^(image|audio|video)\//.test(m.mime)?m.mime:"application/octet-stream";
     url=URL.createObjectURL(new Blob([bytes],{type}));s.urls.add(url);s.urlsById.set(m.id,url);
    }
    if(save){
     const a=document.createElement("a");a.href=url;a.download=m.filename;a.click();return;
    }
    const el=document.createElement(m.mime.startsWith("image/")?"img":m.mime.startsWith("audio/")?"audio":"video");
    if(el.tagName==="IMG"){el.alt=m.filename;el.loading="lazy";}else{el.controls=true;el.preload="metadata";}
    el.src=url;node.replaceChildren(el);
   }catch(e){status(s,e.message);}
  }
  function message(s,m){
   const mine=s.group?m.sender===s.me:m.sender!==s.id;
   const item=document.createElement("article");item.className="msg-row"+(mine?" mine":"");
   item.innerHTML=(s.group&&!mine?'<b class="msg-author">'+esc(m.author)+'</b>':'')+(m.content?'<div class="msg-text">'+esc(m.content)+'</div>':'')+'<time>'+esc(time.format(m.created*1000))+'</time>';
   if(m.filename){
    const file=document.createElement("button");file.className="msg-file";file.textContent="↓ "+m.filename+" · "+Math.ceil(m.bytes/1024)+" KB";
    file.onclick=()=>media(s,m,null,true);
    if(/^(audio|image|video)\//.test(m.mime)){
     const slot=document.createElement("div");item.insertBefore(slot,item.lastChild);
     const btn=document.createElement("button");btn.className="msg-file";btn.textContent=m.mime.startsWith("image/")?"Ver foto":m.mime.startsWith("audio/")?"Reproducir audio":"Ver video";
     btn.onclick=()=>media(s,m,slot,false);slot.append(btn);
     if(m.mime.startsWith("image/")&&m.bytes<800000&&s.loaded++<6)media(s,m,slot,false);
    }
    item.insertBefore(file,item.lastChild);
   }
   if(mine){
    const receipt=document.createElement("span");receipt.className="msg-receipt";item.querySelector("time").append(receipt);s.receipts.set(m.id,receipt);
   }
   return item;
  }
  async function refresh(older=false){
   const s=session;if(!s||s.loading||!active(s))return;
   s.loading=true;
   try{
    const page=await request("/"+s.id+(older?"?before="+s.first:s.last?"?after="+s.last:""));
    if(!active(s))return;
    const feed=q("feed"),scroll=q("scroll"),h=scroll.scrollHeight,follow=!s.last||h-scroll.scrollTop-scroll.clientHeight<80;
    s.me=page.me;
    const nodes=page.messages.map(m=>message(s,m));
    for(const [id,receipt] of s.receipts){
     const n=s.group?(page.readers||[]).filter(r=>r.joined<id&&r.upto>=id).length:Number(page.readThrough>=id);
     receipt.textContent=n?(s.group?"✓✓ Leído por "+n:"✓✓ Leído"):"✓ Sin leer";
     receipt.className="msg-receipt"+(n?" read":"");
    }
    if(older||!s.last)q("older").hidden=!page.more;
    if(older)feed.prepend(...nodes);else feed.append(...nodes);
    if(nodes.length){
     if(!s.first||older)s.first=page.messages[0].id;
     if(!older)s.last=page.messages.at(-1).id;
     if(older)scroll.scrollTop+=scroll.scrollHeight-h;
     else if(follow||s.sent)scroll.scrollTop=scroll.scrollHeight;
     s.sent=false;
    }
    q("empty").hidden=!!s.last;
    q("sync").textContent=state(contacts.find(u=>u.id===s.id))+(s.group?" · Grupo del equipo":" · Privado");
    if(!document.hidden&&document.hasFocus?.()!==false&&scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<80&&s.last>s.seen){
     const through=s.last;
     await request("/"+s.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({through})});
     s.seen=through;directory();
    }
   }catch(e){if(active(s))q("sync").textContent="Sin actualizar · Se volverá a intentar";}
   finally{s.loading=false;if(s.again&&active(s)){s.again=false;refresh();}}
  }
  function stop(s){
   clearInterval(s.timer);
   if(s.rec&&s.rec.state!=="inactive")s.rec.stop();
   s.stream?.getTracks().forEach(t=>t.stop());
  }
  function attach(s,file){
   if(!active(s))return;
   if(file&&(!file.size||file.size>10485760)){status(s,"Elige un archivo de hasta 10 MB con contenido.");return;}
   if(s.preview)URL.revokeObjectURL(s.preview);
   s.file=file;s.nonce=null;status(s,"");
   const area=q("attachment");area.replaceChildren();area.hidden=!file;
   if(!file)return;
   const label=document.createElement("span");label.textContent=file.name+" · "+Math.ceil(file.size/1024)+" KB";area.append(label);
   area.insertAdjacentHTML("beforeend",button("remove","close","Quitar adjunto"));
   q("remove").onclick=()=>attach(s,null);
   if(file.type.startsWith("audio/")||/^image\/(jpeg|png|webp|gif)$/.test(file.type)){
    const el=document.createElement(file.type.startsWith("audio/")?"audio":"img");
    el.controls=true;el.alt="Vista previa";el.src=s.preview=URL.createObjectURL(file);area.append(el);
   }
  }
  async function microphone(s){
   if(s.rec){stop(s);return;}
   if(s.file){status(s,"Quita o envía el adjunto antes de grabar.");return;}
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){status(s,"Este navegador no permite grabar. Puedes adjuntar un audio.");return;}
   q("mic").disabled=true;q("send").disabled=true;q("attach").disabled=true;
   try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});s.stream=stream;
    if(!active(s)){stop(s);return;}
    const mime=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find(t=>MediaRecorder.isTypeSupported(t));
    const rec=new MediaRecorder(stream,mime?{mimeType:mime}:{}),chunks=[];s.rec=rec;
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    rec.onstop=()=>{
     stop(s);s.rec=null;if(!active(s))return;
     const type=(rec.mimeType||chunks[0]?.type||"audio/webm").split(";")[0];
     const ext=type.includes("mp4")?"m4a":type.includes("ogg")?"ogg":"webm";
     q("mic").innerHTML=icon("mic");q("mic").title="Grabar audio";q("mic").setAttribute("aria-label","Grabar audio");
     q("send").disabled=q("attach").disabled=false;
     attach(s,new File(chunks,"Nota-de-voz."+ext,{type}));
    };
    rec.start();q("mic").innerHTML=icon("stop");q("mic").title="Detener grabación";q("mic").setAttribute("aria-label","Detener grabación");
    let seconds=0;status(s,"Grabando · Pulsa el cuadrado para detener");
    s.timer=setInterval(()=>{status(s,"Grabando · "+(++seconds)+" s de 180 s");if(seconds>=180)stop(s);},1000);
   }catch(e){stop(s);s.rec=null;status(s,"No se pudo grabar. Revisa el permiso del micrófono.");if(active(s))q("send").disabled=q("attach").disabled=false;}
   finally{if(active(s))q("mic").disabled=false;}
  }
  async function send(s){
   if(!active(s)||s.sending||s.rec||q("send").disabled)return;
   const content=q("text").value.trim();
   if(!content&&!s.file)return;
   s.sending=true;s.nonce||=crypto.randomUUID();
   const form=new FormData();form.append("content",content);form.append("nonce",s.nonce);
   if(s.file)form.append("file",s.file);
   const controls=thread.querySelectorAll(".msg-compose button,.msg-compose textarea,#msg-remove");
   controls.forEach(b=>b.disabled=true);status(s,"Enviando…");
   try{
    await request("/"+s.id,{method:"POST",body:form});
    if(!active(s))return;
    q("text").value="";attach(s,null);s.sent=true;
    if(s.loading)s.again=true;else refresh();directory();
   }catch(e){status(s,e.message+" Reintenta el envío.");}
   finally{s.sending=false;controls.forEach(b=>b.disabled=false);}
  }
  function open(u){
   if(session?.id===u.id)return;
   if(session&&!session.sending&&(session.rec||session.file||q("text").value.trim())&&!confirm("¿Descartar el borrador y cambiar de conversación?"))return;
   close();
   const s=session={id:u.id,group:!!u.group,receipts:new Map(),urls:new Set(),urlsById:new Map(),first:0,last:0,seen:0,loaded:0};
   box.classList.add("msg-open");
   thread.innerHTML='<div class="msg-head">'+button("back","back","Volver a contactos")+avatar(u.name)+'<div><b>'+esc(u.name)+'</b><small id="msg-sync">Actualizando…</small></div></div>'+
    '<div id="msg-scroll"><button class="btn" id="msg-older" hidden>Ver anteriores</button><div id="msg-feed" role="log" aria-live="polite"></div><p id="msg-empty" hidden>Envía el primer mensaje a '+esc(u.name)+'.</p></div>'+
    '<div id="msg-status" role="status"></div><div id="msg-attachment" hidden></div>'+
    '<div class="msg-compose"><input type="file" hidden id="msg-file" accept="image/*,audio/*,video/*,.pdf,.xls,.xlsx,.doc,.docx,.ppt,.pptx,.csv,.txt,.zip,.rar,.7z,.json,.xml,.tsv">'+button("attach","paper","Adjuntar archivo, foto o audio")+
    '<textarea id="msg-text" rows="1" maxlength="2000" placeholder="Escribe un mensaje…" aria-label="Mensaje"></textarea>'+button("mic","mic","Grabar audio")+button("send","send","Enviar mensaje")+'</div>'+
    '<small class="msg-tip">Hasta 10 MB por archivo. Evita compartir datos de pacientes o contraseñas.</small>';
   q("back").onclick=()=>{if(!s.sending&&(s.file||s.rec||q("text").value.trim())&&!confirm("¿Descartar el borrador?"))return;close();list();};
   q("attach").onclick=()=>q("file").click();
   q("file").onchange=e=>{if(e.target.files[0])attach(s,e.target.files[0]);e.target.value="";};
   q("mic").onclick=()=>microphone(s);q("send").onclick=()=>send(s);q("older").onclick=()=>refresh(true);
   q("text").oninput=()=>{s.nonce=null;};
   q("text").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&!matchMedia("(pointer:coarse)").matches){e.preventDefault();send(s);}};
   list();refresh();
  }
  q("test").onclick=testAlert;q("mute").onclick=mute;q("alert").onclick=()=>subscribe(enabled);controls();
  q("search").oninput=list;
  q("list").onclick=e=>{const b=e.target.closest("[data-contact]"),u=contacts.find(c=>c.id===b?.dataset.contact);if(u)open(u);};
  ui={list,refresh,dispose:close};list();directory();
 }
 return {start,render,leave,icon};
})();
