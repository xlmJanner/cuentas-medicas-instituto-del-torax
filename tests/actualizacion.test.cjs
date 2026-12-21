const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..","web",f),"utf8");
const E=require("../web/engine.js");
const {G,P,D}=Function("MedEngine",["gestion.js","portal.js","datos.js"].map(read).join("\n")+";return {G:Gestion,P:Mejoras,D:Datos}")(E);
const bill={invoice:"F1",description:"muestra",date:"2026-01-02",total:1000,advance:10,energy:0,tax:20,dispute:10,paid:""};
test("Neto, abono parcial, saldo, revisión, vencimiento y valores históricos",()=>{
 assert.equal(G.net(bill),960);
 const part={...bill,entries:[{date:"2026-02-03",amount:500}]};
 assert.equal(G.status(part),"Pago parcial");assert.equal(G.balance(part),460);
 assert.equal(G.status({...part,due:"2026-01-03"}),"Vencida");
 assert.equal(G.status({...part,review:true}),"En revisión");
 const old={...bill,paid:"2026-03-05"};
 assert.equal(G.received(old),960);
 assert.equal(G.balance(old),0);
 const extra={...bill,entries:[{amount:1000,date:"2026-02-11"}]};
 assert.equal(G.status(extra),"En revisión");assert.equal(G.balance(extra),0);assert.equal(G.delta(extra),-40);
 const rows=[part,old,{...part,description:"⟦Papelera⟧ registro"}];
 assert.equal(P.report(rows,"2026-02").cash,500n);assert.equal(P.report(rows,"2026-01").count,2);
 assert.equal(P.report(rows,"").cash,1460n);assert.equal(P.report(rows,"").balance,460n);
});
test("Importación en pesos colombianos, encabezados y validación por fila",()=>{
 const h=["Factura","Fecha factura","Valor total","Anticipos / copagos","Retención 2 %","Abonos"],row=["a-35","06/01/2026","$ 1.000","100","","2026-01-06:500|2026-01-08:380"];
 const [p]=G.parseRows([h,row],[]);assert.equal(G.net(p),880);assert.equal(G.received(p),880);
 assert.throws(()=>G.parseRows([h,row,row],[]),/Fila 3/);
 assert.throws(()=>G.parseRows([h,row],[p]),/repetida/);
 assert.throws(()=>G.parseRows([h,["AA","30/02/2026",1]],[]),/Fecha/);
});
test("Comparar versiones, separar apellidos, cursos de vida y división",()=>{
 const a=E.makeBase([["ID","A"],["01","A"],["02","B"]],"a"),b=E.makeBase([["ID","A"],["01","C"],["03","D"]],"b");
 assert.deepEqual(D.compareSheets(a,b,0,0).r.map(r=>r[1]),["Modificado","Eliminado","Agregado"]);
 assert.deepEqual(D.names("Ana María Pérez Ruiz",2).slice(0,2),["Ana María","Pérez Ruiz"]);
 assert.deepEqual(["5","6","12","18","29","60",""].map(D.stage),["Primera infancia","Infancia","Adolescencia","Juventud","Adultez","Vejez","Revisar"]);
 assert.equal(D.partition([["a"],["b"],["a"]],0,0).length,2);
 assert.equal(D.partition([["a"],["b"],["a"]],0,2)[1][1].length,1);
});
test("Worker real con dos y tres archivos, ceros iniciales y datos repetidos",()=>{
 const out=[];
 const ctx=vm.createContext({postMessage:d=>out.push(d),self:{}});
 const run=file=>vm.runInContext(read(file.split("?")[0]),ctx);
 ctx.importScripts=(...files)=>files.forEach(run);run("calculo.js");
 const a=E.makeBase([["Afiliado Número","Nombre"],["00.1","ANA"],["001","LUIS"],["01","José"]],"uno"),b=E.makeBase([["Ext Identification Num Id","Nombre"],["001","Ana"],["0 1","JOSE"]],"dos");
 const config={keys:[{a:0,b:0}],fields:[{a:1,b:1,mode:"text"}],clean:true};
 ctx.self.onmessage({data:{kind:"pair",sources:[a,b],config}});
 assert.equal(out.at(-1).value[0].status,"duplicate");assert.equal(out.at(-1).value[1].status,"equal");
 const sources=[a,b,b].map(base=>({base,key:0,field:1,extra:null}));
 ctx.self.onmessage({data:{kind:"many",config:{mode:["text"],clean:true},sources}});
 assert.equal(out.at(-1).value[0].status,"Clave repetida");assert.equal(out.at(-1).value[1].check,"Coincide");
});
test("Progreso de 50.000 filas y ejecución del informe de asistencia",()=>{
 const out=[],ctx=vm.createContext({postMessage:d=>out.push(d),self:{}});
 const run=file=>vm.runInContext(read(file.split("?")[0]),ctx);ctx.importScripts=(...files)=>files.forEach(run);run("calculo.js");
 const a=E.makeBase([["Documento","Fecha"],...Array.from({length:25000},(_,i)=>[String(i),"20260201"])],"a");
 ctx.self.onmessage({data:{kind:"pair",sources:[a,a],config:{keys:[{a:0,b:0}],fields:[]}}});
 assert.equal(out.at(-1).value.length,25000);assert.ok(out.some(d=>d.progress>=50));
 const base=E.makeBase([["Documento","Fecha"],["001","20260201"]],"x");
 ctx.self.onmessage({data:{kind:"att",sources:[1,2,3].map(()=>({doc:0,name:-1,type:-1,auth:1,visit:-1,base})),config:{expand:false}}});
 assert.equal(out.at(-1).value.total,1);
});
test("Instalación y referencias de la versión de producción",()=>{
 const manifest=JSON.parse(read("manifest.webmanifest"));assert.equal(manifest.display,"standalone");
 for(const icon of manifest.icons.filter(i=>i.type==="image/png")){
  const data=fs.readFileSync(path.join(__dirname,"..","web",icon.src));
  assert.equal(icon.sizes,data.readUInt32BE(16)+"x"+data.readUInt32BE(20));
 }
 const index=read("login.html"),access=read("acceso-menu.js");
 const version=index.match(/portal-version" content="([^"]+)"/)[1];assert.ok(access.includes('version="'+version+'"'));
 for(const item of access.matchAll(/"([a-z-]+\.js)"/g))assert.ok(read(item[1]).length);
 assert.doesNotMatch(index,/test\.js/);
});
