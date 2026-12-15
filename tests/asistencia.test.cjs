const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../web/engine.js"),F=require("../web/files.js"),A=require("../web/asistencia.js");
require("../web/exportar.js");
function base(csv){
 return {doc:0,name:-1,type:-1,auth:1,visit:-1,base:E.makeBase(F.parseCSV(csv,";"),"prueba")};
}
const inputs=()=>[
 base("Documento;Paciente\n001;Ana\n001;Ana\n22;Juan"),
 base("Documento;Paciente\n001;Ana\n33;Rosa\n44;Luis"),
 base("Documento;Fecha;Id\n001;20260201;A\n001;10/12/2025;B\n001;2026-02-09 10:15;C\n33;2026-03-12;D\n99;20261201;E\n;20261201;F")
];
test("dos hojas con las mismas 15 columnas y conteo anual",()=>{
 const s=inputs();s[0].name=s[1].name=1;
 const r=A.combine(s);
 assert.deepEqual(r.rows[0][0],r.rows[1][0]);assert.equal(r.rows[0][0].length,15);
 assert.deepEqual(r.rows[0][1],["","001","Ana","","","","","","HIPERTENSIÓN - DIABETES","10/12/2025","01/02/2026","09/02/2026","",2,"ASISTIÓ"]);
 assert.deepEqual(r.rows[1][1],["","22","Juan","","","","","","HIPERTENSIÓN","","","","",0,"NO ASISTIÓ"]);
 assert.equal(r.rows[0][2][8],"DIABETES");
 assert.deepEqual([r.total,r.visits,r.yearTotal,r.extra,r.missing],[4,4,3,1,1]);
 assert.equal(A.combine(s,true).rows[0][1][15],"09/02/2026");
});
test("sexo, edad y prestación reciente por fecha y hora, con datos en varias hojas",()=>{
 const s=inputs();s[0].type=2;s[0].sex=3;s[1].age=2;s[0].name=1;
 s[0].base.rows[0].v.push("CC","F");s[1].base.rows[0].v.push("45");
 s[2]=base("Documento;Fecha;Prestación DESC\n001;2026-03-10 17:00;Control\n001;2026-03-10 08:00;Consulta\n001;2026-01-31;Inicial");
 s[2].service=2;
 assert.deepEqual(A.combine(s).rows[0][1],["CC","001","Ana","F",45,"","","","HIPERTENSIÓN - DIABETES","31/01/2026","10/03/2026","10/03/2026","Control",3,"ASISTIÓ"]);
});
test("fecha inválida y cita repetida",()=>{
 const s=inputs();s[2]=base("Documento;Fecha;Id\n001;31/02/2026;A\n001;31/02/2026;A");s[2].visit=2;
 const r=A.combine(s);assert.equal(r.visits,1);assert.equal(r.invalid,1);assert.equal(r.rows[0][1][13],0);assert.equal(r.rows[0][1][14],"ASISTIÓ");
});
test("el tipo distinto o vacío no excluye un número coincidente",()=>{
 const s=inputs();s.forEach((x,i)=>{x.type=3;x.base.rows.forEach(r=>r.v[3]=["CC","TI",""][i]);});
 const r=A.combine(s);assert.equal(r.total,4);assert.equal(r.counts[3],1);
 assert.equal(r.diabetesAttended,2);assert.equal(r.hypertensionAttended,1);
 assert.doesNotMatch(A.render.toString(),/tipos? distintos?/i);assert.equal(r.rows[0][1][0],"CC");
});
test("33 documentos únicos de diabetes con repeticiones, formato de Excel y doble diagnóstico",()=>{
 const s=inputs();
 s[0].base.rows=[{v:["1.234.001","CC"]}];
 s[1].base.rows=Array.from({length:35},(_,i)=>({v:["0"+(1234000+i),"TI"]}));
 s[2].base.rows=Array.from({length:33},(_,i)=>({v:[String(1234000+i)+".0","20260101","1"]}));
 s[2].base.rows.push({v:["1 234 001","20260202",""]},{v:["","20260303","CC"]});
 s[0].type=s[1].type=1;s[2].type=2;
 const r=A.combine(s);
 assert.equal(r.diabetesAttended,33);assert.equal(r.hypertensionAttended,1);
 assert.equal(r.rows[0].length,34);assert.equal(r.rows[1].length,3);assert.equal(r.yearTotal,34);
 assert.equal(r.rows[0][1][13],2);assert.equal(r.rows[0][1][8],"HIPERTENSIÓN - DIABETES");
 s[2].base.rows.shift();assert.equal(A.combine(s).diabetesAttended,32);
});
test("fechas de Excel, ISO y día/mes/año",()=>{
 assert.equal(A.dateKey("46023"),"2026-01-01");
 assert.equal(A.dateKey("29/2/2024"),"2024-02-29");
 assert.equal(A.dateKey("2023-02-29"),"");
});
function allBases(){
 const s=inputs();
 s[0]=Object.assign(base("Documento;Nombre;Teléfono;Dirección;Clasificación Riesgo Marcación - 247 Id\n001;Ana;00301;Calle 1;Medio\n22;Juan;0044;Carrera 2;Alto"),{phone:2,address:3,name:1,risk:4});
 s[1]=Object.assign(base("Documento;Clasificación Riesgo Marcación - 247 Id\n001;Medio\n33;Bajo\n44;Alto"),{risk:1});
 s[2]=Object.assign(base("Documento;Fecha;Prestación DESC;Fecha Emision Autorizacion ID\n001;2026-09-30;Control;20260111\n001;2026-02-01;Consulta;31/01/2026\n001;2026-03-01;Consulta;31/02/2026"),{service:2,auth:3});
 return s;
}
test("Marcas aporta el riesgo sin sumar citas ni pacientes y la emisión determina las citas",()=>{
 const s=allBases(),r=A.combine(s);
 assert.equal(A.matchColumn(s[1].base.headers,"Clasificacion Riesgo Marcacion - 247 ID"),1);
 assert.equal(A.matchColumn(s[2].base.headers,"Fecha Emisión Autorización ID"),3);
 assert.deepEqual(r.rows[0][1],["","001","Ana","","","00301","Calle 1","Medio","HIPERTENSIÓN - DIABETES","11/01/2026","31/01/2026","31/01/2026","Consulta",2,"ASISTIÓ"]);
 assert.equal(r.rows[1][1][7],"Alto");assert.equal(r.rows[1][1][11],"");assert.equal(r.badAuth,1);
 assert.equal(r.rows[1][2][7],"Bajo");assert.equal(r.total,4);assert.equal(r.visits,3);
});
test("la marca de diabetes completa el riesgo ausente en hipertensión",()=>{
 const s=allBases();s[0].base.rows[0].v[4]="";
 const r=A.combine(s);assert.equal(r.rows[0][1][7],"Medio");assert.equal(r.conflicts,0);
});
test("riesgos distintos se conservan en la misma fila",()=>{
 const s=allBases();s[1].base.rows[0].v[1]="Alto";const r=A.combine(s);
 assert.equal(r.conflicts,1);assert.equal(r.rows[0][1][7],"Medio / Alto");
});
test("dos hojas y compatibilidad con informes de una hoja",async()=>{
 const r=A.combine(allBases()),tabs=[["Asistieron a cita",r.rows[0]],["No asistieron a cita",r.rows[1]]];
 const x=F.xlsxSheets(tabs);assert.ok(x.size>1000);assert.ok(F.xlsxReport(r.rows[0]).size>1000);
 if(process.env.TEST_XLSX)require("node:fs").writeFileSync(process.env.TEST_XLSX,Buffer.from(await x.arrayBuffer()));
});

test("encabezados originales de marcas y atenciones, fecha única y apellidos",async()=>{
 const h=["Ext Identification   Num Id","Ext Identification Type Op Id","Nombre Afiliado Id","Sexo Id","Edad Id","Teléfono Id","Dirección Id","Clasificación Riesgo Marcación - 247 Id"];
 const a=["Prestación DESC","Afiliado Segundo Apellido","Afiliado Primer Apellido","Afiliado Numero_Identificacion","Afiliado Codigo_Tipo_Identificacion","Sexo Afiliado EPS DESC","Fecha Emision Autorizacion ID","Edad Id","Teléfono Id","Dirección Id"];
 const sheets=[[["Informe"],h,["001","CC","","","47","0031","Calle 1","Alto"]],[h,["001","CC","","","","","","Alto"]],[["Atenciones"],[],a,["Limpieza","Ríos","Pérez","001","CC","F","20260201","99","xxxx","Otra"],["Control","Ríos","Pérez","001","CC","F","20260502"]]];
 const slots=[];
 for(let i=0;i<3;i++){
  const f=await A.locate({sheets:["Notas","Datos"],sheet:async k=>k?sheets[i]:[["Resumen"]]},i);
  assert.equal(f.sheet,1);
  const base=E.makeBase(f.matrix,"prueba",f.row);
  const cols=A.detect(base.headers,i);
  assert.ok(Object.values(cols).every(n=>n>=0));
  slots.push({base,...cols});
 }
 assert.equal(slots[2].age,undefined);
 assert.deepEqual(A.combine(slots).rows[0][1],["CC","001","Pérez Ríos","F",47,"0031","Calle 1","Alto","HIPERTENSIÓN - DIABETES","01/02/2026","02/05/2026","02/05/2026","Control",2,"ASISTIÓ"]);
 slots[1].base.rows[0].v[2]="Ana Pérez Ríos";
 assert.equal(A.combine(slots).rows[0][1][2],"Ana Pérez Ríos");
});
test("plantilla de tres hojas con columnas automáticas",()=>{
 for(let i=0;i<3;i++){
  const headers=Object.values(A.schema(i));
  assert.deepEqual(Object.values(A.detect(headers,i)),headers.map((_,j)=>j));
 }
});
