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
 let muted=false,owner="",activity=Date.now(),lastPing=0,busy=false,notice="";
 let presenceVersion=0,requested=null;
 function controls(){
  const self=document.querySelector("#msg-self");
  if(!self)return;
  const value=requested??(muted?"muted":"online");
  if(self.value!==value)self.value=value;
  self.disabled=busy||!owner;
  self.setAttribute("aria-busy",String(busy));
  const away=value==="online"&&Date.now()-activity>=300000;
  document.querySelector("#msg-presence").className="msg-presence "+(away?"away":value);
  document.querySelector("#msg-notice").textContent=notice||(away?"Ausente por inactividad":"");
 }
 async function setPresence(value){
  if(busy||!owner||!["online","muted"].includes(value)){controls();return;}
  const next=value==="muted";
  if(next===muted){controls();return;}
  busy=true;requested=value;notice="";presenceVersion++;controls();
  try{
   const result=await update("/presencia",{muted:next},"PATCH");
   if(result.muted!==next)throw Error("No se confirmó el cambio de estado.");
   muted=next;
  }catch(e){notice=e.message;}
  finally{busy=false;requested=null;presenceVersion++;controls();directory();}
 }
 function showBadge(count=contacts.reduce((n,u)=>n+Number(u.unread),0)){
  const home=document.querySelector("#unread-count");if(home)home.textContent=count;
  const nav=document.querySelector('[data-nav="mensajes"]');if(!nav)return;
  let badge=nav.querySelector("strong");
  if(!badge){badge=document.createElement("strong");badge.className="msg-count";nav.append(badge);}
  badge.hidden=!count;badge.textContent=count>99?"99+":String(count);badge.setAttribute("aria-label",count+" mensajes sin leer");
 }
 let reloadList=false;
 async function directory(summary=false){
  if(pending){if(!summary&&ui)reloadList=true;return;}
  pending=true;
  const revision=presenceVersion;
  try{
   const ping=initialized&&Date.now()-lastPing>=25000;
   const age=ping?"age="+Math.min(301,Math.floor((Date.now()-activity)/1000)):"";
   const query=[summary?"resumen=1":"",age].filter(Boolean).join("&");
   const result=await request(query?"?"+query:"");
   if(summary&&Number.isInteger(result.unread)){
    if(ping)lastPing=Date.now();
    lastList=Date.now();showBadge(result.unread);return;
   }
   if(ping)lastPing=Date.now();
   contacts=result.group?[result.group,...result.contacts]:result.contacts;
   owner=result.me;if(!busy&&revision===presenceVersion)muted=!!result.muted;
   controls();error="";lastList=Date.now();showBadge();
  }catch(e){error=e.message;}
  finally{
   pending=false;
   if(!summary)ui?.list();
   if(reloadList){reloadList=false;if(ui)directory();}
  }
 }
 function tick(){
  if(document.hidden&&Date.now()-lastList<12000)return;
  directory(!ui);
  if(document.hidden)return;
  ui?.refresh();
 }
 function start(){
  if(initialized)return;initialized=true;
  setInterval(tick,1500);document.addEventListener("visibilitychange",tick);
  const awake=()=>{const away=Date.now()-activity>=300000;activity=Date.now();if(away){lastPing=0;directory();}};
  for(const event of ["pointerdown","keydown","pointermove","scroll","focus","touchstart"])window.addEventListener(event,awake,{passive:true,capture:true});
  window.addEventListener("focus",tick);window.addEventListener("online",tick);
  window.addEventListener("pagehide",e=>{if(!e.persisted)leave();});directory();
 }
 function leave(){ui?.dispose();ui=null;}
 function render(root){
  leave();
  root.innerHTML='<section class="msg panel"><div class="msg-directory"><h1>Mensajes</h1><div id="msg-presence" class="msg-presence online"><select id="msg-self" aria-label="Mi estado" disabled><option value="online">En línea</option><option value="muted">No molestar</option></select></div><small role="status" id="msg-notice"></small><input type="search" class="input" id="msg-search" placeholder="Buscar compañero" aria-label="Buscar compañero"><div id="msg-info" role="status"></div><div id="msg-list"></div></div><section class="msg-thread" aria-label="Conversación"><div class="msg-empty">'+icon("bubble")+'<h2>Conversaciones del equipo</h2><p>Elige el grupo o inicia una conversación privada.</p></div></section></section>';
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
     const type=/^(image|audio|video)\//.test(m.mime)?m.mime:m.mime==="application/pdf"?m.mime:"application/octet-stream";
     url=URL.createObjectURL(new Blob([bytes],{type}));s.urls.add(url);s.urlsById.set(m.id,url);
    }
    if(save){
     const a=document.createElement("a");a.href=url;a.download=m.filename;a.click();return;
    }
    if(m.mime==="application/pdf"){
     const frame=document.createElement("iframe");frame.title=m.filename;frame.setAttribute("sandbox","");frame.src=url;node.replaceChildren(frame);return;
    }
    if(/\.(txt|csv|tsv|json|xml)$/i.test(m.filename)){
     const preview=document.createElement("pre");preview.textContent=await (await (await fetch(url)).blob()).slice(0,12000).text();node.replaceChildren(preview);return;
    }
    if(/\.xlsx$/i.test(m.filename)){
     const book=await MedFiles.openFile(new File([await (await fetch(url)).blob()],m.filename));
     const [h,...rows]=(await book.sheet(0)).slice(0,11);node.innerHTML=table(h,rows);return;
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
   item.setAttribute("data-mid",m.id);
   if(m.removed){item.innerHTML="<em>Mensaje eliminado</em>";return item;}
   if(m.reply)item.innerHTML='<blockquote data-quote="'+m.reply+'">'+esc(m.quote||"Mensaje anterior")+'</blockquote>'+item.innerHTML;
   if(m.edited)item.querySelector("time").textContent+=" · editado";
   if(m.invoice_id&&Portal.level<=4){
    const invoice=document.createElement("button");invoice.className="btn";invoice.textContent="Abrir factura";
    invoice.onclick=()=>{Gestion.focus=m.invoice_id;location.hash="control-pagos";};item.append(invoice);
   }
   if(m.filename){
    const file=document.createElement("button");file.className="msg-file";file.textContent="↓ "+m.filename+" · "+Math.ceil(m.bytes/1024)+" KB";
    file.onclick=()=>media(s,m,null,true);
    if(/^(audio|image|video)\//.test(m.mime)||/\.(pdf|txt|csv|tsv|json|xml|xlsx)$/i.test(m.filename)){
     const slot=document.createElement("div");item.insertBefore(slot,item.lastChild);
     const btn=document.createElement("button");btn.className="msg-file";btn.textContent=m.mime.startsWith("image/")?"Ver foto":m.mime.startsWith("audio/")?"Reproducir audio":m.mime.startsWith("video/")?"Ver video":"Vista previa";
     btn.onclick=()=>media(s,m,slot,false);slot.append(btn);
     if(m.mime.startsWith("image/")&&m.bytes<800000&&s.loaded++<6)media(s,m,slot,false);
    }
    item.insertBefore(file,item.lastChild);
   }
   if(mine){
    const receipt=document.createElement("span");receipt.className="msg-receipt";item.querySelector("time").append(receipt);s.receipts.set(m.id,receipt);
   }
   const tools=document.createElement("div");tools.className="chat-tools";
   tools.innerHTML=`${(m.reactions||[]).map(r=>`<button data-react="${esc(r.emoji)}" aria-pressed="${!!r.mine}">${esc(r.emoji)} ${r.n}</button>`).join("")}<button data-op="reply">Responder</button><button aria-label="Reacciones y opciones" data-op="more">${m.pinned?"Fijado · ":""}•••</button>`;
   tools.onclick=async e=>{
    const b=e.target,op=b.dataset.op;
    if(b.dataset.react)return patch(s,{op:"react",id:m.id,emoji:b.getAttribute("aria-pressed")==="true"?"":b.dataset.react});
    if(op==="reply"){
     s.reply=m.id;q("reply").hidden=false;q("reply").textContent="✕ Respondiendo a "+(m.content||m.filename||"").slice(0,80);q("text").focus();
     if(document.querySelector("#modal")?.open)$("#modal").close();return;
    }
    if(op==="more"){
     modal("Opciones del mensaje",`<div class="line" id="react">${["👍","❤️","✅","😂","🙏","👀"].map(x=>`<button class="btn">${x}</button>`).join("")}</div>
     <button id="pin" class="btn">${m.pinned?"Desfijar":"Fijar"}</button>
     ${mine?`<button id="delete-msg" class="btn">Eliminar</button><label class="field">Editar mensaje<textarea id="edit-msg" class="input" maxlength="2000">${esc(m.content)}</textarea></label><button class="btn primary" id="edit-ok">Guardar</button>`:""}`);
     const act=d=>{$("#modal").close();patch(s,{...d,id:m.id});};
     $("#react").onclick=ev=>{if(ev.target.tagName==="BUTTON")act({op:"react",emoji:ev.target.textContent});};
     $("#pin").onclick=()=>act({op:"pin",pin:!m.pinned});
     if(mine){
      $("#delete-msg").onclick=()=>{if(confirm("¿Eliminar el mensaje de la conversación?"))act({op:"delete"});};
      $("#edit-ok").onclick=()=>act({op:"edit",text:$("#edit-msg").value});
     }
    }
   };
   item.append(tools);
   return item;
  }
  async function patch(s,d){
   try{await request("/"+s.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)});
    if(!active(s)||d.op==="typing")return;
    if(s.loading)s.again=true;else refresh();
   }catch(e){if(d.op!=="typing")status(s,e.message);}
  }
  async function find(s,pins){
   modal(pins?"Mensajes fijados":"Buscar en la conversación",'<form id="chat-find"><div class="line"><input type="search" placeholder="Mensaje o archivo" class="input"><button class="btn">Buscar</button></div><small>Hasta 50 coincidencias recientes</small></form><div id="chat-results"></div>');
   const form=$("#chat-find"),out=$("#chat-results");
   form.onsubmit=async e=>{e?.preventDefault();out.textContent="Buscando…";
    try{
     const page=await request("/"+s.id+"?buscar="+encodeURIComponent(form.querySelector("input").value)+(pins?"&fijos=1":""));

     if(!page.messages.length)out.textContent="Sin resultados";
     else {
      const receipts=s.receipts;s.receipts=new Map();
      try{out.replaceChildren(...page.messages.map(m=>message(s,m)));}finally{s.receipts=receipts;}
     }
     refresh();
    }catch(err){out.textContent=err.message;}
   };
   if(pins)form.onsubmit();else form.querySelector("input").focus();
  }
  async function refresh(older=false){
   const s=session;if(!s||s.loading||!active(s))return;
   s.loading=true;
   try{
    const page=await request("/"+s.id+(older?"?before="+s.first:s.last?"?after="+s.last+"&first="+s.first+"&since="+(s.stamp||1):""));
    if(!active(s))return;
    const feed=q("feed"),scroll=q("scroll"),h=scroll.scrollHeight,follow=!s.last||h-scroll.scrollTop-scroll.clientHeight<80;
    s.me=page.me;
    if(!older&&page.stamp)s.stamp=page.stamp;
    if(page.reset){s.first=s.last=0;feed.replaceChildren();s.receipts.clear();s.again=true;return;}
    for(const m of page.changes||[]){
     const node=feed.querySelector('[data-mid="'+m.id+'"]');
     if(node&&node.dataset.changed!==JSON.stringify(m)){
      if(m.removed)s.receipts.delete(m.id);
      const next=message(s,m);next.dataset.changed=JSON.stringify(m);node.replaceWith(next);
      if(m.removed)for(const quote of feed.querySelectorAll('[data-quote="'+m.id+'"]'))quote.textContent="Mensaje eliminado";
     }
    }
    page.messages=page.messages.filter(m=>older?m.id<s.first:m.id>s.last);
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
    q("sync").textContent=page.typing?page.typing+" está escribiendo…":state(contacts.find(u=>u.id===s.id))+(s.group?" · Grupo del equipo":" · Privado");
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
   if(s.reply)form.append("reply",s.reply);
   if(s.file)form.append("file",s.file);
   const controls=thread.querySelectorAll(".msg-compose button,.msg-compose textarea,#msg-remove");
   controls.forEach(b=>b.disabled=true);status(s,"Enviando…");
   try{
    await request("/"+s.id,{method:"POST",body:form});
    if(!active(s))return;
    s.reply=null;q("reply").hidden=true;q("text").value="";attach(s,null);s.sent=true;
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
   thread.innerHTML='<div class="msg-head">'+button("back","back","Volver a contactos")+avatar(u.name)+'<div><b>'+esc(u.name)+'</b><small id="msg-sync">Actualizando…</small></div><button id="msg-find" class="btn">Buscar</button><button id="msg-pins" class="btn">Fijados</button></div>'+
    '<div id="msg-scroll"><button class="btn" id="msg-older" hidden>Ver anteriores</button><div id="msg-feed" role="log" aria-live="polite"></div><p id="msg-empty" hidden>Envía el primer mensaje a '+esc(u.name)+'.</p></div>'+
    '<button type="button" id="msg-reply" hidden></button><div id="msg-status" role="status"></div><div id="msg-attachment" hidden></div>'+
    '<div class="msg-compose"><input type="file" hidden id="msg-file" accept="image/*,audio/*,video/*,.pdf,.xls,.xlsx,.doc,.docx,.ppt,.pptx,.csv,.txt,.zip,.rar,.7z,.json,.xml,.tsv">'+button("attach","paper","Adjuntar archivo, foto o audio")+
    '<textarea id="msg-text" rows="1" maxlength="2000" placeholder="Escribe un mensaje…" aria-label="Mensaje"></textarea>'+button("mic","mic","Grabar audio")+button("send","send","Enviar mensaje")+'</div>'+
    '<small class="msg-tip">Hasta 10 MB por archivo. Evita compartir datos de pacientes o contraseñas.</small>';
   q("back").onclick=()=>{if(!s.sending&&(s.file||s.rec||q("text").value.trim())&&!confirm("¿Descartar el borrador?"))return;close();list();};
   q("attach").onclick=()=>q("file").click();
   q("file").onchange=e=>{if(e.target.files[0])attach(s,e.target.files[0]);e.target.value="";};
   q("mic").onclick=()=>microphone(s);q("send").onclick=()=>send(s);q("older").onclick=()=>refresh(true);
   q("find").onclick=()=>find(s,false);q("pins").onclick=()=>find(s,true);
   q("reply").onclick=()=>{s.reply=null;q("reply").hidden=true;};
   q("text").oninput=()=>{s.nonce=null;if(q("text").value&&Date.now()-(s.typing||0)>2200){s.typing=Date.now();patch(s,{op:"typing"});}};
   q("text").onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&!matchMedia("(pointer:coarse)").matches){e.preventDefault();send(s);}};
   list();refresh();
  }
  q("self").onchange=e=>setPresence(e.target.value);controls();
  q("search").oninput=list;
  q("list").onclick=e=>{const b=e.target.closest("[data-contact]"),u=contacts.find(c=>c.id===b?.dataset.contact);if(u)open(u);};
  ui={list,refresh,dispose:close};list();directory();
 }
 async function share(p){
  try{
   const list=(await request()).contacts.filter(u=>u.payments);
   modal("Compartir factura "+p.invoice,'<p>Solo se comparte el acceso desde Control de pagos. El destinatario deberá iniciar sesión.</p><select class="input" id="recipient">'+options(list.map(u=>[u.id,u.name]),"")+'</select><button id="share-invoice" class="btn primary">Enviar</button><p id="share-info"></p>');
   if(!list.length){$("#share-info").textContent="Sin compañeros con permiso.";$("#share-invoice").disabled=true;}
   const nonce=crypto.randomUUID();
   $("#share-invoice").onclick=async e=>{
    const b=e.target;b.disabled=true;
    try{await request("/"+$("#recipient").value,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({invoice:p.id,content:"Factura compartida",nonce})});$("#modal").close();notify("Factura compartida.");}
    catch(err){$("#share-info").textContent=err.message;b.disabled=false;}
   };
  }catch(e){notify(e.message);}
 }
 return {start,render,leave,icon,share};
})();
