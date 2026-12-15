const test=require("node:test"),assert=require("node:assert/strict");
const E=require("../web/engine.js"),F=require("../web/files.js"),A=require("../web/asistencia.js");
require("../web/exportar.js");
function base(csv){
 return {doc:0,name:1,type:-1,date:1,visit:-1,base:E.makeBase(F.parseCSV(csv,";"),"prueba")};
}
const inputs=()=>[
 base("Documento;Paciente\n001;Ana\n001;Ana\n22;Juan"),
 base("Documento;Paciente\n001;Ana\n33;Rosa\n44;Luis"),
 base("Documento;Fecha;Id\n001;20260201;A\n001;10/12/2025;B\n001;2026-02-09 10:15;C\n33;2026-03-12;D\n99;20261201;E\n;20261201;F")
];
test("un paciente por documento y una columna por cita, ordenadas por fecha",()=>{
 const r=A.combine(inputs());
 assert.deepEqual(r.rows[0][1],["001","Ana","HIPERTENSIÓN - DIABETES",3,"Diciembre 2025","Febrero 2026","Febrero 2026"]);
 assert.deepEqual(r.rows[0][2],["33","Rosa","DIABETES",1,"Marzo 2026"]);
 assert.deepEqual(r.rows[1].slice(1),[["22","Juan","HIPERTENSIÓN",0],["44","Luis","DIABETES",0]]);
 assert.deepEqual([r.total,r.visits,r.extra,r.missing],[4,4,1,1]);
});
test("sin fecha sigue contando como asistencia y se puede agrupar por ID de cita",()=>{
 const s=inputs();s[2]=base("Documento;Fecha;Id\n001;31/02/2026;A\n001;31/02/2026;A");
 assert.equal(A.combine(s).visits,2);s[2].visit=2;
 const r=A.combine(s);assert.equal(r.visits,1);assert.equal(r.invalid,1);assert.equal(r.rows[0][1][4],"Fecha por revisar");
});
test("tipo de documento separa homónimos y conserva identificadores",()=>{
 const s=inputs();s[0].type=2;assert.throws(()=>A.combine(s));
 s.forEach((x,i)=>{x.type=3;x.base.rows.forEach(r=>r.v[3]=i===1?"TI":"CC");});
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
