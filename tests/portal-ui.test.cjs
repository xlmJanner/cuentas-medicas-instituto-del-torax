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
 const nodes={},q=s=>nodes[s]??={value:"",click(){this.onclick?.()},addEventListener(){},replaceChildren(){},selectedIndex:0,querySelectorAll:()=>[],classList:{toggle(){}},elements:new Proxy({},{get:(o,k)=>o[k]??={value:"",dataset:{},focus(){},type:["tax","total","advance","dispute","energy"].includes(k)?"number":"text"}}),reset(){}};
 const doc={createElement:()=>({querySelector:q,isConnected:true,click(){},set innerHTML(html){q.markup=html;}})},reg={ownerName:()=>"Prueba",status:()=>"",request:async(path,m,d)=>m?{payment:row={...row,...d,canEdit:flags[0],canDelete,version:d.version+1}}:{payments:flags.map((canEdit,i)=>({...row,invoice:"F-"+i,canEdit,canDelete}))}};
 const pdf={save(...args){q.pdf=args;}},xlsx={xlsxReport(rows){q.xlsx=rows;return new Blob();}};
 const pay=Function("Portal","Registro","document","esc","notify","confirm","Informes","MedFiles","Productivity","setTimeout",read("gestion")+";const Mejoras={draft(){},undo(){}};"+read("pagos")+";return ControlPagos")({canExport,support:true,chat:true,authorize:async()=>canExport},reg,doc,String,()=>{},()=>approved,pdf,xlsx,{record(){}},fn=>fn());
 await pay.render({replaceChildren(){}});
 q.lastRow=()=>row;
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
test("PDF y Excel de pagos conservan fecha e importes históricos sin duplicar el estado",async()=>{
 const q=await payments(true,[true],false,{paid:"2026-01-14",entries:[{date:"2026-01-14",amount:980}]});
 q("#pay-pdf").onclick();await q("#pay-export").onclick();
 const [title,headers,widths,rows,summary]=q.pdf;
 assert.equal(widths.reduce((n,w)=>n+w,0),780);
 assert.equal(headers.length,rows[0].length);
 assert.equal(headers.length,10);
 assert.equal(rows[0][headers.indexOf("Fecha de Pago")],"2026-01-14");
 assert.equal(rows[0][headers.indexOf("Valor Total")],"$ 1.000");
 assert.equal(rows[0][headers.indexOf("Valor a pagar")],"$ 980");
 assert.doesNotMatch(JSON.stringify(q.pdf),/Usuario|Prueba|Vencimiento/);
 assert.ok(q.xlsx[0].includes("Usuario"));
 assert.ok(!q.xlsx[0].includes("Vencimiento"));
 assert.equal(q.xlsx[0].length,q.xlsx[1].length);
 assert.equal(q.xlsx[1][q.xlsx[0].indexOf("Fecha de pago")],"2026-01-14");
 assert.equal(q.xlsx[1][q.xlsx[0].indexOf("Pagos registrados")],"2026-01-14:980");
 assert.equal(q.xlsx[1][q.xlsx[0].indexOf("Valor a pagar")],980);
 assert.match(summary,/Total pagado.*980/);
 const reports=Function(read("informes")+";return Informes")();
 const file=reports.build(title,headers,widths,Array.from({length:66},()=>rows[0]),summary,"María José",new Date(2026,11,21,8,30));
 const labels=Array.from(file.matchAll(/<([0-9a-f]*)> Tj/g),m=>Buffer.from(m[1],"hex").toString("latin1"));
 const pages=file.match(/\/Type \/Page /g).length;
 assert.ok(pages>1);
 for(const label of ["María José","Valor Total","Fecha de Pago","Fecha de Impresión","21/12/2026"])assert.equal(labels.filter(t=>t===label).length,pages);
 assert.doesNotMatch(labels.join(" "),/colombia|montería|fecha de exportación|\d{1,2}:\d{2}/i);
 assert.doesNotMatch(labels.join(" "),/usuario|prueba|registros|exportado por|uso interno|vencimiento/i);
 assert.equal(labels.join("").split("$").length-1,66*6+pages*2);
 assert.doesNotMatch(JSON.stringify([headers,rows,summary,q.xlsx]),/Neto|Recibido|Saldo|Diferencia|Pagada|Días|Revisión|Pago parcial|Total facturado/i);
});
test("Total pagado suma una vez los pagos reales tras deducciones y respeta filtros y papelera",async()=>{
 const paid=await payments(true,[true,true],false,{paid:"2026-01-14",review:true,advance:100,dispute:100,energy:80});
 assert.doesNotMatch(paid.markup,/Añadir abono|Pago parcial|En revisión|name="review"|Neto|Recibido|Diferencia/i);
 assert.match(paid("#pay-summary").innerHTML,/Total pagado<strong>[^<]*1.?400</);
 paid("#pay-search").value="F-1";paid("#pay-search").oninput();
 assert.match(paid("#pay-summary").innerHTML,/Total pagado<strong>[^<]*700</);
 paid("#pay-filter").selectedIndex=3;paid("#pay-filter").onchange();
 assert.doesNotMatch(paid("#pay-summary").innerHTML,/Total pagado/);
 const pending=await payments(true,[true],false,{review:true});
 assert.match(pending("#pay-summary").innerHTML,/Total pagado<strong>[^0-9<]*0</);
 assert.match(pending("#pay-list").innerHTML,/pay-status-pending/);
 await pending("#pay-export").onclick();assert.doesNotMatch(pending.xlsx[0].join(","),/Revisión|Pagos registrados|Abonos/);
 const prior=await payments(true,[true],false,{entries:[{date:"2026-01-15",amount:310}]});
 assert.match(prior("#pay-summary").innerHTML,/Total pagado<strong>[^<]*310</);
 assert.match(prior("#pay-list").innerHTML,/pay-status-pending/);
 const expired=await payments(true,[true],false,{due:"2026-01-02"});
 expired("#pay-filter").selectedIndex=2;expired("#pay-filter").onchange();
 assert.match(expired("#pay-list").innerHTML,/pay-status-pending/);
 assert.doesNotMatch(expired.markup,/name="due"|Vencida|Vencimiento/i);
 await expired("#pay-list").onclick({target:{closest:s=>s==="[data-edit]"?{dataset:{edit:"0"}}:null}});
 expired("form").elements.date.value="2026-02-10";
 await expired("form").onsubmit({preventDefault(){}});
 assert.equal(expired.lastRow().date,"2026-02-10");
 assert.equal(expired.lastRow().due,"");
});
test("editar una factura anterior conserva los pagos y al saldarla solo se agrega lo que faltaba",async()=>{
 const entries=[{date:"2026-01-03",amount:300}];
 const q=await payments(true,[true],true,{entries,review:true});
 const edit=()=>q("#pay-list").onclick({target:{closest:s=>s==="[data-edit]"?{dataset:{edit:"0"}}:null}});
 const save=()=>q("form").onsubmit({preventDefault(){}});
 await edit();
 q("form").elements.description.value="Corregida";
 await save();
 assert.equal(q.lastRow().description,"Corregida");
 assert.deepEqual(q.lastRow().entries,entries);
 assert.equal(q.lastRow().paid,"");
 assert.match(q("#pay-summary").innerHTML,/Total pagado<strong>[^<]*300</);
 await edit();
 q("form").elements.paid.value="2026-01-09";
 await save();
 assert.deepEqual(q.lastRow().entries,[...entries,{date:"2026-01-09",amount:680}]);
 assert.match(q("#pay-list").innerHTML,/pay-status-paid">2026-01-09/);
 assert.match(q("#pay-summary").innerHTML,/Total pagado<strong>[^<]*980</);
 await edit();
 q("form").elements.paid.value="";
 await save();
 assert.equal(q.lastRow().paid,"2026-01-09");
 assert.equal(q.lastRow().entries.length,2);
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
test("PDF directo de pagos valida los permisos y firma solo con el nombre",async()=>{
 let allowed=false,checks=0,clicks=0,logs=0,blob;
 const portal={canExport:true,displayName:"Nombre Propio",name:"identificador",username:"identificador",authorize:async()=>{checks++;return allowed;}};
 const doc={body:{append(){}},createElement:()=>({click(){clicks++;},remove(){}})};
 const reports=Function("Portal","document","Productivity","URL","setTimeout",read("informes")+";return Informes")(portal,doc,{record(){logs++;}},{createObjectURL(b){blob=b;return "archivo";}},()=>{});
 const save=()=>reports.save("Control de pagos",["Factura"],[780],[["F-99"]],"");
 await save();assert.equal(checks,1);assert.equal(clicks,0);assert.equal(logs,0);
 allowed=true;await save();assert.equal(checks,2);assert.equal(clicks,1);assert.equal(logs,1);
 const labels=Array.from((await blob.text()).matchAll(/<([0-9a-f]*)> Tj/g),m=>Buffer.from(m[1],"hex").toString("latin1"));
 assert.ok(labels.includes("Nombre Propio"));
 assert.doesNotMatch(labels.join(" "),/identificador|exportado por/i);
});
test("Los pendientes no ofrecen cargar soportes y conservan solo archivos existentes con permiso",async()=>{
 const portal={support:true};
 const actions=Function("Portal","esc",read("productividad").replace("return {mountTasks,","return {actions,mountTasks,")+";return Productivity.actions")(portal,String);
 for(const done of [true,false]){
  const html=actions(task(done));
  assert.doesNotMatch(html,/Soportes|Archivos anteriores|docs|files/i);
  assert.match(html,/Editar recordatorio/);assert.match(html,done?/Reabrir/:/Completar/);
 }
 const old={...task(),hasFiles:true};
 assert.match(actions(old),/Archivos anteriores/);
 assert.doesNotMatch(actions(old,true),/Archivos anteriores/);
 portal.support=false;assert.doesNotMatch(actions(old),/Archivos anteriores/);
 const root={},calls=[];
 portal.request=async(...args)=>{calls.push(args);return {manage:true,files:[{name:"existente.pdf",bytes:10}]};};
 const app=Function("Portal","esc","modal","$",read("gestion")+";return Gestion")(portal,String,()=>{},()=>root);
 await app.taskFiles(old);
 assert.deepEqual(calls,[["/api/soportes/pendientes/abc"]]);
 assert.match(root.innerHTML,/existente\.pdf/);
 assert.doesNotMatch(root.innerHTML,/type="file"|adjuntar|subir|cargar/i);
});
test("Control de pagos recalcula con cada descuento y usa los mismos valores al guardar y exportar",async()=>{
 const q=await payments(true,[true]),form=q("form"),f=form.elements;
 const input=(key,v)=>{f[key].value=String(v);form.oninput({target:f[key]});};
 input("date","2026-11-12");input("invoice","X2");input("total",1000000);
 assert.equal(Number(f.tax.value),20000);
 input("advance",120000);assert.equal(Number(f.tax.value),17600);
 input("energy",30000);assert.equal(Number(f.tax.value),17000);
 input("dispute",50000);assert.equal(Number(f.tax.value),16000);
 assert.match(q("#pay-base").textContent,/800.?000/);
 assert.match(q("output").textContent,/784.?000/);
 input("tax",0);input("dispute",25000);assert.equal(Number(f.tax.value),0);
 assert.match(q("#pay-base").textContent,/16.?500/);
 input("dispute",50000);q("#pay-tax").onclick();assert.equal(Number(f.tax.value),16000);
 input("paid","2026-11-25");await form.onsubmit({preventDefault(){}});
 assert.equal(q.lastRow().tax,16000);
 assert.match(q("#pay-summary").innerHTML,/Total pagado<strong>[^<]*784.?000/);
 assert.match(q("#pay-list").innerHTML,/16.?000/);assert.match(q("#pay-list").innerHTML,/784.?000/);
 q("#pay-pdf").onclick();await q("#pay-export").onclick();
 const [,header,,data]=q.pdf;
 assert.equal(data[0][header.indexOf("Retención")],"$ 16.000");
 assert.equal(data[0][header.indexOf("Valor a pagar")],"$ 784.000");
 assert.equal(q.xlsx[1][q.xlsx[0].indexOf("Retención 2 %")],16000);
 assert.equal(q.xlsx[1][q.xlsx[0].indexOf("Valor a pagar")],784000);
});
test("una retención guardada distinta se mantiene hasta pulsar Aplicar 2 %",async()=>{
 const q=await payments(true,[true],true,{advance:100,dispute:50,energy:50,tax:20});
 const edit=()=>q("#pay-list").onclick({target:{closest:s=>s==="[data-edit]"?{dataset:{edit:"0"}}:null}});
 await edit();
 const form=q("form"),f=form.elements;
 assert.equal(Number(f.tax.value),20);assert.match(q("#pay-base").textContent,/Aplicar 2 %/);
 f.description.value="Cambio de nombre";form.oninput({target:f.description});
 await form.onsubmit({preventDefault(){}});assert.equal(q.lastRow().tax,20);
 await edit();q("#pay-tax").onclick();assert.equal(Number(f.tax.value),16);
 assert.match(q("output").textContent,/784/);
 await form.onsubmit({preventDefault(){}});assert.equal(q.lastRow().tax,16);
 await edit();f.advance.value="200";form.oninput({target:f.advance});
 assert.equal(Number(f.tax.value),14);assert.match(q("output").textContent,/686/);
});
