const test=require("node:test"),assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const base=fs.existsSync(path.join(__dirname,"../web/consolidado.js"))?"../web/":"../";
const read=file=>fs.readFileSync(path.join(__dirname,base,file),"utf8");
require(base+"engine.js");
const F=require(base+"files.js");
require(base+"exportar.js");
const C=require(base+"consolidado.js");
const row=(key,month=10,amount=120,order=1)=>({key,month,amount,order,where:"Fila de prueba. "});

test("Particular admite exclusivamente las nueve consultas del consolidado",()=>{
 const included=["DERMATOLOGICA","MEDICINA INTERNA","PSICOLOGICA","GINECOLOGO","NUTRICION Y DIETET","PEDIATRA","MEDICO GENERAL","OBSTETRA","NEUMOLOGO"];
 const excluded=["CONSULTA PARA VALORACION DX","CONSULTA EN ORTODONCIA","CONSULTA INCUMPLIDA ODONTOLOGICA",
    "CONSULTA ESPECIALIZADA POR ODONTOPEDIATRA","PROCEDIMIENTO","CONTROL MEDICO GENERAL","CONSULTA NUEVA"];
 const input=[...included.map(k=>row("CONSULTA "+k)),...excluded.map(k=>row(k,10,10000))];
 const result=C.summarize("PARTICULAR",input);
 assert.equal(result.details.size,9);
 assert.deepEqual(result.total[10],{count:9,cents:108000});
 assert.deepEqual(result.total[12],result.total[10]);
});
test("meses con espacios, números y error de escritura, sin mezclar el cierre de año",()=>{
 for(const [i,m] of C.months.entries()){
  assert.equal(C.monthIndex(m.toLowerCase()),i);assert.equal(C.monthIndex(i+1),i);
 }
 assert.equal(C.monthIndex(" ENERO  "),0);assert.equal(C.monthIndex("NOVIEMRE"),10);
 assert.equal(C.monthIndex("01"),0);assert.equal(C.monthIndex("13"),-1);
 assert.equal(C.monthIndex(""),-1);
 assert.throws(()=>C.summarize("PAC",[row("SERVICIO",-1)]),/MES/);
});
test("las órdenes vacías no aumentan la cantidad y el valor bruto se suma en centavos",()=>{
 const data=[row("CONTROL",0,42.16,0),row("CONTROL",0,2.44,null),row("CONTROL",11,-1.50),row("OTRO",11,0)];
 const d=C.summarize("POLIZA",data);
 assert.equal(d.withoutOrder,1);assert.equal(d.last,11);
 assert.deepEqual(d.total[0],{count:1,cents:4460});
 assert.deepEqual(d.total[11],{count:2,cents:-150});
 assert.deepEqual(d.total[12],{count:3,cents:4310});
 assert.deepEqual(d.total,C.summarize("POLIZA",data).total);
 assert.throws(()=>C.summarize("PAC",[row("OTRO",2,1.235)]),/VALOR BRUTO/);
});
test("PAC conserva otros servicios y Unisalud mantiene los meses sin movimiento",()=>{
 const pac=C.summarize("PAC",[row("INSUMO",4,30),row("INSUMO",5,12)]);
 assert.equal(pac.total[12].cents,4200);
 const uni=C.summarize("UNISALUD",[row("CONTROL",0,100),row("",11,null,null)]);
 assert.equal(uni.last,11);assert.equal(uni.total[11].count,null);
 assert.equal(uni.total[12].count,1);
 assert.throws(()=>C.summarize("UNISALUD",[row("",11,25)]),/descripción/);
});
test("sustituir un componente no altera los bytes de las demás hojas",async()=>{
 const raw=await F.xlsxSheets([["A",[[1,2]]],["B",[[3,4]]]]).arrayBuffer();
 const zip=F.ooxml.zipDirectory(raw),target="xl/worksheets/sheet2.xml";
 const change=F.decode(await zip.read(target)).replace("<v>4</v>","<v>50</v>");
 const copy=F.ooxml.zipDirectory(await (await F.replaceParts(zip,new Map([[target,change]]))).arrayBuffer());
 assert.deepEqual([...copy.entries.keys()],[...zip.entries.keys()]);
 for(const name of zip.entries.keys()){
  if(name===target)assert.match(F.decode(await copy.read(name)),/<v>50<\/v>/);
  else assert.deepEqual(copy.packed(name).data,zip.packed(name).data);
 }
 await assert.rejects(C.update(new File([raw],"otro.xls")),/xlsx/);
});
function ui(){
 const nodes={};
 function q(id){
  if(!nodes[id])nodes[id]={querySelector:q,focus(){},setAttribute(){},removeAttribute(){},isConnected:true,
    value:"10",hidden:true,textContent:"",files:[{name:"prueba.xlsx"}]};
  return nodes[id];
 }
 const portal={canExport:true,crossAllowed:true,authorize:async k=>portal[k],cruce:true,exportacion:true};
 const data={last:10,blob:{},tables:["PARTICULAR","POLIZA","PAC","UNISALUD"].map(plan=>({plan,label:plan,
  ...C.summarize(plan,[row("CONSULTA MEDICO GENERAL",10,23),row("CONSULTA MEDICO GENERAL",1,4)])}))};
 let called=0,download=null;
 const logic={...C,update:async()=>{called++;return data;}};
 const app=Function("Consolidado","Portal","location","Workspace","Gestion","ic","esc","options",
   read("tabla-dinamica.js")+";return TablaDinamica")(logic,portal,{hash:"#tabla-dinamica"},{record(){}},
   {download(blob,name){download={blob,name};}},String,String,()=>"");
 return {q,portal,render:()=>app.render(q("host")),calls:()=>called,download:()=>download};
}
test("interfaz local, cambio de período, control de permisos al procesar y descargar",async()=>{
 const u=ui();u.portal.crossAllowed=false;u.render();assert.equal(u.q("host").innerHTML,undefined);
 u.portal.crossAllowed=true;u.render();
 const upload=()=>u.q("#td-file").onchange();
 u.portal.cruce=false;await upload();assert.equal(u.calls(),0);
 u.portal.cruce=true;await upload();assert.equal(u.calls(),1);
 assert.equal(u.q("#td-result").hidden,false);
 assert.match(u.q("#td-values").innerHTML,/\$92/);
 u.q("#td-month").value="12";u.q("#td-month").onchange();
 assert.match(u.q("#td-values").innerHTML,/\$108/);
 u.portal.exportacion=false;await u.q("#td-download").onclick();assert.equal(u.download(),null);
 u.portal.exportacion=true;await u.q("#td-download").onclick();assert.match(u.download().name,/2026_Noviembre\.xlsx/);
 u.q("#td-module").isConnected=false;await upload();assert.equal(u.calls(),1);
});
test("ruta, carga y procesamiento sin almacenamiento ni envío de libros",()=>{
 assert.match(read("app.js"),/requested==="tabla-dinamica"&&Portal.canExport&&Portal.crossAllowed/);
 assert.match(read("acceso-menu.js"),/"exportar.js","consolidado.js","tabla-dinamica.js"/);
 assert.doesNotMatch(read("consolidado.js")+read("tabla-dinamica.js"),/fetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|Archive\./);
});
