import assert from "node:assert/strict";
import test from "node:test";
import { fixture,testToken } from "./fixtures.mjs";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("El vínculo y la cuenta activa son obligatorios en las rutas protegidas",async()=>{
  const {worker,env,db}=await fixture();
  const url="https://portal.example.test";
  const admin={id:"propietario-verificado",email:env.PORTAL_OWNER_EMAIL};
  const saved={}; let cookie="";
  async function call(path,{method="GET",user,body,origin=url,withLink=true}={}){
    const h={};
    if(withLink && cookie)h.Cookie=cookie;
    if(user){h["oai-authenticated-user-id"]=user.id;h["oai-authenticated-user-email"]=user.email;}
    if(body){h.Origin=origin;h["Content-Type"]="application/json";}
    return worker.fetch(new Request(url+path,{method,headers:h,...(body?{body:JSON.stringify(body)}:{})}),env);
  }
  assert.equal((await call("/api/usuarios",{user:admin})).status,403);
  assert.equal((await call("/api/vinculo",{method:"POST",body:{token:"x"}})).status,403);
  assert.equal((await call("/api/vinculo",{method:"POST",body:{token:testToken},origin:"https://ajeno.example.test"})).status,403);
  const opened=await call("/api/vinculo",{method:"POST",body:{token:testToken}});
  assert.equal(opened.status,200);
  assert.match(opened.headers.get("set-cookie"),/HttpOnly; Secure; SameSite=Lax/);
  cookie=opened.headers.get("set-cookie").split(";")[0];
  assert.equal((await call("/api/sesion")).status,401);
  assert.match(await (await call("/")).text(),/Iniciar sesión con ChatGPT/);
  assert.equal((await call("/api/sesion",{user:{id:"persona-ajena",email:"otra@example.test"}})).status,403);
  const root=await (await call("/api/sesion",{user:admin})).json();
  assert.equal(root.username,"admin"); assert.equal(root.level,1);
  const home=await (await call("/",{user:admin})).text();
  assert.match(home,/Contrato EPS SURA/);assert.match(home,/src="\/usuarios.js"/);
  assert.doesNotMatch(home,/\{\{[A-Z]+\}\}/);
  for(let n=1;n<=5;n++){
    const person={id:"identidad-"+n,email:"persona"+n+"@example.test"};
    const res=await call("/api/usuarios",{user:admin,method:"POST",body:{name:"Persona "+n,username:"persona"+n,email:person.email,level:n}});
    assert.equal(res.status,201);saved[n]=person;
    assert.equal((await (await call("/api/sesion",{user:person})).json()).level,n);
  }
  for(let n=1;n<=5;n++){
    for(const [path,max] of Object.entries({"/cruce.js":4,"/exportar.js":3,"/usuarios.js":2,"/api/usuarios":2,"/api/permiso/consulta":5,"/api/permiso/cruce":4,"/api/permiso/exportacion":3})){
      const res=await call(path,{user:saved[n]});assert.equal(res.status,n<=max?200:403,"Nivel "+n+" "+path);
    }
    const page=await (await call("/",{user:saved[n]})).text();
    assert.equal(page.includes('src="/exportar.js"'),n<=3);assert.equal(page.includes('src="/cruce.js"'),n<=4);
  }
  const getUsers=async user=>(await (await call("/api/usuarios",{user})).json()).users;
  const coordUsers=await getUsers(saved[2]);assert.ok(coordUsers.every(u=>u.level>=3));assert.equal(coordUsers.length,3);
  for(const lvl of [1,2,3,4,5]){
    const res=await call("/api/usuarios",{user:saved[2],method:"POST",body:{name:"Equipo",username:"equipo"+lvl,email:"equipo"+lvl+"@example.test",level:lvl}});
    assert.equal(res.status,lvl>=3?201:403);
  }
  assert.equal((await call("/api/usuarios",{user:saved[5],method:"POST",body:{name:"Sin permiso",username:"fallo",email:"x@example.test",level:1}})).status,403);
  assert.equal((await call("/api/usuarios",{user:admin,method:"POST",body:{name:"Duplicado",username:"otro",email:saved[5].email.toUpperCase(),level:5}})).status,409);
  const five=coordUsers.find(v=>v.level===5),payload={name:"Consulta",active:true,version:five.version,level:1};
  const patch=(id,user,body)=>call("/api/usuarios/"+id,{user,method:"PATCH",body});
  assert.equal((await patch(five.id,saved[2],payload)).status,403);
  assert.equal((await patch("admin",admin,payload)).status,403);
  assert.equal((await patch(five.id,saved[2],{...payload,active:false,level:5})).status,200);
  assert.equal((await call("/api/permiso/consulta",{user:saved[5]})).status,403);
  assert.equal((await patch(five.id,admin,{...payload,level:3})).status,409);
  assert.equal((await patch(five.id,admin,{...payload,level:3,version:2})).status,200);
  assert.equal((await call("/exportar.js",{user:saved[5]})).status,200);
  const imposter={id:"otra-identidad",email:env.PORTAL_OWNER_EMAIL};
  assert.equal((await call("/api/sesion",{user:imposter})).status,403);
  assert.equal((await call("/api/sesion",{user:admin,withLink:false})).status,403);
  assert.equal((await call("/api/permiso/no-existe",{user:admin})).status,403);
  assert.equal((await call("/api/sesion",{user:admin})).headers.get("cache-control"),"private, no-store, max-age=0");
  db.close();
});

test("Ejemplos EPS SURA, consulta exacta, cruce y exportación local", async()=>{
  const sandbox=vm.createContext({TextEncoder,TextDecoder,Blob});
  for(const file of ["engine.js","files.js","cruce.js","exportar.js"]){
    vm.runInContext(await readFile(new URL("../web/"+file,import.meta.url),"utf8"),sandbox);
  }
  const {MedEngine:E,MedFiles:F}=sandbox,bases=E.demoBases(),cfg=E.suggest(bases),results=E.reconcile(bases,cfg);
  assert.ok(bases.every(b=>b.rows.every(r=>r.v[2]==="EPS SURA")));
  assert.equal(E.matchesRows(bases[0],0,"DEMO-0012",false).length,1);
  assert.equal(E.matchesRows(bases[1],0,"DEMO-0012",false).length,0);
  assert.equal(E.counts(results).both,8); assert.equal(E.counts(results).different,3);
  const csv=await F.csvReport(E.reportRows(results,bases,cfg)).text();assert.match(csv,/EPS SURA/);
  assert.ok(F.xlsxReport(E.reportRows(results,bases,cfg)).size>500);
});
