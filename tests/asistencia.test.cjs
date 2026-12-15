const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../web/engine.js"),F=require("../web/files.js"),A=require("../web/asistencia.js");
require("../web/exportar.js");
function base(csv){
 return {doc:0,name:-1,type:-1,date:1,visit:-1,base:E.makeBase(F.parseCSV(csv,";"),"prueba")};
}
const inputs=()=>[
 base("Documento;Paciente\n001;Ana\n001;Ana\n22;Juan"),
 base("Documento;Paciente\n001;Ana\n33;Rosa\n44;Luis"),
 base("Documento;Fecha;Id\n001;20260201;A\n001;10/12/2025;B\n001;2026-02-09 10:15;C\n33;2026-03-12;D\n99;20261201;E\n;20261201;F")
];
test("dos hojas con las mismas 11 columnas y conteo anual",()=>{
 const s=inputs();s[0].name=s[1].name=1;
 const r=A.combine(s);
 assert.deepEqual(r.rows[0][0],r.rows[1][0]);assert.equal(r.rows[0][0].length,11);
 assert.deepEqual(r.rows[0][1],["","001","Ana","","","HIPERTENSIÓN - DIABETES","10/12/2025","01/02/2026","",2,"ASISTIÓ"]);
 assert.deepEqual(r.rows[1][1],["","22","Juan","","","HIPERTENSIÓN","","","",0,"NO ASISTIÓ"]);
 assert.equal(r.rows[0][2][5],"DIABETES");
 assert.deepEqual([r.total,r.visits,r.yearTotal,r.extra,r.missing],[4,4,3,1,1]);
 assert.equal(A.combine(s,true).rows[0][1][11],"09/02/2026");
});
test("sexo, edad y prestación reciente por fecha y hora, con datos en varias hojas",()=>{
 const s=inputs();s[0].type=2;s[0].sex=3;s[1].age=2;s[0].name=1;
 s[0].base.rows[0].v.push("CC","F");s[1].base.rows[0].v.push("45");
 s[2]=base("Documento;Fecha;Prestación DESC\n001;2026-03-10 17:00;Control\n001;2026-03-10 08:00;Consulta\n001;2026-01-31;Inicial");
 s[2].service=2;
 assert.deepEqual(A.combine(s).rows[0][1],["CC","001","Ana","F",45,"HIPERTENSIÓN - DIABETES","31/01/2026","10/03/2026","Control",3,"ASISTIÓ"]);
});
test("fecha inválida y cita repetida",()=>{
 const s=inputs();s[2]=base("Documento;Fecha;Id\n001;31/02/2026;A\n001;31/02/2026;A");s[2].visit=2;
 const r=A.combine(s);assert.equal(r.visits,1);assert.equal(r.invalid,1);assert.equal(r.rows[0][1][9],0);assert.equal(r.rows[0][1][10],"ASISTIÓ");
});
test("tipo de documento separa pacientes con igual número",()=>{
 const s=inputs();s.forEach((x,i)=>{x.type=3;x.base.rows.forEach(r=>r.v[3]=i===1?"TI":"CC");});
 const r=A.combine(s);assert.equal(r.total,5);assert.equal(r.counts[3],0);
});
test("fechas de Excel, ISO y día/mes/año",()=>{
 assert.equal(A.dateKey("46023"),"2026-01-01");
 assert.equal(A.dateKey("29/2/2024"),"2024-02-29");
 assert.equal(A.dateKey("2023-02-29"),"");
});
test("dos hojas y compatibilidad con informes de una hoja",async()=>{
 const r=A.combine(inputs()),tabs=[["Asistieron a cita",r.rows[0]],["No asistieron a cita",r.rows[1]]];
 const x=F.xlsxSheets(tabs);assert.ok(x.size>1000);assert.ok(F.xlsxReport(r.rows[0]).size>1000);
 if(process.env.TEST_XLSX)require("node:fs").writeFileSync(process.env.TEST_XLSX,Buffer.from(await x.arrayBuffer()));
});
