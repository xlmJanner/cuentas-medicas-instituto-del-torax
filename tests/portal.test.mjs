import assert from "node:assert/strict";
import test from "node:test";
import { fixture,testToken } from "./fixtures.mjs";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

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

test("Activación única, acceso, perfil editable y permisos delegados",async()=>{
 const {worker,env,db}=await fixture(),base="https://portal.test";
 const request=async(path,data,token,method)=>{const r=await worker.fetch(new Request(base+path,{method:method||(data?"POST":"GET"),headers:{"Origin":"https://xlmjanner.github.io","Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(data?{body:JSON.stringify(data)}:{})}),env);return [r.status,await r.json()];};
 const password="Ejemplo seguro largo 2026";
 assert.equal((await request("/api/activar",{code:testToken,password}))[0],200);
 assert.equal((await request("/api/activar",{code:testToken,password}))[0],403);
 const [status,s]=await request("/api/login",{username:"admin",password});assert.equal(status,200);
 assert.equal((await request("/api/perfil",{name:"Dirección",username:"admin.ips",email:"prueba@example.test",current:password},s.token,"PATCH"))[0],200);
 assert.equal((await request("/api/login",{username:"prueba@example.test",password}))[0],200);
 assert.equal((await request("/api/login",{username:"admin",password}))[0],401);
 const [created,c]=await request("/api/usuarios",{name:"Equipo",username:"equipo",email:"equipo@example.test",level:5},s.token);assert.equal(created,200);
 assert.equal((await request("/api/activar",{code:c.code,password}))[0],200);
 const [,low]=await request("/api/login",{username:"equipo",password});assert.equal((await request("/api/usuarios",null,low.token))[0],403);
 assert.equal((await request("/api/permiso/exportacion",null,low.token))[0],403);
 assert.equal((await request("/api/salir",{},s.token))[0],200);assert.equal((await request("/api/sesion",null,s.token))[0],401);db.close();
});
