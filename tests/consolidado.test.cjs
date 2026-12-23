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
function catalog(){
 const target=(year,n)=>({name:"CONSOLIDADO "+year,year,tables:["PARTICULAR","POLIZA","PAC","UNISALUD"].slice(0,n)
  .map((plan,i)=>({id:"tabla"+year+"-"+i,plan,label:plan,sheet:plan+" "+year,hasValue:n===4}))});
 const targets=[target("2025",3),target("2026",4)];
 return {targets,sheets:[...targets.flatMap(g=>g.tables.map(t=>t.sheet)),"Actualizada","PAC 2027"]};
}
test("el origen sugerido sigue el año y distingue los nombres de PAC",()=>{
 const sheets=["PAC 2025","Plan Complementario 2026","PAC_2027","Nueva"];
 assert.equal(C.suggestSheet(sheets,"PAC","2026","PAC 2025"),sheets[1]);
 assert.equal(C.suggestSheet(sheets,"PAC","2027","PAC 2025"),sheets[2]);
 assert.equal(C.suggestSheet(sheets,"PAC","2028","PAC 2025"),"");
 assert.equal(C.suggestSheet([...sheets,"PAC 2026"],"PAC","2026","PAC 2025"),"");
 assert.equal(C.suggestSheet(sheets,"POLIZA","2026","Nueva"),"Nueva");
 assert.equal(C.suggestSheet(sheets,"PAC","2026","Nueva"),"Nueva");
 assert.equal(C.yearOf("Consolidado_2030"),"2030");
});
test("el destino y las hojas deben pertenecer al libro, sin fuentes duplicadas ni años accidentales",()=>{
 const book=catalog(),group=book.targets[1],target=group.name;
 const check=(sources,allowOtherYear=false)=>C.validateSelection(book,{target,sources,allowOtherYear});
 const one=group.tables[0],two=group.tables[1];
 assert.throws(()=>C.validateSelection(book,{}),/consolidado/);
 assert.throws(()=>check([]),/al menos una/);
 assert.throws(()=>check([book.targets[0].tables[0]]),/seleccionadas/);
 assert.throws(()=>check([{...one,sheet:target}]),/hoja de origen/);
 assert.throws(()=>check([one,one]),/seleccionadas/);
 assert.throws(()=>check([one,{...two,sheet:one.sheet}]),/distintas/);
 assert.throws(()=>check([{...two,sheet:one.sheet}]),/no corresponde/);
 const cross=[{...one,sheet:"PARTICULAR 2025"}];
 assert.throws(()=>check(cross),/otro año/);
 assert.equal(check(cross,true),group);
 assert.equal(check([{...one,sheet:"Actualizada"}]),group);
});
test("las copias independientes solo agregan componentes de caché nuevos",async()=>{
 const raw=await F.xlsxSheets([["Hoja",[[1]]]]).arrayBuffer(),zip=F.ooxml.zipDirectory(raw);
 const path="xl/pivotCache/pivotCacheRecords2.xml",items=new Map([[path,"<test/>"]]);
 await assert.rejects(F.replaceParts(zip,items),/incompleto/);
 await assert.rejects(F.replaceParts(zip,items,new Set(["xl/workbook.xml"])),/independiente/);
 const copy=F.ooxml.zipDirectory(await (await F.replaceParts(zip,items,new Set([path]))).arrayBuffer());
 assert.equal(F.decode(await copy.read(path)),"<test/>");
 for(const part of zip.entries.keys())assert.deepEqual(copy.packed(part).data,zip.packed(part).data);
});
function ui(){
 const nodes={};
 function q(id){
  if(!nodes[id])nodes[id]={querySelector:q,focus(){},setAttribute(){},removeAttribute(){},isConnected:true,
    value:"",hidden:true,textContent:"",files:[{name:"prueba.xlsx"}]};
  return nodes[id];
 }
 const portal={canExport:true,crossAllowed:true,authorize:async k=>portal[k],cruce:true,exportacion:true};
 const book=catalog();
 let called=0,inspection=0,download=null,choice;
 const logic={...C,inspect:async()=>{inspection++;return book;},update:async(file,config)=>{
   choice=config;called++;
   const group=C.validateSelection(book,config);
   return {last:10,blob:{},target:group.name,year:group.year,tables:config.sources.map(({id,sheet})=>{
     const t=group.tables.find(x=>x.id===id);
     return {...t,source:sheet,...C.summarize(t.plan,[row("CONSULTA MEDICO GENERAL",10,23),row("CONSULTA MEDICO GENERAL",1,4)])};
   })};
 }};
 const app=Function("Consolidado","Portal","location","Workspace","Gestion","ic","esc","options",
   read("tabla-dinamica.js")+";return TablaDinamica")(logic,portal,{hash:"#tabla-dinamica"},{record(){}},
   {download(blob,name){download={blob,name};}},String,String,()=>"");
 const el=id=>q("#td-"+id);
 function change(id,val){const node=el(id);if(typeof val==="boolean")node.checked=val;else node.value=val;node.onchange();}
 return {q,el,change,portal,render:()=>app.render(q("host")),calls:()=>called,inspected:()=>inspection,
   upload:()=>el("file").onchange(),run:()=>el("update").onclick(),choice:()=>choice,download:()=>download};
}
test("la carga espera la elección del año y valida los permisos de lectura y descarga",async()=>{
 const u=ui();u.portal.crossAllowed=false;u.render();assert.equal(u.q("host").innerHTML,undefined);
 u.portal.crossAllowed=true;u.render();
 u.portal.cruce=false;await u.upload();assert.equal(u.inspected(),0);
 u.portal.cruce=true;await u.upload();assert.equal(u.inspected(),1);assert.equal(u.calls(),0);
 assert.equal(u.el("target").value,"");assert.equal(u.el("mapping").hidden,true);
 u.change("target","CONSOLIDADO 2026");
 assert.equal(u.el("source-3").value,"UNISALUD 2026");
 u.portal.cruce=false;await u.run();assert.equal(u.calls(),0);
 u.portal.cruce=true;await u.run();assert.equal(u.calls(),1);
 assert.equal(u.el("result").hidden,false);
 assert.match(u.el("values").innerHTML,/\$92/);
 u.change("month","12");assert.match(u.el("values").innerHTML,/\$108/);
 u.portal.exportacion=false;await u.el("download").onclick();assert.equal(u.download(),null);
 u.portal.exportacion=true;await u.el("download").onclick();assert.match(u.download().name,/2026_Noviembre\.xlsx/);
 u.el("module").isConnected=false;await u.upload();assert.equal(u.inspected(),1);
});
test("cambio de año y selección parcial sin conservar el resultado anterior",async()=>{
 const u=ui();u.render();await u.upload();u.change("target","CONSOLIDADO 2026");
 u.change("all",false);assert.equal(u.el("update").disabled,true);assert.equal(u.el("source-1").disabled,true);
 u.change("use-0",true);u.change("source-0","Actualizada");await u.run();
 assert.deepEqual(u.choice().sources,[{id:"tabla2026-0",sheet:"Actualizada"}]);
 assert.match(u.el("values").innerHTML,/Actualizada/);
 u.el("back").onclick();assert.equal(u.el("result").hidden,true);await u.el("download").onclick();assert.equal(u.download(),null);
 u.change("target","CONSOLIDADO 2025");assert.equal(u.el("source-0").value,"PARTICULAR 2025");
 assert.doesNotMatch(u.el("rows").innerHTML,/td-use-3/);
 await u.run();assert.equal(u.choice().sources.length,3);
 assert.doesNotMatch(u.el("values").innerHTML,/Valor bruto|UNISALUD|Actualizada/);
 await u.el("download").onclick();assert.match(u.download().name,/2025_Noviembre\.xlsx/);
});
test("la advertencia de otro año requiere confirmación y se restablece al cambiar la hoja",async()=>{
 const u=ui();u.render();await u.upload();u.change("target","CONSOLIDADO 2026");
 u.change("source-2","PAC 2025");assert.equal(u.el("warning").hidden,false);assert.equal(u.el("update").disabled,true);
 u.change("confirm",true);assert.equal(u.el("update").disabled,false);
 u.change("source-2","PAC 2027");assert.equal(u.el("confirm").checked,false);assert.equal(u.el("update").disabled,true);
 u.change("source-2","PAC 2026");assert.equal(u.el("warning").hidden,true);assert.equal(u.el("update").disabled,false);
});
test("ruta, carga y procesamiento sin almacenamiento ni envío de libros",()=>{
 assert.match(read("app.js"),/requested==="tabla-dinamica"&&Portal.canExport&&Portal.crossAllowed/);
 assert.match(read("acceso-menu.js"),/"exportar.js","consolidado.js","tabla-dinamica.js"/);
 assert.doesNotMatch(read("consolidado.js")+read("tabla-dinamica.js"),/fetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|Archive\./);
});
