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
