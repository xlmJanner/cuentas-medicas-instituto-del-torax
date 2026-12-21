const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..","web",f),"utf8");
const E=require("../web/engine.js");
const {G,D}=Function("MedEngine",["gestion.js","datos.js"].map(read).join("\n")+";return {G:Gestion,D:Datos}")(E);
const bill={invoice:"F1",description:"muestra",date:"2026-01-02",total:1000,advance:10,energy:0,tax:20,dispute:10,paid:""};
test("Los vencimientos antiguos no afectan el estado ni la importación de las facturas",()=>{
 assert.equal(G.net(bill),960);
 const part={...bill,entries:[{date:"2026-02-03",amount:500}]};
 assert.equal(G.status(part),"Pendiente");assert.equal(G.balance(part),460);
 assert.equal(G.status({...part,due:"2026-01-03"}),"Pendiente");
 const [imported]=G.parseRows([["Factura","Fecha factura","Valor total","Vencimiento"],["F1",bill.date,"1000","dato antiguo"]],[]);
 assert.equal(imported.invoice,bill.invoice);
 assert.equal("due" in imported,false);
 assert.equal(G.status({...part,review:true}),"Pendiente");
 const old={...bill,paid:"2026-03-05"};
 assert.equal(G.received(old),960);
 assert.equal(G.balance(old),0);
 const extra={...bill,review:true,paid:"2026-02-11",entries:[{amount:1000,date:"2026-02-11"}]};
 assert.equal(G.status(extra),"Pagada");assert.equal(G.paymentText(extra),"2026-02-11");assert.equal(G.balance(extra),0);assert.equal(G.delta(extra),-40);
 assert.equal(G.sum([part,old,bill],G.received),1460n);
 assert.equal(G.sum([part,old],G.balance),460n);
});
test("Inicio solo consulta tareas y mensajes, incluso al actualizar",async()=>{
 const paths=[],nodes={},q=s=>nodes[s]??={querySelector:()=>({})};
 const root={querySelector:q,isConnected:true};
 let tick;
 const api={chat:true,level:1,request:async p=>{paths.push(p);return {tasks:[{due:"2024-01-01"}],unread:5};}};
 const home=Function("Portal","document","setInterval",read("gestion.js")+";"+read("portal.js")+";return Mejoras")(api,{querySelectorAll:()=>[],hidden:false},fn=>tick=fn);
 home.dashboard(root);await new Promise(setImmediate);tick();await new Promise(setImmediate);
 assert.deepEqual(paths,["/api/pendientes","/api/chat?resumen=1","/api/pendientes"]);
 assert.doesNotMatch(root.innerHTML,/Facturación y recaudo|Últimos seis meses|totals/);
 assert.equal(q("#late-count").textContent,1);
 assert.equal(q("#unread-count").textContent,5);
});
test("Configuración conserva el tema por usuario y abre Seguridad",async()=>{
 const nodes={},db=new Map(),classes=new Set();
 const q=k=>nodes[k]??={setAttribute(n,v){this[n]=v},getAttribute(n){return this[n]}};
 const doc={body:{dataset:{uid:"ana"}},querySelector:q,documentElement:{classList:{toggle(name,v){if(v)classes.add(name);else classes.delete(name)}}}};
 const storage={getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,v)};
 let modalTitle,url;
 const actions=Function("document","localStorage","ic","modal","Portal","$","options","table",read("gestion.js")+";"+read("portal.js")+";return Mejoras")(doc,storage,String,name=>modalTitle=name,{request:async p=>{url=p;return {idle:15,sessions:[]}}},q,()=>"",()=>"");
 const root={querySelector:q};actions.settings(root);assert.equal(q("#night")["aria-checked"],"false");
 q("#night").onclick();assert.ok(classes.has("dark"));assert.equal(db.get("cm.ana.dark"),"true");
 doc.body.dataset.uid="otro";actions.settings(root);assert.ok(!classes.has("dark"));
 doc.body.dataset.uid="ana";actions.settings(root);assert.equal(q("#night")["aria-checked"],"true");
 await q("#sec").onclick();assert.equal(modalTitle,"Seguridad");assert.equal(url,"/api/seguridad");assert.match(q("#security").innerHTML,/Mis sesiones/);
 assert.match(read("app.js"),/navItem\("configuracion","Configuración"/);
 assert.match(read("workspace.js"),/if\(k==="configuracion"\)return Mejoras.settings/);
});
test("Solo las tablas de la guía se pueden ampliar y el calendario se retiró de las tareas",()=>{
 const portal=read("portal.js"),guide=read("guia-facturacion.js");
 assert.match(guide,/class="tbl-wrap guide948-scroll"/);
 assert.match(guide,/class="hero guide948-header"/);
 assert.match(portal,/if\(wrap.classList.contains\("guide948-scroll"\)\)\{[^}]*className="expand-table"/);
 assert.doesNotMatch(read("productividad.js"),/task-(?:cal|month|rate)|Calendario y cumplimiento mensual/);
 assert.match(read("productividad.js"),/id="task-day"/);
 assert.match(read("productividad.js"),/Cada mes/);
});
test("Importación en pesos colombianos, encabezados y validación por fila",()=>{
 const h=["Factura","Fecha factura","Valor total","Anticipos / copagos","Retención 2 %","Abonos"],row=["a-35","06/01/2026","$ 1.000","100","","2026-01-06:500|2026-01-08:380"];
 const [p]=G.parseRows([h,row],[]);assert.equal(G.net(p),880);assert.equal(G.received(p),880);
 const updated=[...h];updated[5]="Pagos registrados";assert.deepEqual(G.parseRows([updated,row],[]),[p]);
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
function cityDialog(navigator){
 const calls=[],nodes={},get=id=>nodes[id]??={};
 const modal=get("#modal");
 Object.assign(modal,{open:true,close(){this.open=false;this.onclose?.();},addEventListener(_,fn){this.onclose=fn;},removeEventListener(){this.onclose=null;}});
 get("#pdf-city-form").isConnected=true;
 Object.assign(get("#pdf-city"),{value:"",setCustomValidity(v){this.error=v;},reportValidity(){}});
 const fetch=async(...args)=>{calls.push(args);return {ok:true,json:()=>JSON.parse(read("municipios-co.json"))};};
 const cities=Function("navigator","fetch","$","modal","ic",read("ciudad.js")+";return CiudadInforme")(navigator,fetch,get,()=>{},()=>"");
 return {get,cities,calls,input:get("#pdf-city"),submit:()=>get("#pdf-city-form").onsubmit({preventDefault(){}})};
}
test("Ubicación del PDF identificada en el dispositivo, sin incluir coordenadas en la solicitud",async()=>{
 const coords={latitude:8.748,longitude:-75.881};
 const {get,cities,calls,input,submit}=cityDialog({geolocation:{getCurrentPosition:ok=>ok({coords})},permissions:{query:async()=>({state:"granted"})}});
 const map=JSON.parse(read("municipios-co.json"));
 for(const [lat,lon,name] of [[8.864,-75.791,"Cereté"],[4.66,-74.06,"Bogotá, D.C."],[12.581,-81.7,"San Andrés"],[34,-9,""]])assert.equal(cities.cityAt(map,lat,lon),name);
 const result=cities.choose();
 await new Promise(setImmediate);
 assert.equal(input.value,"Montería");
 assert.deepEqual(calls,[["./municipios-co.json?v=1",{credentials:"omit",referrerPolicy:"no-referrer"}]]);
 input.value="  San   Carlos  ";input.oninput();submit();
 assert.equal(await result,"San Carlos");
 assert.equal(get("#modal").open,false);
});
test("Sin permiso se puede escribir, cancelar o corregir la ciudad antes de recibir el resultado",async()=>{
 let resolve;
 const {get,cities,calls,input,submit}=cityDialog({geolocation:{getCurrentPosition:ok=>{resolve=ok;}}});
 const result=cities.choose();
 assert.equal(resolve,undefined);
 const locate=get("#pdf-locate").onclick();
 input.value="Cali";input.oninput();resolve({coords:{latitude:8.748,longitude:-75.881}});await locate;
 submit();assert.equal(await result,"Cali");assert.equal(calls.length,0);
 const denied=cityDialog({geolocation:{getCurrentPosition:(_,fail)=>fail({code:1})}});
 const pending=denied.cities.choose();await denied.get("#pdf-locate").onclick();
 assert.match(denied.get("#pdf-city-hint").textContent,/desactivada/);
 denied.input.value="  ";denied.submit();assert.ok(denied.input.error);
 denied.input.value="Medellín";denied.input.oninput();denied.submit();assert.equal(await pending,"Medellín");
 const manual=cityDialog({}),cancelled=manual.cities.choose();
 assert.ok(manual.get("#pdf-locate").hidden);
 manual.get("#pdf-cancel").onclick();assert.equal(await cancelled,null);
});
