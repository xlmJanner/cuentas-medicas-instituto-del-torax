"use strict";
const Asistencia=(()=>{
 const sources=["Hipertensión","Diabetes","Atenciones"];
 const riskLabel="Clasificación Riesgo Marcación - 247 Id",authLabel="Fecha Emision Autorizacion ID";
 const matchColumn=(list,label)=>list.findIndex(h=>MedEngine.headerName(h)===MedEngine.headerName(label));
 const titles=["Asistieron a cita","No asistieron a cita"];
 const headers=["TIPO ID","NÚMERO IDENTIFICACIÓN","NOMBRE AFILIADO","SEXO","EDAD","TELÉFONO","DIRECCIÓN","CLASIFICACIÓN RIESGO","DIAGNÓSTICO (CLASIFICACIÓN PARÁMETRO - 7 ID)","FECHA CITA","FECHA CITA 2","FECHA EMISIÓN ÚLT. AUTORIZACIÓN","ÚLTIMA PRESTACIÓN ODONTOLÓGICA","N° CITAS 2026","ESTADO ASISTENCIA"];
 const cell=(v,k)=>k>=0?String(v[k]??"").trim():"";
 const display=day=>day?day.split("-").reverse().join("/"):"";
 function stamp(value){
  const time=String(value).match(/[T\s](\d{1,2}):(\d\d)(?::(\d\d))?/);
  return time?time[1].padStart(2,"0")+time[2]+(time[3]||"00"):"000000";
 }
 const norm=v=>String(v??"").trim().toUpperCase().replace(/[\s.]/g,"");
 function dateKey(value){
  const s=String(value??"").trim().split(/[T\s]/)[0];
  let y,m,d;
  if(/^\d{5}(?:[.,]\d+)?$/.test(s)){
   const dt=new Date(Date.UTC(1899,11,30)+parseInt(s,10)*86400000);
   return dt.toISOString().slice(0,10);
  }
  const a=s.match(/^(\d{4})[-/.]?(\d\d)[-/.]?(\d\d)$/)||s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  const b=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if(a)[,y,m,d]=a;else if(b)[,d,m,y]=b;else return "";
  const iso=y+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0");
  return +y>=1900&&+m>=1&&+m<=12&&+d>0&&+d<=31&&new Date(Date.UTC(+y,+m-1,+d)).toISOString().slice(0,10)===iso?iso:"";
 }
 const marks={doc:"Ext Identification Num Id",type:"Ext Identification Type Op Id",name:"Nombre Afiliado Id",sex:"Sexo Id",age:"Edad Id",phone:"Teléfono Id",address:"Dirección Id",risk:riskLabel};
 const visitsMap={doc:"Afiliado Numero_Identificacion",type:"Afiliado Codigo_Tipo_Identificacion",first:"Afiliado Primer Apellido",second:"Afiliado Segundo Apellido",sex:"Sexo Afiliado EPS DESC",auth:authLabel,service:"Prestación DESC"};
 const schema=i=>i===2?visitsMap:marks;
 const aliases={doc:["#0","numeroidentificacion","numdoc","numid","documentoidentidad","nroidentificacion"],type:["#6","tipoid","tipodoc"],name:["#1","nombreafiliado","nombredelafiliado","nombres","apellidosynombres","nombreusuario"],sex:["sexo","genero","sexoafiliado","sexopaciente"],age:["edad","edadanos","edadenanos","edadpaciente","edadafiliado"],phone:["telefono","telefonoafiliado","telefonopaciente","telefonoresidencia","celular","telefonocelular","movil","telefono1","numerotelefono","telefonocontacto"],address:["direccion","direccionafiliado","direccionpaciente","direccionresidencia","direccionderesidencia","domicilio"],service:["descripcionprestacion","prestaciondescripcion","descripciondelaprestacion"]};
 function detect(headers,i){
  const result={};
  for(const [key,label] of Object.entries(schema(i))){
   const exact=matchColumn(headers,label);
   result[key]=exact>=0?exact:headers.findIndex(h=>aliases[key]?.includes(MedEngine.family(h)));
  }
  return result;
 }
 function headerInfo(matrix,i){
  let best={row:1,score:-1};
  for(let n=0;n<Math.min(matrix.length,100);n++){
   const row=matrix[n];if(!row)continue;
   const found=detect(row,i);
   const score=Object.values(found).filter(k=>k>=0).length+(found.doc>=0?5:0)+(found.auth>=0?3:0);
   if(score>best.score)best={row:n+1,score};
  }
  return best;
 }
 async function locate(book,i){
  const target=MedEngine.headerName(sources[i]),list=book.sheets.length?book.sheets.map((h,k)=>({k,match:MedEngine.headerName(h).includes(target)})):[{k:0}];
  list.sort((a,b)=>Number(b.match)-Number(a.match));
  let best,error;
  for(const item of list){
   try{
    const matrix=await book.sheet(item.k),info=headerInfo(matrix,i);
    if(!best||info.score>best.score)best={...info,sheet:item.k,matrix};
    if(info.score>=Object.keys(schema(i)).length+5+(i===2?3:0)||item.match&&info.score>=6)break;
   }catch(e){error=e;}
  }
  if(!best)throw error||Error("No se pudo leer el archivo.");
  return best;
 }
 function documentId(value){
  const raw=String(value??"").normalize("NFKC").trim().toUpperCase().replace(/^'/,"").replace(/[\s\u200B-\u200D\uFEFF]/g,"");
  if(!raw||/^(?:N\/?A|NULL|SINDATO|SINDOCUMENTO|#N\/?A|NAN)$/.test(raw))return "";
  if(/^\d{1,3}(?:[.,]\d{3})+$/.test(raw))return raw.replace(/[.,]/g,"");
  return raw.replace(/^(\d+)[.,]0+$/,"$1").replace(/[.\-‐‑–]/g,"");
 }
 function combine(slots,expand=false){
  const people=new Map();
  let diabetesAttended=0,hypertensionAttended=0,typeDifferences=0;
  let missing=0,extra=0,repeated=0,invalid=0,visits=0,max=2,yearTotal=0,noService=0,badAuth=0,conflicts=0,unmarked=0;
  slots.forEach((s,i)=>{
   const cols=[s.doc,s.type,s.sex,...(i===2?[s.first,s.second,s.visit,s.service,s.auth]:[s.name,s.age,s.phone,s.address,s.risk])].filter(c=>c>=0);
   if(!(s.doc>=0)||i===2&&!(s.auth>=0)||new Set(cols).size!==cols.length)throw Error("Revisa las columnas de "+sources[i]+". Elige columnas distintas para cada campo.");
   for(const {v} of s.base.rows){
    const id=documentId(v[s.doc]),type=norm(cell(v,s.type));
    if(!id){missing++;continue;}
    const key=/^\d+$/.test(id)?id.replace(/^0+(?=\d)/,""):id;
    let p=people.get(key);
    if(!p){
     if(i===2){extra++;continue;}
     p={type,id,mask:0,dates:[],ids:new Map(),latest:"",service:"",auth:"",risks:new Set()};people.set(key,p);
    }
    if(type&&p.type&&type!==p.type)p.typeDifference=true;
    p.type||=type;
    p.sex||=cell(v,s.sex);
    if(i<2){
     for(const field of ["name","age","phone","address"])p[field]||=cell(v,s[field]);
     p.mask|=1<<i;
     const risk=cell(v,s.risk);
     if(risk)p.risks.add(risk);
     continue;
    }
    const surname=[cell(v,s.first),cell(v,s.second)].filter(Boolean).join(" ");
    if(!p.name&&surname.length>(p.surname||"").length)p.surname=surname;
    const rawAuth=cell(v,s.auth),auth=dateKey(rawAuth);
    if(rawAuth&&!auth)badAuth++;
    if(auth>p.auth)p.auth=auth;
    const day=auth,ref=cell(v,s.visit),service=cell(v,s.service);
    const moment=day&&day+stamp(rawAuth);
    if(moment&&(moment>p.latest||moment===p.latest&&service)){
     p.latest=moment;p.service=service;
    }
    if(ref&&p.ids.has(ref)){
     const pos=p.ids.get(ref);
     if(day&&p.dates[pos]&&p.dates[pos]!==day)throw Error("Un paciente tiene el mismo ID de cita en fechas distintas. Revisa el identificador o elige contar cada fila.");
     if(day)p.dates[pos]=day;
     repeated++;continue;
    }
    if(ref)p.ids.set(ref,p.dates.length);
    p.dates.push(day);visits++;max=Math.max(max,p.dates.length);
   }
  });
  if(!people.size)throw Error("No hay pacientes con documento válido en las bases de hipertensión y diabetes.");
  if(expand&&max>16371)throw Error("El número de citas supera el límite de columnas de Excel.");
  const head=headers.slice();
  if(expand)for(let i=3;i<=max;i++)head.push("FECHA CITA "+i);
  const review=new Set(),rows=[[head],[head]],counts=[0,0,0,0];
  for(const p of people.values()){
   counts[p.mask]++;
   const dates=p.dates.filter(Boolean).sort(),attended=p.dates.length>0;
   if(p.typeDifference){typeDifferences++;review.add(p.id);}
   if(attended&&(p.mask&2))diabetesAttended++;
   if(attended&&(p.mask&1))hypertensionAttended++;
   invalid+=p.dates.length-dates.length;
   const count=dates.filter(d=>d.startsWith("2026-")).length;
   yearTotal+=count;
   if(attended&&!p.service)noService++;
   const age=/^\d{1,3}$/.test(p.age)?Number(p.age):p.age;
   if(p.risks.size>1)conflicts++;
   if(!p.risks.size)unmarked++;
   const row=[p.type,p.id,p.name||p.surname||"",p.sex,age,p.phone,p.address,[...p.risks].join(" / "),["","HIPERTENSIÓN","DIABETES","HIPERTENSIÓN - DIABETES"][p.mask],display(dates[0]),display(dates[1]),display(p.auth),p.service,count,attended?"ASISTIÓ":"NO ASISTIÓ"];
   if(expand)for(let i=2;i<dates.length;i++)row.push(display(dates[i]));
   rows[attended?0:1].push(row);
  }
  return {rows,counts,review,diabetesAttended,hypertensionAttended,typeDifferences,missing,extra,repeated,invalid,visits,yearTotal,noService,badAuth,conflicts,unmarked,total:people.size};
 }
 function render(root){
  const slots=sources.map(()=>({})),q=id=>root.querySelector("#att-"+id);
  let revision=0;
  root.innerHTML='<section class="section panel form-card att"><div class="section-heading"><h2>Asistencia a citas</h2><div class="actions">'+(Portal.canExport?'<button class="btn" id="att-blank">Descargar plantilla vacía</button>':'')+'<button class="btn" id="att-clear">Limpiar</button></div></div>'+
   '<p class="body-copy">Carga las tres bases. La hoja, los encabezados y las columnas se detectan automáticamente. Los datos se procesan en este navegador.</p>'+
   '<div class="att-grid">'+sources.map((label,i)=>'<section><h3>'+ (i+1)+' · '+label+'</h3><input type="file" aria-label="Base de '+label+'" id="att-file'+i+'" accept=".xlsx,.csv,.tsv,.txt"><div id="att-slot'+i+'"></div></section>').join("")+'</div>'+
   '<p class="note">El cruce usa únicamente el número de documento. Cada fila de Atenciones cuenta como una cita. Fecha Emision Autorizacion ID determina las fechas, el conteo de 2026 y la última prestación.</p><label class="checkrow"><input id="att-expand" type="checkbox"> Agregar columnas para la tercera cita y las siguientes</label>'+
   '<div class="actions"><button class="btn primary" id="att-run" disabled>Cruzar</button></div><div id="att-msg" role="status"></div><div id="att-result"></div></section>';
  function invalidate(){
   revision++;q("result").replaceChildren();q("msg").textContent="";
   q("run").disabled=slots.some(s=>!s.base||s.doc<0)||!(slots[2].auth>=0);
  }
  q("expand").onchange=invalidate;
  q("clear").onclick=()=>render(root);
  function download(tabs,name){
   const a=document.createElement("a");
   a.href=URL.createObjectURL(F.xlsxSheets(tabs));a.download=name+".xlsx";a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  if(q("blank"))q("blank").onclick=async()=>{
   if(await Portal.authorize("exportacion")&&root.isConnected)
    download(sources.map((name,i)=>[name,[Object.values(schema(i))]]),"Plantilla-hipertension-diabetes");
  };
  function select(box,label,values,selected,change){
   const field=document.createElement("label");field.className="field";field.textContent=label;
   const el=document.createElement("select");el.className="input";el.innerHTML=options(values,selected);
   el.onchange=()=>change(Number(el.value));field.append(el);box.append(field);
  }
  async function prepare(i,s,loaded){
   const outer=q("slot"+i),box=document.createElement("details"),summary=document.createElement("summary"),status=document.createElement("small");summary.textContent="Revisar columnas";box.append(summary);outer.replaceChildren(status,box);s.base=null;invalidate();
   const rev=++s.rev;
   if(s.book.sheets.length)select(box,"Hoja",s.book.sheets.map((h,k)=>[k,h]),s.sheet,k=>{s.sheet=k;s.header=0;prepare(i,s);});
   const field=document.createElement("label");field.className="field";field.textContent="Fila de encabezados";
   const num=document.createElement("input");num.type="number";num.min=1;num.className="input";num.value=s.header;
   num.onchange=()=>{s.header=Number(num.value);prepare(i,s);};field.append(num);box.append(field);
   status.textContent="Leyendo filas…";
   try{
    const matrix=loaded||await s.book.sheet(s.sheet);
    if(slots[i]!==s||rev!==s.rev)return;
    if(!s.header){s.header=headerInfo(matrix,i).row;num.value=s.header;}
    let base;
    try{base=E.makeBase(matrix,s.file.name,s.header);}
    catch(error){
     if(!error.message.includes("no contiene registros"))throw error;
     base={headers:Array.from(matrix[s.header-1],(v,k)=>v||"Columna "+(k+1)),rows:[]};
    }
    s.base=base;
    const choices=base.headers.map((h,k)=>[k,h]);
    const detected=detect(base.headers,i);
    function update(){
     const missing=Object.entries(schema(i)).filter(([key])=>s[key]<0).map(([,label])=>label);
     status.textContent=(base.rows.length?base.rows.length.toLocaleString("es-CO")+" registros":"Hoja sin registros")+(missing.length?" · Sin detectar: "+missing.join(", "):" · Columnas detectadas");
     if(s.doc<0||i===2&&s.auth<0)box.open=true;
     invalidate();
    }
    for(const [key,label] of Object.entries(schema(i))){
     s[key]=detected[key];
     select(box,label,[[-1,"Sin asignar"],...choices],s[key],k=>{s[key]=k;update();});
    }
    if(i===2){
     s.visit=-1;
     select(box,"ID de cita (opcional)",[[-1,"Contar cada fila"],...choices],-1,k=>{s.visit=k;update();});
    }
    update();
   }catch(e){if(rev===s.rev){s.base=null;box.open=true;status.textContent=e.message;invalidate();}}
  }
  sources.forEach((label,i)=>{
   q("file"+i).onchange=async e=>{
    const file=e.target.files[0],s=slots[i]={file,header:1,rev:0,sheet:0};
    invalidate();q("slot"+i).textContent=file?"Abriendo archivo…":"";
    if(!file)return;
    try{
     s.book=await F.openFile(file);
     if(slots[i]!==s||!e.target.isConnected)return;
     const found=await locate(s.book,i);
     if(slots[i]!==s||!e.target.isConnected)return;
     s.sheet=found.sheet;s.header=found.row;await prepare(i,s,found.matrix);
    }catch(err){if(slots[i]===s&&e.target.isConnected)q("slot"+i).textContent=err.message;}
   };
  });
  q("run").onclick=async e=>{
   const rev=++revision,button=e.currentTarget;
   q("result").replaceChildren();button.disabled=true;
   q("msg").textContent="Cruzando registros…";
   try{
    if(!await Portal.authorize("cruce")||rev!==revision||!button.isConnected)return;
    if(slots.some(s=>s.base&&!s.base.rows.length)&&!confirm("Hay hojas sin registros. ¿Deseas continuar con las bases vacías seleccionadas?"))return;
    const data=combine(slots,q("expand").checked);
    Workspace.record("Cruce",data.total);
    const {rows,counts,invalid,missing,extra,repeated}=data;
    q("msg").textContent=[...slots.slice(0,2).map((s,i)=>s.risk<0?"Falta seleccionar la columna de riesgo en "+sources[i]+".":""),data.unmarked&&data.unmarked+" pacientes sin clasificación de riesgo.",data.conflicts&&data.conflicts+" pacientes con varias clasificaciones de riesgo. Se muestran separadas por /.",data.typeDifferences&&data.typeDifferences+" documentos con tipos distintos. Se cruzaron por número. Se indican en la vista previa.",missing&&missing+" filas sin número de documento excluidas.",extra&&extra+" filas de Atenciones sin paciente en las dos bases de origen.",invalid&&invalid+" citas sin fecha válida. Se reconoce la asistencia, pero se excluyen del conteo anual.",data.noService&&data.noService+" pacientes sin prestación en la atención más reciente. Revisa Prestación DESC y la fecha.",repeated&&repeated+" filas agrupadas por ID de cita."].filter(Boolean).join(" ");
    q("result").innerHTML='<div class="att-stats">'+[["Pacientes",data.total],["Solo hipertensión",counts[1]],["Solo diabetes",counts[2]],["Ambas",counts[3]],["Diabetes en Atenciones",data.diabetesAttended],["Hipertensión en Atenciones",data.hypertensionAttended],["Citas 2026",data.yearTotal]].map(([k,v])=>'<div>'+k+'<strong>'+v.toLocaleString("es-CO")+'</strong></div>').join("")+'</div><p class="body-copy">Los conteos por diagnóstico incluyen a quienes tienen ambas marcas. Cada documento cuenta una sola vez por diagnóstico, aunque tenga varias citas.</p><div class="actions">'+titles.map((t,i)=>'<button class="btn" id="att-tab'+i+'">'+t+' ('+(rows[i].length-1)+')</button>').join("")+(Portal.canExport?'<button class="btn primary" id="att-save">Descargar Excel</button>':'')+'</div><div id="att-table"></div><div class="actions"><button class="btn" id="att-prev">Anterior</button><span id="att-page"></span><button class="btn" id="att-next">Siguiente</button></div>';
    let tab=rows[0].length>1?0:1,page=0;
    function draw(){
     const list=rows[tab],pages=Math.max(1,Math.ceil((list.length-1)/25));
     titles.forEach((_,i)=>q("tab"+i).setAttribute("aria-pressed",String(i===tab)));
     const row=(r,tag)=>'<tr>'+r.slice(0,30).map((c,i)=>'<'+tag+'>'+esc(c)+(i===0&&tag==="td"&&data.review.has(r[1])?' <mark>Tipo distinto</mark>':'')+'</'+tag+'>').join("")+'</tr>';
     q("table").innerHTML=list.length===1?'<p class="note">No hay pacientes en este grupo.</p>':(list[0].length>30?'<p>Vista previa de las primeras 30 columnas.</p>':'')+'<div class="tbl-wrap"><table class="tbl"><thead>'+row(list[0],"th")+'</thead><tbody>'+list.slice(1+page*25,26+page*25).map(r=>row(r,"td")).join("")+'</tbody></table></div>';
     q("prev").disabled=!page;q("next").disabled=page>=pages-1;q("page").textContent=(page+1)+" de "+pages;
    }
    titles.forEach((_,i)=>q("tab"+i).onclick=()=>{tab=i;page=0;draw();});
    q("prev").onclick=()=>{page--;draw();};q("next").onclick=()=>{page++;draw();};
    draw();
    if(q("save"))q("save").onclick=async()=>{
     if(!await Portal.authorize("exportacion")||rev!==revision||!button.isConnected)return;
     try{download(titles.map((title,i)=>[title,rows[i]]),"Asistencia-hipertension-diabetes");Workspace.record("Exportación",data.total);}
     catch(err){q("msg").textContent=err.message;}
    };
   }catch(err){if(rev===revision)q("msg").textContent=err.message;}
   finally{if(rev===revision){button.disabled=false;if(q("msg").textContent==="Cruzando registros…")q("msg").textContent="";}}
  };
 }
 return {render,combine,dateKey,matchColumn,detect,locate,schema};
})();
if(typeof module!=="undefined")module.exports=Asistencia;
