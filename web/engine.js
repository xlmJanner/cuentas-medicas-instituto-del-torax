/* ConciliaMed · Motor de conciliación independiente de la interfaz. */
(() => {
  "use strict";
  const MAX_ROWS = 100000, MAX_COLS = 512, MAX_CELLS = 4000000;
  const labels = {equal:"Coincide", present:"En ambas bases", different:"Con diferencias", onlyA:"Solo en base 1", onlyB:"Solo en base 2", duplicate:"Clave repetida", missing:"Sin clave", review:"Revisar campos"};
  const modeLabels = {text:"Texto flexible", exact:"Texto exacto", cop:"Número · coma decimal", decimal:"Número · punto decimal", date:"Fecha · día/mes/año"};
  const fieldLabels = {equal:"Coincide", different:"Diferente", empty:"Ambos vacíos", invalid:"Formato por revisar"};
  const str = value => String(value ?? "");
  const fold = value => str(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().replace(/\s+/g," ").toLocaleLowerCase("es");
  const headerName = value => fold(value).replace(/[^a-z0-9]/g,"");
  const headerAliases = [
    ["extidentificationnumid","afiliadonumero","numeroidentificacion","documento","numerodocumento","numerodedocumento","nrodocumento","numdocumento","numdocumentoidentificacion","ndocumento","numerodeidentificacion","identificacion","cedula","identificacionpaciente","documentopaciente","documentodelpaciente","idpaciente","identificaciondelpaciente"],
    ["nombreafiliadoid","nombreafiliado","paciente","nombredelpaciente","nombrepaciente","nombrecompleto","nombre","nombresyapellidos","usuario"],
    ["eps","entidad","aseguradora","asegurador","entidadresponsable","entidadpagadora"],
    ["factura","numerodefactura","numerofactura","nfactura","nrofactura"],
    ["valor","importe","valorcuenta","valorfactura","valorfacturado","monto","valortotal","totalfactura"],
    ["fecha","fechadeatencion","fechaatencion","fechadelservicio","fechaservicio"],
    ["tipodocumento","tipodedocumento","tipoidentificacion","tipodeidentificacion"]
  ];
  function family(header) {
    const name = headerName(header);
    const index = headerAliases.findIndex(group => group.includes(name));
    return index < 0 ? name : "#" + index;
  }
  function makeBase(matrix, name, headerRow = 1, sheet = "") {
    if (!Number.isInteger(headerRow) || headerRow < 1 || headerRow > matrix.length) throw Error("Elige una fila de encabezados que exista en el archivo.");
    const first = matrix[headerRow - 1] || [];
    if (!first.some(cell => str(cell).trim())) throw Error("La fila seleccionada está vacía. Elige la fila que contiene los nombres de las columnas.");
    let width = first.length;
    for (let i = headerRow; i < matrix.length; i++) {
      if (matrix[i]) width = Math.max(width, matrix[i].length);
    }
    if (matrix.length - headerRow > MAX_ROWS || width > MAX_COLS || width * (matrix.length - headerRow) > MAX_CELLS) throw Error("La hoja supera el límite de 100.000 filas, 512 columnas o 4 millones de celdas. Divide la base en archivos más pequeños.");
    const used = new Set();
    const headers = Array.from({length:width}, (_, i) => {
      const name = str(first[i]).trim() || "Columna " + (i + 1);
      let label = name, n = 2;
      while (used.has(fold(label))) label = name + " (" + n++ + ")";
      used.add(fold(label));
      return label;
    });
    const rows = [];
    for (let i = headerRow; i < matrix.length; i++) {
      const v = matrix[i];
      if (v?.some(cell => str(cell).trim() !== "")) rows.push({n:i + 1, v:Array.from(v,str), ...(v.numeric ? {numeric:v.numeric} : {})});
    }
    if (!rows.length) throw Error("La hoja tiene encabezados, pero no contiene registros. Revisa la fila seleccionada.");
    return {name, sheet, headers, rows, demo:false};
  }
  function matchesRows(base,col,query,contains=false) {
    const q=fold(query); if(!base||!q)return [];
    return base.rows.filter(r=>contains?fold(r.v[col]).includes(q):fold(r.v[col])===q);
  }
  function demoBases() {
    const people=["Ana Torres","Luis Ríos","Carolina Vega","Mateo López","Paula Mora","Daniel Cruz","Sara Gil","Nicolás Pérez","Laura Díaz","Tomás León","Sofía Marín","Juan Solano","María Luna","Lucas Ortiz"];
    const sums=[145000,238500,89500,312000,128000,465000,210000,95500,187000,345000,78000,164000,99000,156000];
    const h1=["Documento","Paciente","EPS","Factura","Valor","Fecha de atención"],h2=["Identificación","Nombre del paciente","Entidad pagadora","Número de factura","Valor total","Fecha de atención"];
    const row=i=>["DEMO-"+String(i+1).padStart(4,"0"),people[i],"EPS SURA","FE-"+(1301+i),String(sums[i]),String(2+i).padStart(2,"0")+"/11/2026"];
    const a=makeBase([h1,...Array.from({length:12},(_,i)=>row(i))],"Facturación IPS.csv");
    const b=makeBase([h2,...[0,1,2,3,4,5,6,7,12,13].map(i=>{
      const r=row(i); if(i===1)r[4]="233500"; if(i===3)r[3]="FE-1404"; if(i===6)r[5]="09/11/2026"; return r;
    })],"Reporte EPS SURA.csv");
    a.demo=b.demo=true; return [a,b];
  }
  const api={MAX_ROWS,MAX_COLS,MAX_CELLS,labels,modeLabels,fieldLabels,str,fold,headerName,family,makeBase,matchesRows,demoBases};
  globalThis.MedEngine=api;
  if(typeof module!=="undefined" && module.exports)module.exports=api;
})();
