const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const guide=require("../web/guia-facturacion.js");
test("catálogos completos y matriz conforme a la tabla suministrada",()=>{
 const d=guide.data;
 assert.equal(d.coverage.length,17);assert.equal(d.payment.length,4);assert.equal(d.users.length,13);assert.equal(d.recaudo.length,5);
 assert.equal(d.coverage[14][1],"Particular");
 assert.deepEqual(d.matrix[0],[1,[],[],[]]);assert.deepEqual(d.matrix[2],[3,[],[],[]]);
 assert.deepEqual(d.matrix[3],[4,[1,4],[10],[5]]);
 assert.deepEqual(d.matrix[4],[5,[1,2,3,4],[9],[4,5]]);
 assert.deepEqual(d.matrix[14],[15,[1,4],[12],[4,5]]);
 assert.deepEqual(d.matrix[15],[16,[1,2,3,4],[1,2,3],[1,2,4,5]]);
 assert.deepEqual(d.matrix[16],[17,[1,2,3,4],[4],[2,4,5]]);
 assert.equal(guide.matrixCodes(16,3),"01*, 02***, 04, 05");
 assert.equal(guide.matrixCodes(17,3),"02***, 04, 05");
 assert.match(d.warning,/No cobre cuota moderadora al régimen subsidiado/);
 for(const [id,p,u,r] of d.matrix){assert.equal(d.coverage[id-1][0],id);assert.ok(p.every(x=>x>=1&&x<=4));assert.ok(u.every(x=>x>=1&&x<=13));assert.ok(r.every(x=>x>=1&&x<=5));}
});
test("búsqueda por código, texto sin tildes y filtro por usuario",()=>{
 assert.equal(guide.filterRows().length,17);
 assert.deepEqual(guide.filterRows("15").map(r=>r[0]),[15]);
 assert.deepEqual(guide.filterRows("particular","12").map(r=>r[0]),[15]);
 assert.ok(guide.filterRows("regimen subsidiado").some(r=>r[0]===17));
 assert.equal(guide.filterRows("15","01").length,0);
 assert.ok(guide.filterRows("","04").some(r=>r[0]===17));
});
test("ruta, menú, carga del módulo y PDF descargable",()=>{
 const read=f=>fs.readFileSync(path.join(__dirname,"..","web",f),"utf8");
 assert.match(read("app.js"),/requested==="guia-facturacion"/);
 assert.match(read("app.js"),/GuiaFacturacion.render/);
 assert.match(read("acceso-menu.js"),/"guia-facturacion.js","app.js"/);
 assert.match(read("login.html"),/guia-facturacion.css/);
 assert.equal(fs.readFileSync(path.join(__dirname,"../web/docs/Guia_de_facturacion_Resolucion_948_2026.pdf")).subarray(0,4).toString(),"%PDF");
});
test("renderizado y filtros enlazados al DOM, sin intervención de otros módulos",()=>{
 const vm=require("node:vm"),read=f=>fs.readFileSync(path.join(__dirname,"..","web",f),"utf8");
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const G=vm.runInNewContext(read("guia-facturacion.js")+";GuiaFacturacion",{esc,ic:n=>"<i>"+n+"</i>"});
 const nodes={};
 const host={innerHTML:"",querySelector:s=>nodes[s]??={value:"",innerHTML:"",textContent:"",addEventListener(name,fn){this[name]=fn},focus(){}}};
 G.render(host);
 assert.match(host.innerHTML,/Descargar PDF/);
 assert.match(nodes["#guide948-count"].textContent,/17 de 17/);
 nodes["#guide948-query"].value="15";nodes["#guide948-query"].input();
 assert.match(nodes["#guide948-count"].textContent,/1 de 17/);
 assert.match(nodes["#guide948-grid"].innerHTML,/Particular/);
 nodes["#guide948-user"].value="4";nodes["#guide948-user"].change();
 assert.match(nodes["#guide948-count"].textContent,/0 de 17/);
 nodes["#guide948-reset"].click();
 assert.match(nodes["#guide948-count"].textContent,/17 de 17/);
});
