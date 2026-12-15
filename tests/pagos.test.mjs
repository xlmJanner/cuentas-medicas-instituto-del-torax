import assert from "node:assert/strict";
import test from "node:test";
import {fixture,testToken} from "./fixtures.mjs";

test("Pagos compartidos y pendientes personales con edición y eliminación por propietario",async t=>{
 const {worker,env,db}=await fixture();
 t.after(()=>db.close());
 let token;
 async function request(path,data,status=200,method=data?"POST":"GET"){
   const response=await worker.fetch(new Request("https://portal.test/api/"+path,{
     method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(data)
   }),env);
   const obj=await response.json();
   assert.equal(response.status,status,path+" "+JSON.stringify(obj));
   return obj;
 }
 const password="Cuenta ficticia 2026!";
 await request("activar",{code:testToken,password});
 const login=async username=>{token=(await request("login",{username,password})).token;};
 await login("admin");
 const data={invoice:" f-22 ",date:"2026-01-01",description:"Prueba",total:1000,advance:10,tax:20,energy:0,dispute:0,paid:""};
 const {payment}=await request("pagos",data);
 await request("pagos",{...data,invoice:"F-22"},409);
 for(const fields of [{paid:"2025-12-31"},{total:29},{advance:-1},{tax:3.5},{date:"2026-02-29"}]){
   await request("pagos",{...data,...fields},400);
 }
 const path="pagos/"+payment.id;
 const updated=await request(path,{...payment,paid:"2026-01-02"},200,"PATCH");
 await request(path,payment,409,"PATCH");
 const task={title:"Revisar cobros",priority:"Alta",due:"2026-12-14"};
 await request("pendientes",{...task,due:"2026-02-30"},400);
 const {id}=await request("pendientes",task);
 const edit={...task,title:"↻ Mensual 31 · Revisar",due:"2027-01-31",priority:"Media",before:task};
 await request("pendientes/"+id,{...edit,due:"2026-02-30"},400,"PATCH");
 await request("pendientes/"+id,edit,200,"PATCH");
 await request("pendientes/"+id,edit,409,"PATCH");
 assert.equal((await request("pendientes")).tasks[0].title,edit.title);
 await request("salir",{});
 await login("admin");
 assert.deepEqual((await request("pagos")).payments,[updated.payment]);
 assert.equal((await request("pendientes")).tasks[0].done,0);
 await request("pendientes/"+id,{done:true},200,"PATCH");
 assert.equal((await request("pendientes")).tasks[0].done,1);
 for(const level of [2,3,4,5]){
   await login("admin");
   const username="nivel"+level;
   const {code}=await request("usuarios",{name:"Compañero",username,email:username+"@example.test",level});
   await request("activar",{code,password});
   await login(username);
   if(level===5)await request("pagos",undefined,403);
   else{
     assert.deepEqual((await request("pagos")).payments,[{...updated.payment,canEdit:false}]);
   }
   assert.deepEqual(await request("pendientes"),{tasks:[],scope:"personal"});
   await request("pendientes/"+id,edit,409,"PATCH");
   await request("pendientes/"+id,{done:false},404,"PATCH");
   await request("pendientes/"+id,undefined,404,"DELETE");
   const own=await request("pendientes",task);
   await request("pendientes/"+own.id,edit,200,"PATCH");
   const mine=(await request("pendientes")).tasks;
   assert.equal(mine.length,1);assert.equal(mine[0].title,edit.title);assert.equal(mine[0].canEdit,true);
   await request(path,updated.payment,level<=3?409:403,"PATCH");
   await request("pagos",data,level<=3?409:403);
   await login("admin");
   assert.deepEqual((await request("pendientes")).tasks.map(t=>t.id),[id]);
   await request("pendientes/"+own.id,undefined,404,"DELETE");
   await login(username);
   await request("pendientes/"+own.id,undefined,200,"DELETE");
   assert.deepEqual((await request("pendientes")).tasks,[]);
 }
});
