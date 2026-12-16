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
 let focused=false,read=0,refresh,receipt,silenced=false;
 const nodes={},q=id=>nodes[id]??=elem();
 function elem(){return {value:"",scrollHeight:50,clientHeight:50,scrollTop:0,isConnected:true,classList:{add(){},remove(){}},append(el){if(el?.className==="msg-receipt")receipt=el;},setAttribute(){},querySelector:q};}
 const doc={createElement:elem,hidden:false,hasFocus:()=>focused,querySelector:id=>id.startsWith("#msg-")?q(id):null,addEventListener(){}};
 const api={request:async(path,opts)=>{
  if(path.startsWith("/api/chat/presencia"))return {muted:silenced=JSON.parse(opts.body).muted};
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
 await q("#msg-mute").onclick();assert.equal(silenced,true);assert.match(q("#msg-self").textContent,/silenciados/);
});
test("aviso del sistema sin contenido del mensaje",async()=>{
 const events={};let note,task;
 const self={addEventListener:(k,f)=>events[k]=f,registration:{showNotification:async(t,o)=>note=o}};
 Function("self",fs.readFileSync(__dirname+"/../web/mensajes-sw.js","utf8"))(self);
 events.push({data:"contenido sensible",waitUntil:p=>task=p});await task;
 assert.match(note.body,/mensajes nuevos/);assert.doesNotMatch(JSON.stringify(note),/sensible/);
});
test("Windows: prueba local y respaldo en segundo plano sin repetir avisos ni saltar No molestar",async()=>{
 const nodes={},q=id=>nodes[id]??=elem();
 function elem(){return {value:"",isConnected:true,setAttribute(){},querySelector:q};}
 const doc={hidden:true,querySelector:id=>id.startsWith("#msg-")?q(id):null,addEventListener(){}};
 let incoming=10,muted=false,tick,now=100000,listener;
 const api={request:async(path,opts)=>{
  if(path==="/api/chat/push/prueba")return {accepted:false};
  if(path==="/api/chat/push")return {key:"A".repeat(87)};
  return {me:"uno",muted,contacts:[{id:"dos",name:"Ana",username:"ana",incoming,unread:1}]};
 }};
 const notes=[],values=new Map();
 const reg={pushManager:{getSubscription:async()=>null,subscribe:async()=>({endpoint:"demo"})},showNotification:async(t,o)=>notes.push(o)};
 const nav={serviceWorker:{register:async()=>reg,ready:Promise.resolve(reg),addEventListener:(k,cb)=>listener=cb}};
 const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const Notification={permission:"granted"};
 const chat=Function("Portal","document","esc","navigator","window","setInterval","setTimeout","Date","localStorage","Notification",src+";return Mensajes")(api,doc,String,nav,{Notification,addEventListener(){}},cb=>tick=cb,cb=>cb(),{now:()=>now},storage,Notification);
 chat.start();chat.render(elem());await new Promise(setImmediate);
 await q("#msg-alert").onclick();assert.equal(q("#msg-test").hidden,false);
 await q("#msg-test").onclick();assert.equal(notes[0].tag,"torax-prueba");
 const run=async()=>{now+=11000;tick();await new Promise(setImmediate);};
 await run();assert.equal(notes.length,1);
 incoming++;await run();assert.equal(notes[1].tag,"torax-chat");
 await run();assert.equal(notes.length,2);
 now++;listener({data:"aviso-recibido"});incoming++;await run();assert.equal(notes.length,2);
 muted=true;incoming++;await run();assert.equal(notes.length,2);
});
