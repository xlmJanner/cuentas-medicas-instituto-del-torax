"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const dir=fs.existsSync(path.resolve(__dirname,"../web/rips-local.js"))?"../web":"..";
const R=require(dir+"/rips-local.js");
const source=name=>fs.readFileSync(path.join(__dirname,dir,name),"utf8");

function make(){
  return {numFactura:"PRUEBA-001",numDocumentoIdObligado:"900000000",numNota:null,tipoNota:null,usuarios:[{
    consecutivo:1,tipoDocumentoIdentificacion:"CC",numDocumentoIdentificacion:"0000123",fechaNacimiento:"1999-04-30",codSexo:"F",tipoUsuario:"01",
    servicios:{consultas:[{consecutivo:1,codConsulta:"890201",codPrestador:"990000000000",fechaInicioAtencion:"2026-03-15 08:05",numAutorizacion:"A-01",
      valorPagoModerador:0,numFEVPagoModerador:null,conceptoRecaudo:"05",vrServicio:15000}]}
  }]};
}
const user=d=>d.usuarios[0];
const line=d=>user(d).servicios.consultas[0];
function paid(){
  const d=make();Object.assign(line(d),{conceptoRecaudo:"04",valorPagoModerador:12345,numFEVPagoModerador:"REC-9"});return d;
}
const xml={id:"PRUEBA-001",issuer:"900000000",kind:"Invoice",cover:2,pay:4,lines:[{ref:"REC-9",value:12345,kind:"01"}]};
const state=x=>R.state(x.result,x.applied.length).title;
test("JSON limpio sin XML da carga exitosa",()=>{
  const d=make(),r=R.inspect(R.parse("\uFEFF"+JSON.stringify(d)));
  assert.equal(R.state(r).title,"Carga exitosa");assert.equal(r.services,1);assert.deepEqual(R.correct(d).data,d);
});
test("normaliza en una sola pasada sin alterar el original ni los identificadores",()=>{
  const d=make();Object.assign(user(d),{tipoUsuario:1,consecutivo:"01",fechaNacimiento:"19990430"});
  Object.assign(line(d),{conceptoRecaudo:" 5 ",consecutivo:"1",vrServicio:"15000",valorPagoModerador:"0"});
  const original=JSON.stringify(d),x=R.correct(d);
  assert.equal(x.applied.length,7);assert.equal(state(x),"Corrección exitosa");
  assert.deepEqual(x.data,make());assert.equal(JSON.stringify(d),original);assert.equal(R.correct(x.data).applied.length,0);
});
test("anticipo inválido sin pago ni recibo en consulta",()=>{
  const d=make();line(d).conceptoRecaudo="04";const x=R.correct(d);assert.deepEqual(x.data,make());assert.equal(state(x),"Corrección exitosa");
});
test("no convertir un cobro real en no aplica",()=>{
  const d=paid(),x=R.correct(d);assert.equal(state(x),"Requiere revisión");assert.deepEqual(d,x.data);assert.match(x.result.pending[0].msg,/RVC092/);
});
test("recaudo positivo por FEV con obligado, número, referencia e importe coincidentes",()=>{
  const x=R.correct(paid(),{xml});assert.equal(state(x),"Corrección exitosa");assert.equal(line(x.data).conceptoRecaudo,"01");assert.equal(line(x.data).valorPagoModerador,12345);
});
test("un XML de otra factura, emisor, nota, referencia o monto nunca justifica la sustitución",()=>{
  for(const patch of [{issuer:"X"},{id:"B"},{kind:"CreditNote"},{lines:[{...xml.lines[0],value:1}]},{lines:[{...xml.lines[0],ref:"Z"}]},{lines:[...xml.lines,...xml.lines]},{lines:[{...xml.lines[0],kind:"04"}]}]){
    const x=R.correct(paid(),{xml:{...xml,...patch}});assert.equal(line(x.data).conceptoRecaudo,"04");assert.ok(x.result.total);
  }
});
test("el tipo de usuario no se inventa si hay más de una opción",()=>{
  const d=make();user(d).tipoUsuario="99";const x=R.correct(d,{cover:16});assert.equal(user(x.data).tipoUsuario,"99");assert.ok(x.result.total);
});
test("cobertura única respaldada en XML de la misma factura",()=>{
  const d=make();user(d).tipoUsuario="99";const x=R.correct(d,{xml:{...xml,cover:8,lines:[]}});
  assert.equal(user(x.data).tipoUsuario,"05");assert.equal(state(x),"Corrección exitosa");
  assert.equal(user(R.correct(d,{cover:8}).data).tipoUsuario,"99");
});
test("una referencia verificada corrige ambos campos, incluso sin XML",()=>{
  const d=paid(),reference=paid();user(d).tipoUsuario="88";user(reference).tipoUsuario="02";line(reference).conceptoRecaudo="01";
  const x=R.correct(d,{reference});assert.deepEqual(x.data,reference);assert.equal(state(x),"Corrección exitosa");
});
test("no cruzar importes o personas diferentes ni duplicados",()=>{
  for(const change of [r=>user(r).numDocumentoIdentificacion="otro",r=>line(r).numAutorizacion="X",r=>line(r).valorPagoModerador=99,
    r=>r.usuarios.push(structuredClone(user(r))),r=>user(r).servicios.consultas.push(structuredClone(line(r))),r=>r.numFactura="otra",r=>r.numNota="otra"]){
    const ref=paid();line(ref).conceptoRecaudo="02";change(ref);
    const x=R.correct(paid(),{reference:ref});assert.equal(line(x.data).conceptoRecaudo,"04");assert.ok(x.result.total);
  }
});
test("soportes contradictorios quedan en revisión",()=>{
  const reference=paid();line(reference).conceptoRecaudo="02";
  const x=R.correct(paid(),{xml,reference});assert.equal(line(x.data).conceptoRecaudo,"04");assert.ok(x.result.total);
});
test("un importe positivo con 05 no se borra ni se aprueba",()=>{
  const d=paid();line(d).conceptoRecaudo="05";const x=R.correct(d);
  assert.equal(state(x),"Requiere revisión");assert.deepEqual(x.data,d);
});
test("las órdenes de medicamentos con varios ítems requieren revisión si el recaudo es ambiguo",()=>{
  const d=make(),u=user(d);line(d).conceptoRecaudo="04";u.servicios.medicamentos=u.servicios.consultas;delete u.servicios.consultas;
  assert.equal(state(R.correct(d)),"Requiere revisión");
});
test("solo se corrige la parte inequívoca",()=>{
  const d=paid();user(d).tipoUsuario=1;const x=R.correct(d);
  assert.equal(state(x),"Corrección parcial");assert.equal(user(x.data).tipoUsuario,"01");assert.equal(line(x.data).conceptoRecaudo,"04");
});
test("fechas imposibles, importes negativos, factura vacía, CUV y servicios ausentes nunca pasan",()=>{
  for(const change of [d=>user(d).fechaNacimiento="2025-02-29",d=>line(d).valorPagoModerador=-5,d=>d.numFactura=" ",d=>user(d).servicios={},d=>user(d).servicios.consultas=[null],d=>d.usuarios=[]]){
    const d=make();change(d);assert.ok(R.inspect(d).total);
  }
  assert.ok(R.inspect({CodigoUnicoValidacion:"EJEMPLO"}).total);
});
test("rechazar claves duplicadas o ambiguas, sintaxis inválida y números inseguros",()=>{
  for(const s of ['{"x":1,"\\u0078":2}','{"x":9007199254740993}','{"x":1.000000000000000001}','{"__proto__":{}}','{"usuarios":','[]'])assert.throws(()=>R.parse(s));
});
test("claves vacías y repetidas no se renumeran ni se pierden registros",()=>{
  const d=make();user(d).servicios.consultas.push({...line(d)});const x=R.correct(d);assert.ok(x.result.total);assert.deepEqual(x.data,d);
});
test("lectura múltiple sin cruzar datos entre usuarios",()=>{
  const d=make();d.usuarios.push(structuredClone(user(d)));Object.assign(d.usuarios[1],{tipoUsuario:"2",consecutivo:2,numDocumentoIdentificacion:"0000456"});
  const x=R.correct(d);assert.equal(x.result.users,2);assert.equal(x.result.services,2);assert.equal(x.data.usuarios[1].tipoUsuario,"02");
});
test("el corrector carece de operaciones de envío o almacenamiento y el menú conserva las pausas",()=>{
  const files=["rips-local.js","rips-panel.js"].map(source).join("\n");assert.doesNotMatch(files,/fetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|Archive\.|MedFiles\.|postMessage/);
  const ws=source("workspace.js");assert.ok(source("app.js").includes('["fevrips","RIPS y SISPRO"'));
  assert.match(ws,/!paused\.has\(k\).*?"fevrips"/);assert.match(ws,/const paused=.*?"radicacion","autorizaciones"/);
  assert.doesNotMatch(ws,/Aplicar y (re-)?enviar|href="#radicacion"/i);
});

test("un cobro en otro servicio, una nota o un soporte ajeno bloquean la inferencia de 05",()=>{
  const d=make();line(d).conceptoRecaudo="04";
  const withPayment=structuredClone(d);
  user(withPayment).servicios.procedimientos=[{...line(paid()),conceptoRecaudo:"01",codProcedimiento:"890201"}];
  for(const [value,context] of [[withPayment,{}],[{...d,numNota:"NC1",tipoNota:"NC"},{}],[d,{xml:{...xml,id:"OTRA"}}],[d,{reference:{...d,numFactura:"OTRA"}}]]){
    const x=R.correct(value,context);assert.equal(line(x.data).conceptoRecaudo,"04");assert.ok(x.result.total);
  }
});
test("un recaudo en la FEV que no figura en el RIPS impide el aviso de carga exitosa",()=>{
  const x=R.correct(make(),{xml});assert.ok(x.result.total);assert.equal(state(x),"Requiere revisión");
});
test("una fecha de nacimiento distinta invalida el soporte para ambos códigos",()=>{
  const d=paid(),reference=paid();user(reference).fechaNacimiento="2000-02-29";user(reference).tipoUsuario="02";line(reference).conceptoRecaudo="01";
  const x=R.correct(d,{reference});assert.deepEqual(x.data,d);assert.ok(x.result.total);
});
test("referencia compartida por varios servicios solo cuando la suma coincide",()=>{
  const d=paid();line(d).valorPagoModerador=12000;user(d).servicios.consultas.push({...line(d),consecutivo:2,valorPagoModerador:345});
  const x=R.correct(d,{xml});assert.equal(state(x),"Corrección exitosa");assert.equal(x.applied.length,2);
  line(d).valorPagoModerador++;assert.equal(R.correct(d,{xml}).applied.length,0);
});
test("tres mil consultas se revisan sin perder filas ni cambiar otros campos",()=>{
  const d=make(),s=line(d);user(d).servicios.consultas=Array.from({length:3000},(_,i)=>({...s,consecutivo:i+1,conceptoRecaudo:"04"}));
  const x=R.correct(d);assert.equal(x.result.services,3000);assert.equal(x.applied.length,3000);assert.equal(state(x),"Corrección exitosa");
  assert.ok(user(x.data).servicios.consultas.every((q,i)=>q.conceptoRecaudo==="05"&&q.consecutivo===i+1&&q.vrServicio===15000));
});
