import test from "node:test";
import assert from "node:assert/strict";
import {fixture,testToken} from "./fixtures.mjs";
test("Contraseña temporal, vigencia, permisos y revocación",async t=>{
 const {worker,env,db}=await fixture();t.after(()=>db.close());
 async function api(path,data,token,status=200){
  const r=await worker.fetch(new Request("https://portal.test/api/"+path,{method:data?"POST":"GET",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:data?JSON.stringify(data):undefined}),env);
  const v=await r.json();assert.equal(r.status,status,path+" "+(v.error||""));return v;
 }
 const password="Solo para pruebas 1234",temporary="Temporal de prueba 123",replacement="Definitiva de prueba 456";
 const login=(username,pass=password,status=200)=>api("login",{username,password:pass},null,status);
 await api("activar",{code:testToken,password});
 const admin=(await login("admin")).token;
 const tokens={};
 for(const level of [1,2,3,4,5]){
  const username="test"+level;
  const {code}=await api("usuarios",{username,email:username+"@example.test",name:"Prueba",level},admin);
  await api("activar",{code,password});tokens[level]=(await login(username)).token;
 }
 const users=(await api("usuarios",null,admin)).users;
 const change=(user,token,status,current=password)=>{const u=users.find(v=>v.username===user);return api("usuarios/"+u.id+"/contrasena",{current,temporary,version:u.version},token,status)};
 await change("admin",admin,403);
 await change("test1",tokens[2],409);
 await change("admin",tokens[2],409);
 await change("test2",tokens[2],403);
 await change("test5",tokens[3],403);
 await change("test5",tokens[2],403,"incorrecta");
 await change("test5",tokens[2],200);
 await api("sesion",null,tokens[5],401);
 await login("test5",password,401);
 assert.deepEqual(await login("test5",temporary),{changeRequired:true});
 await api("login",{username:"test5",password:temporary,replacement:temporary},null,400);
 const r=await api("login",{username:"test5",password:temporary,replacement});
 assert.ok(r.token);await api("sesion",null,r.token);
 await login("test5",temporary,401);assert.ok((await login("test5",replacement)).token);
 await change("test5",tokens[2],409);
 await change("test1",admin,200);
 assert.deepEqual(await login("test1",temporary),{changeRequired:true});
 const original=Date.now;
 try{Date.now=()=>original()+86401000;await login("test1",temporary,403);}finally{Date.now=original}
});
