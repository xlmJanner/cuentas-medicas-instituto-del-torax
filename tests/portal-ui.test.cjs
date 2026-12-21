const fs=require("node:fs"),assert=require("node:assert/strict"),test=require("node:test");
const read=n=>fs.readFileSync(__dirname+"/../web/"+n+".js","utf8");
const Portal={canExport:true,request:async()=>({})};
const task=(done=false)=>({canEdit:true,title:"↻ Semanal · RIPS Medicina",due:"2026-12-31",id:"abc",priority:"Alta",done});
function fixture(list){
 const Registro={request:async(path,m,data)=>{
 if(!m)return {tasks:structuredClone(list)};
 if(m==="POST"){list.push({...data,id:"new",done:false});return {id:"new"}}
 if(m==="PATCH")list[0].done=data.done;
 }};
 return Function("Portal","Registro","notify","confirm","navigator",read("productividad").replace("return {mountTasks,","return {refreshTasks,mutateTask,plus,nextDue,weekday,addTask,mountTasks,")+";return Productivity")(Portal,Registro,()=>{},()=>true,{});
}
const event=done=>({target:{closest:()=>({dataset:{task:"abc",done}})}});
test("fechas, año y rutinas",()=>{
 const f=fixture([]);assert.equal(f.plus("2024-02-23",7),"2024-03-01");assert.equal(f.plus("2026-12-31",7),"2027-01-07");assert.equal(f.nextDue({title:"↻ Mensual 31 · Mes",due:"2028-01-31"}),"2028-02-29");
});
test("repetir, reabrir y volver a completar no duplica",async()=>{
 const list=[task()],f=fixture(list);await f.refreshTasks();
 for(const op of ["1","0","1"])await f.mutateTask(event(op));
 assert.equal(list.length,2);assert.ok(list[0].done);assert.equal(list[1].due,"2027-01-07");
});
test("finalizar, tarea única y solo lectura",async()=>{
 for(const item of [task(),{...task(),title:"Única"},{...task(),canEdit:false}]){
 const list=[item],f=fixture(list);await f.refreshTasks();await f.mutateTask(event(item.title==="Única"||item.canEdit===false?"1":"stop"));assert.equal(list.length,1);assert.equal(item.done,item.canEdit!==false);
 }
});
test("papelera reversible y totales",async()=>{
 const payment={canEdit:true,canDelete:true,invoice:"F-01",id:"row",description:"Ejemplo",total:1000,tax:20,advance:0,dispute:0,energy:0,date:"2026-01-01",paid:"",version:1};
 let row={...payment},approved=false;
 const nodes={},q=s=>nodes[s]??={value:"",click(){this.onclick?.()},addEventListener(){},replaceChildren(){},selectedIndex:0,querySelectorAll:()=>[],classList:{toggle(){}},elements:new Proxy({},{get:(o,k)=>o[k]??={value:"",dataset:{},type:["tax","total","advance","dispute","energy"].includes(k)?"number":"text"}}),reset(){}};
 const doc={createElement:()=>({querySelector:q})},reg={ownerName:()=>"Prueba",status:()=>"",request:async(path,m,d)=>m?{payment:row={...d,version:d.version+1}}:{payments:[row]}};
 const pay=Function("Portal","Registro","document","esc","notify","confirm",read("gestion")+";const Mejoras={draft(){},undo(){}};"+read("pagos")+";return ControlPagos")(Portal,reg,doc,String,()=>{},()=>approved);
 await pay.render({replaceChildren(){}});
 const click=()=>q("#pay-list").onclick({target:{closest:()=>({dataset:{trash:"0"}})}});
 await click();assert.equal(row.version,1);approved=true;await click();assert.match(row.description,/Papelera/);assert.doesNotMatch(q("#pay-list").innerHTML,/F-01/);assert.doesNotMatch(q("#pay-summary").innerHTML,/980/);
 const filter=q("#pay-filter");filter.selectedIndex=3;filter.onchange();assert.ok(q("#pay-export").disabled);assert.match(q("#pay-list").innerHTML,/Restaurar/);await click();assert.deepEqual(row,{...payment,version:3});
});
test("menú y rutas",()=>{assert.doesNotMatch(read("app")+read("workspace"),/fevrips|Privacidad y archivos|Plantillas|Auditoría de bases/);assert.match(read("app"),/navItem\("pendientes"/);});

test("febrero corto mantiene el día original",async()=>{
 const t={...task(),title:"↻ Mensual 31 · Cierre",due:"2027-01-31"},list=[t],f=fixture(list);
 await f.refreshTasks();await f.mutateTask(event("1"));assert.equal(list[1].due,"2027-02-28");assert.equal(f.nextDue(list[1]),"2027-03-31");
});
test("PDF paginado y caracteres en español",()=>{
 const pdf=Function(read("informes")+";return Informes")().build("Control",["Factura","Descripción"],[200,580],Array.from({length:80},()=>["XX","Prueba (á)"]));
 assert.ok(pdf.startsWith("%PDF"));assert.ok(pdf.includes("28e129"));assert.ok(pdf.match(/\/Type \/Page /g).length>1);
});

async function payments(canExport,flags,canDelete=false,fields={}){
 const payment={invoice:"F-01",id:"row",description:"Ejemplo",total:1000,tax:20,advance:0,dispute:0,energy:0,date:"2026-01-01",paid:"",version:1};
 let row={...payment,...fields},approved=false;
 const nodes={},q=s=>nodes[s]??={value:"",click(){this.onclick?.()},addEventListener(){},replaceChildren(){},selectedIndex:0,querySelectorAll:()=>[],classList:{toggle(){}},elements:new Proxy({},{get:(o,k)=>o[k]??={value:"",dataset:{},type:["tax","total","advance","dispute","energy"].includes(k)?"number":"text"}}),reset(){}};
 const doc={createElement:()=>({querySelector:q,isConnected:true,click(){}})},reg={ownerName:()=>"Prueba",status:()=>"",request:async(path,m,d)=>m?{payment:row={...d,version:d.version+1}}:{payments:flags.map((canEdit,i)=>({...row,invoice:"F-"+i,canEdit,canDelete}))}};
 const pdf={save(...args){q.pdf=args;}},xlsx={xlsxReport(rows){q.xlsx=rows;return new Blob();}};
 const pay=Function("Portal","Registro","document","esc","notify","confirm","Informes","MedFiles","Productivity","setTimeout",read("gestion")+";const Mejoras={draft(){},undo(){}};"+read("pagos")+";return ControlPagos")({canExport,support:true,chat:true,authorize:async()=>canExport},reg,doc,String,()=>{},()=>approved,pdf,xlsx,{record(){}},fn=>fn());
 await pay.render({replaceChildren(){}});
return q;
}
test("la fecha es el único texto del indicador de pago y el valor se muestra una sola vez",async()=>{
 for(const edit of [true,false]){
  const q=await payments(edit,[edit],true,{paid:"2026-01-14",due:"2026-02-05"});
  const html=q("#pay-list").innerHTML;
  assert.match(html,/<span class="pay-status pay-status-paid">2026-01-14<\/span>/);
  assert.equal(html.match(/2026-01-14/g).length,1);
  assert.equal(html.match(/980/g).length,1);
  assert.match(html,/data-info="0"/);
  assert.doesNotMatch(html+q("#pay-summary").innerHTML+(q("output").textContent||""),/Soportes|Compartir|data-files|data-share|Recibido|Saldo|Diferencia|Pagada|días/i);
  q("#pay-filter").selectedIndex=1;q("#pay-filter").onchange();
  assert.match(q("#pay-list").innerHTML,/2026-01-14/);
 }
});
test("PDF y Excel de pagos conservan fecha, neto y abonos sin duplicar el estado",async()=>{
 const q=await payments(true,[true],false,{paid:"2026-01-14",entries:[{date:"2026-01-14",amount:980}]});
 q("#pay-pdf").onclick();await q("#pay-export").onclick();
 const [,headers,widths,rows,summary]=q.pdf;
 assert.equal(widths.reduce((n,w)=>n+w,0),780);
 assert.equal(headers.length,rows[0].length);
 assert.equal(rows[0][headers.indexOf("Pago")],"2026-01-14");
 assert.equal(q.xlsx[0].length,q.xlsx[1].length);
 assert.equal(q.xlsx[1][q.xlsx[0].indexOf("Fecha de pago")],"2026-01-14");
 assert.equal(q.xlsx[1][q.xlsx[0].indexOf("Abonos")],"2026-01-14:980");
 assert.equal(q.xlsx[1][q.xlsx[0].indexOf("Valor a pagar")],980);
 assert.doesNotMatch(JSON.stringify([headers,rows,summary,q.xlsx]),/Recibido|Saldo|Diferencia|Pagada|Días/i);
});
test("solo consulta por perfil o por factura",async()=>{
 for(const [permission,flags] of [[false,[true]],[true,[false,false]]]){
 const q=await payments(permission,flags),html=q("#pay-list").innerHTML;
 assert.match(html,/<th>Usuario<\/th><\/tr>/);assert.match(html,/>Pendiente</);assert.doesNotMatch(html,/Acción|Solo consulta|Pendiente pago|pay-icon/);}
});
test("mixtas y filtro",async()=>{
 const q=await payments(true,[false,true]),html=q("#pay-list").innerHTML;
 assert.doesNotMatch(html,/<th>Acción/);assert.match(html,/data-edit="1"/);assert.doesNotMatch(html,/data-edit="0"/);
 q("#pay-search").value="F-0";q("#pay-search").oninput();assert.doesNotMatch(q("#pay-list").innerHTML,/Acción|pay-icon/);
});

test("sin permiso explícito de eliminación se oculta la papelera",async()=>{
 const q=await payments(true,[true]),html=q("#pay-list").innerHTML;
 assert.match(html,/data-edit="0"/);
 assert.doesNotMatch(html,/data-trash=/);
});

test("administración puede editar y enviar facturas del equipo a papelera",async()=>{
 const q=await payments(true,[true],true);
 assert.match(q("#pay-list").innerHTML,/data-trash="0"/);
 assert.match(q("#pay-list").innerHTML,/data-edit="0"/);
});

test("solo hay avisos personales el día previsto y no hay segunda lista",async()=>{
 const date="2026-12-15",item={due:date,canEdit:true,done:false};
 const {todayOnly}=Function(read("productividad").replace("return {mountTasks,","return {todayOnly,mountTasks,")+";return Productivity")();
 assert.equal(todayOnly(item,date),true);
 for(const change of [{due:"2026-12-14"},{due:"2026-12-16"},{done:true},{canEdit:false}])assert.equal(todayOnly({...item,...change},date),false);
 assert.doesNotMatch(read("app")+read("workspace")+read("productividad"),/notificaciones|function notifications/i);
 assert.match(read("productividad"),/Recordatorios de hoy/);
 assert.match(read("acceso-menu"),/Productivity\.mountTasks\(\)/);
});
test("retirar accesos y conservar cruce, vista previa, duplicados y Excel",()=>{
 const src=read("app")+read("workspace");
 assert.doesNotMatch(src,/Consulta de pacientes|Bases cargadas|Automatizaciones|#consulta|#bases|"automatizaciones"|"consulta"|"bases"/);
 for(const name of ["asistencia","duplicados","excel","cruce","preview","pendientes"])assert.ok(src.includes(name));
});
