import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {fixture,testToken} from "./fixtures.mjs";
test("Mensajes personales, adjuntos, lectura, paginación y aislamiento",async t=>{
 const {worker,env,db}=await fixture();t.after(()=>db.close());
 db.exec(await readFile(new URL("../drizzle/0002_mensajes.sql",import.meta.url),"utf8"));
 const files=new Map();env.CHAT={put:(k,v)=>files.set(k,v),get:k=>({body:files.get(k)}),delete:async k=>files.delete(k)};
 let token="";
 const call=async(path,data,status=200,method=data?"POST":"GET")=>{
  const form=data instanceof FormData;
  const res=await worker.fetch(new Request("https://portal.test/api/"+path,{method,headers:{Authorization:"Bearer "+token,...(form?{}:{"Content-Type":"application/json"})},body:form?data:JSON.stringify(data)}),env);
  const value=res.headers.get("Content-Type").startsWith("application/json")?await res.json():await res.text();
  assert.equal(res.status,status,path+" "+JSON.stringify(value).slice(0,100));return value;
 };
 const password="Cuenta ficticia 2026!";
 await call("activar",{code:testToken,password});await call("chat",undefined,401);
 const login=async username=>token=(await call("login",{username,password})).token;
 const admin=await login("admin");
 for(const username of ["uno","dos"]){
  const {code}=await call("usuarios",{name:username,username,email:username+"@demo.test",level:5});
  await call("activar",{code,password});
 }
 const a=await login("uno"),list=(await call("chat")).contacts;
 assert.equal(list.length,2);assert.ok(!JSON.stringify(list).includes("@"));
 const peer=list.find(u=>u.username==="dos").id,route="chat/"+peer;
 const msg={content:"Prueba",nonce:crypto.randomUUID()};
 const first=await call(route,msg);assert.deepEqual(await call(route,msg),first);
 const upload=async(name,mime,status=200)=>{
  const form=new FormData();form.append("nonce",crypto.randomUUID());form.append("content","Hola");form.append("file",new Blob(["datos"],{type:mime}),name);
  return call(route,form,status);
 };
 await upload("no.html","text/html",415);
 const photo=await upload("foto.png","image/png");await upload("voz.webm","audio/webm");await upload("informe.xlsx","application/octet-stream");
 const path="chat/archivo/"+photo.id;
 assert.equal(await call(path),"datos");
 token=admin;assert.deepEqual((await call(route)).messages,[]);await call(path,undefined,404);
 await login("dos");
 const contact=(await call("chat")).contacts.find(u=>u.username==="uno");assert.equal(contact.unread,4);
 const back="chat/"+contact.id;
 assert.equal(await call(path),"datos");
 const {messages}=await call(back);assert.equal(messages.length,4);assert.equal(messages[2].mime,"audio/webm");
 await call(back,{through:messages.at(-1).id},200,"PATCH");
 assert.equal((await call("chat")).contacts.find(u=>u.username==="uno").unread,0);
 for(let i=0;i<52;i++)await call(back,{nonce:crypto.randomUUID(),content:"Prueba "+i});
 token=a;
 const page=await call(route);assert.equal(page.messages.length,50);assert.equal(page.more,true);
 assert.equal((await call(route+"?before="+page.messages[0].id)).messages.length,6);
 assert.equal((await call(route+"?after="+page.messages.at(-1).id)).messages.length,0);
 db.prepare("UPDATE portal_users SET active=0 WHERE id=?").run(peer);
 await call(route,undefined,404);await call(route,msg,404);
});
