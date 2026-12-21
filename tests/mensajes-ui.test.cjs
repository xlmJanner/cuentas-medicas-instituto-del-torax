const fs=require("node:fs"),assert=require("node:assert/strict"),test=require("node:test");
const src=fs.readFileSync(__dirname+"/../web/mensajes.js","utf8");
test("contactos, texto, adjunto, grabación previa y cierre de micrófono",async()=>{
 let stopped=false,selected,send,recorded;
 const nodes={};
 const elem=()=>({value:"",isConnected:true,disabled:false,classList:{add(){},remove(){}},setAttribute(){},append(){},prepend(){},insertAdjacentHTML(){},replaceChildren(){},insertBefore(){},querySelector:q,querySelectorAll:()=>[],click(){}});
 const q=id=>nodes[id]??=elem();
 const doc={createElement:elem,querySelector:()=>null,hidden:false},root={...elem(),querySelector:q};
 const api={request:async(path,options)=>{
  if(path==="/api/chat")return {contacts:[{id:"peer",username:"ana",name:"Ana",unread:1}]};
  assert.ok(path.startsWith("/api/chat/peer"));
  if(options?.method==="POST"){send=options.body;return {id:2};}
  if(options?.method==="PATCH")return {};
  return {messages:[],more:false};
 }};
 const mic={mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop(){stopped=true;}}]})}};
 class Recorder{
  static isTypeSupported(){return true;}
  start(){this.state="recording";recorded=true;}
  stop(){this.state="inactive";this.ondataavailable({data:new Blob(["123"],{type:"audio/webm"})});this.onstop();}
 }
 const chat=Function("Portal","document","esc","navigator","window","MediaRecorder",src+";return Mensajes")(api,doc,String,mic,{MediaRecorder:Recorder},Recorder);
 chat.render(root);await new Promise(setImmediate);
 assert.match(q("#msg-list").innerHTML,/Ana/);
 q("#msg-list").onclick({target:{closest:()=>({dataset:{contact:"peer"}})}});
 await new Promise(setImmediate);
 q("#msg-text").value="Hola";await q("#msg-send").onclick();assert.equal(send.get("content"),"Hola");
 const file=new File(["test"],"prueba.pdf");q("#msg-file").onchange({target:{files:[file]}});
 await q("#msg-send").onclick();assert.equal(send.get("file").name,"prueba.pdf");
 send=null;await q("#msg-mic").onclick();assert.ok(recorded);await q("#msg-mic").onclick();
 assert.ok(stopped);assert.equal(send,null);
 await q("#msg-send").onclick();assert.equal(send.get("file").type,"audio/webm");
 stopped=false;await q("#msg-mic").onclick();chat.leave();assert.ok(stopped);
});
test("grupo, lectura solo en primer plano, presencia y avisos",async()=>{
 let focused=false,read=0,refresh,receipt,silenced=false,failChange=false;
 const nodes={},q=id=>nodes[id]??=elem();
 function elem(){return {value:"",scrollHeight:50,clientHeight:50,scrollTop:0,isConnected:true,classList:{add(){},remove(){}},append(el){if(el?.className==="msg-receipt")receipt=el;},setAttribute(){},querySelector:q};}
 const doc={createElement:elem,hidden:false,hasFocus:()=>focused,querySelector:id=>id.startsWith("#msg-")?q(id):null,addEventListener(){}};
 const api={request:async(path,opts)=>{
  if(path.startsWith("/api/chat/presencia")){assert.equal(opts.method,"PATCH");if(failChange)throw Error("Sin conexión");return {muted:silenced=JSON.parse(opts.body).muted};}
  if(path.startsWith("/api/chat/familia")){
   if(opts?.method==="PATCH"){read++;return {};}
   return {me:"uno",messages:path.includes("?")?[]:[{id:1,sender:"uno",content:"Hola",created:1},{id:2,sender:"dos",author:"Ana",content:"Buenos días",created:2}],readers:focused?[{joined:0,upto:1}]:[]};
  }
  return {me:"uno",muted:silenced,group:{id:"familia",name:"Familia Instituto del Tórax",group:true,members:2,unread:1},contacts:[{id:"dos",name:"Ana",username:"ana",presence:"away",unread:0}]};
 }};
 const chat=Function("Portal","document","esc","navigator","window","setInterval",src+";return Mensajes")(api,doc,String,{},{addEventListener(){}},cb=>refresh=cb);
 chat.start();chat.render(elem());await new Promise(setImmediate);
 assert.match(q("#msg-list").innerHTML,/Familia Instituto del Tórax.*Ausente/);
 q("#msg-list").onclick({target:{closest:()=>({dataset:{contact:"familia"}})}});
 await new Promise(setImmediate);assert.equal(read,0);assert.match(receipt.textContent,/Sin leer/);
 focused=true;refresh();await new Promise(setImmediate);
 assert.equal(read,1);assert.match(receipt.textContent,/Leído por 1/);
 const self=q("#msg-self");
 assert.equal(self.value,"online");assert.ok(!self.disabled);
 const choose=async value=>{self.value=value;await self.onchange({target:self});await new Promise(setImmediate);};
 await choose("muted");assert.equal(silenced,true);assert.equal(self.value,"muted");
 refresh();await new Promise(setImmediate);assert.equal(self.value,"muted");
 failChange=true;await choose("online");assert.equal(self.value,"muted");assert.match(q("#msg-notice").textContent,/Sin conexión/);
 failChange=false;await choose("online");assert.equal(silenced,false);assert.equal(self.value,"online");assert.equal(q("#msg-notice").textContent,"");
});

test("Mensajes conserva No molestar sin controles ni permisos de avisos",()=>{
 assert.doesNotMatch(src,/msg-mute|msg-controls/);
 assert.match(src,/<select id="msg-self"[^>]*><option value="online">En línea<\/option><option value="muted">No molestar<\/option><\/select>/);
 assert.doesNotMatch(src,/msg-alert|msg-test|Activar avisos|Desactivar avisos|Probar aviso|Notification|pushManager|\/push/);
 assert.doesNotMatch(fs.readFileSync(__dirname+"/../web/mensajes-sw.js","utf8"),/showNotification/);
});
test("contador fuera de Mensajes cada 1,5 segundos y al volver, sin descargar conversaciones",async()=>{
 let tick,ms,now=50000,unread=2;
 const events={},paths=[],badge={setAttribute(){}},nav={querySelector:()=>badge};
 const doc={hidden:false,querySelector:q=>q.includes("data-nav")?nav:null,addEventListener:(e,f)=>events[e]=f};
 const api={request:async path=>{paths.push(path);return path.includes("resumen=1")?{unread}:{contacts:[]};}};
 const chat=Function("Portal","document","window","setInterval","Date",src+";return Mensajes")(api,doc,{addEventListener:(e,f)=>events[e]=f},(cb,n)=>{tick=cb;ms=n;},{now:()=>now});
 chat.start();await new Promise(setImmediate);
 assert.equal(ms,1500);now+=ms;tick();tick();await new Promise(setImmediate);
 assert.equal(paths.length,2);assert.equal(paths.at(-1),"/api/chat?resumen=1");
 assert.equal(badge.textContent,"2");assert.equal(badge.hidden,false);
 doc.hidden=true;now+=ms;tick();assert.equal(paths.length,2);
 doc.hidden=false;unread=3;events.visibilitychange();await new Promise(setImmediate);
 assert.equal(badge.textContent,"3");
 unread=0;events.online();await new Promise(setImmediate);assert.equal(badge.hidden,true);
});
