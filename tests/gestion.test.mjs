import {fixture,testToken} from "./fixtures.mjs";
import {readFile} from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";

async function account(t){
 const {db,env,worker}=await fixture();t.after(()=>db.close());
 for(const file of ["0002_mensajes","0003_chat"])db.exec(await readFile(new URL("../drizzle/"+file+".sql",import.meta.url),"utf8"));
 const files=new Map();
 env.CHAT={put:async(k,v)=>{files.set(k,v);return {key:k};},get:async k=>files.has(k)?{arrayBuffer:async()=>files.get(k),body:files.get(k)}:null};
 let token="";
 async function api(path,data,method=data?"POST":"GET",status=200){
  const form=data instanceof FormData;
  const r=await worker.fetch(new Request("https://prueba.test/api/"+path,{method,headers:{Authorization:"Bearer "+token,...form?{}:{"Content-Type":"application/json"}},body:form?data:JSON.stringify(data)}),env);
  const value=r.headers.get("Content-Type").includes("json")?await r.json():await r.text();
  assert.equal(r.status,status,path+" "+JSON.stringify(value).slice(0,120));return value;
 }
 const password="Clave ficticia local";
 await api("activar",{password,code:testToken});
 const login=async(username="admin",code)=>token=(await api("login",{username,password,code})).token;
 const admin=await login();
 async function add(username,level){
  const {code}=await api("usuarios",{name:username,email:username+"@example.test",username,level});
  await api("activar",{password,code});
  return (await api("usuarios")).users.find(x=>x.username===username).id;
 }
 return {api,db,files,password,login,add,admin,use:t=>token=t};
}
const bill={invoice:"X-01",date:"2026-10-02",due:"2026-11-02",total:2000,advance:50,energy:10,tax:40,dispute:100,entries:[{date:"2026-11-01",amount:500}]};
test("Abonos, glosas, historial, versiones y fecha del último pago",async t=>{
 const {api}=await account(t);
 const {payment:p}=await api("pagos",bill);assert.equal(p.paid,"");
 const path="pagos/"+p.id;
 await api(path,{...p,entries:[{date:"2026-10-01",amount:30}]},"PATCH",400);
 const {payment:q}=await api(path,{...p,entries:[{date:"2026-11-03",amount:1300},...p.entries]},"PATCH");
 assert.equal(q.paid,"2026-11-03");assert.equal(q.entries[0].amount,500);
 await api(path,p,"PATCH",409);
 const {versions}=await api("versiones/"+q.id);
 assert.equal(versions.length,2);assert.equal(versions[1].entries.length,1);assert.equal(versions[1].dispute,100);
});
test("Pendientes rechaza nuevas cargas y conserva los archivos previos de cada titular",async t=>{
 const {api,add,login,admin,use,files,db}=await account(t);
 await add("colega",3);
 const {id}=await api("pendientes",{title:"Cuenta",due:"2026-12-20",priority:"Media",steps:[{label:"Revisar",done:false}]});
 const base="pendientes/"+id,docs="soportes/"+base;
 await api(base,{snooze:"2026-12-21",version:1},"PATCH");
 await api(base,{steps:[{label:"Revisar",done:true}],version:2},"PATCH");
 const task=(await api("pendientes")).tasks[0];assert.equal(task.snooze,"2026-12-21");assert.equal(task.steps[0].done,true);
 assert.equal(task.hasFiles,false);
 const form=new FormData();form.append("file",new Blob(["texto de prueba"]),"tarea.pdf");
 await api(docs,form,"POST",403);
 assert.equal(files.size,0);assert.deepEqual((await api(docs)).files,[]);
 // Preparar un archivo anterior con el mismo cifrado en la base local de prueba.
 const {payment}=await api("pagos",bill);
 await api("soportes/pagos/"+payment.id,form);
 db.prepare("UPDATE portal_documents SET kind='pendientes',parent=? WHERE parent=?").run(id,payment.id);
 const previous=await api(docs);
 assert.equal(previous.edit,false);assert.equal(previous.manage,true);
 assert.equal((await api("pendientes")).tasks[0].hasFiles,true);
 await api(docs,form,"POST",403);assert.equal(files.size,1);
 const key=docs+"/"+previous.files[0].id;assert.equal(await api(key),"texto de prueba");
 assert.ok(!Buffer.from([...files.values()][0]).includes("texto de prueba"));
 await login("colega");await api(key,undefined,"GET",404);assert.deepEqual((await api("pendientes")).tasks,[]);
 await api(base,{restore:true,version:3},"PATCH",409);use(admin);
 await api(key,undefined,"DELETE");await api(key,undefined,"GET",404);await api(key,{},"PATCH");
 await api(base,undefined,"DELETE");assert.equal((await api("pendientes")).tasks.length,0);
 const {tasks}=await api("pendientes?papelera=1");await api(base,{restore:true,version:tasks[0].version},"PATCH");
 assert.equal(await api(key),"texto de prueba");
});
test("Restricciones de nivel, revocación y cierre por inactividad",async t=>{
 const {api,add,login,admin,use,db}=await account(t);
 const uid=await add("cuentas",3),old=await login("cuentas");use(admin);
 await api("restricciones",{uid,denied:["pago_editar","mensajes","exportacion"]},"PATCH");
 use(old);await api("sesion",undefined,"GET",401);await login("cuentas");
 await api("pagos",bill,"POST",403);await api("permiso/exportacion",undefined,"GET",403);
 await api("chat",undefined,"GET",403);
 await api("seguridad",{action:"idle",idle:5});
 db.exec("UPDATE portal_activity SET last=last-400");await api("sesion",undefined,"GET",401);
 use(admin);await api("seguridad",{action:"revoke"});
});
test("Verificación en dos pasos con autenticador y recuperación",async t=>{
 const {api,password,login}=await account(t);
 const {secret,ticket}=await api("seguridad",{action:"enroll",password});
 const bits=Array.from(secret,c=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5,"0")).join("");
 const bytes=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2))),counter=Buffer.alloc(8);
 counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac("sha1",bytes).update(counter).digest(),code=String((h.readUInt32BE(h[19]&15)&2147483647)%1000000).padStart(6,"0");
 const {recovery}=await api("seguridad",{action:"enable",ticket,password,code});
 assert.equal((await api("seguridad")).mfa,true);
 const first=await api("login",{username:"admin",password});assert.equal(first.factorRequired,true);assert.equal(first.token,undefined);
 await api("login",{username:"admin",password,code},"POST",403);
 assert.ok(await login("admin",recovery));assert.equal((await api("seguridad")).mfa,false);
});
test("Respaldo automático sin claves y sin copias duplicadas del día",async t=>{
 const {api,files}=await account(t);await api("pagos",bill);
 await api("seguridad",{action:"backup"});const n=files.size;assert.ok(n>=2);
 await api("seguridad",{action:"backup"});assert.equal(files.size,n);
 assert.equal((await api("seguridad")).backup.records,2);
});
test("Respuestas, reacciones, búsqueda, edición, mensajes fijados y reglas de acceso",async t=>{
 const {api,add,login,use,admin}=await account(t);
 const a=await add("primera",2),b=await add("segunda",5);
 const {payment}=await api("pagos",bill),route="chat/"+a,send={nonce:crypto.randomUUID(),content:"Abrir",invoice:payment.id};
 await api("chat/"+b,send,"POST",403);
 const {id}=await api(route,send);
 const {stamp}=await api(route);await login("primera");
 await api("chat/admin",{op:"edit",id,text:"cambio"},"PATCH",403);
 await api("chat/admin",{op:"react",id,emoji:"✅"},"PATCH");
 await api("chat/admin",{op:"pin",id,pin:true},"PATCH");
 await api("chat/admin",{op:"typing"},"PATCH");
 await api("chat/admin",{reply:id,content:"De acuerdo",nonce:crypto.randomUUID()});
 use(admin);
 const page=await api(route+"?after="+id+"&first="+id+"&since="+stamp);assert.equal(page.changes[0].reactions[0].n,1);assert.equal(page.messages[0].quote,"Abrir");assert.equal(page.typing,"primera");
 assert.equal((await api(route+"?fijos=1")).messages.length,1);
 await api(route,{op:"edit",id,text:"revisada"},"PATCH");
 assert.equal((await api(route+"?buscar=revisada")).messages.length,1);
 await api(route,{op:"delete",id},"PATCH");
 assert.equal((await api(route+"?buscar=revisada")).messages.length,0);
});
test("La pantalla de acceso solicita una sola copia diaria y no expone sus datos",async t=>{
 const {env,worker,db}=await fixture();t.after(()=>db.close());
 const files=new Map(),jobs=[];
 env.CHAT={put:async(k,v)=>{files.set(k,v);return {key:k};},get:async k=>({arrayBuffer:async()=>files.get(k)})};
 for(let i=0;i<2;i++){
  const res=await worker.fetch(new Request("https://prueba.test/api/estado"),env,{waitUntil:job=>jobs.push(job)});
  await Promise.all(jobs);assert.deepEqual(Object.keys(await res.json()).sort(),["disponible","recoveryEnabled","version"]);
 }
 assert.equal(files.size,1);
 assert.ok(db.prepare("select finished from portal_backup").get().finished>0);
});
