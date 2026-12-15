"use strict";
const Asistencia=(()=>{
 const sources=["Hipertensión","Diabetes","Atenciones"];
 const titles=["Asistieron a cita","No asistieron a cita"];
 const months="Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre".split(" ");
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
 function combine(slots){
  const people=new Map(),typed=slots.some(s=>s.type>=0);
  if(typed&&!slots.every(s=>s.type>=0))throw Error("Selecciona el tipo de documento en las tres bases o déjalo vacío en todas.");
  let missing=0,extra=0,repeated=0,invalid=0,visits=0,max=1;
  slots.forEach((s,i)=>{
   const cols=[s.doc,s.type,...(i===2?[s.date,s.visit]:[s.name])].filter(c=>c>=0);
   if(!(s.doc>=0)||i===2&&!(s.date>=0)||new Set(cols).size!==cols.length)throw Error("Revisa las columnas de "+sources[i]+". Elige columnas distintas para cada campo.");
   for(const {v} of s.base.rows){
    const id=norm(v[s.doc]),type=typed?norm(v[s.type]):"";
    if(!id||typed&&!type){missing++;continue;}
    const key=JSON.stringify([type,id]);
    let p=people.get(key);
    if(i<2){
     if(!p){p={type,id,name:"",mask:0,dates:[],ids:new Map()};people.set(key,p);}
     p.mask|=1<<i;
     if(!p.name&&s.name>=0)p.name=String(v[s.name]??"").trim();
     continue;
    }
    if(!p){extra++;continue;}
    const day=dateKey(v[s.date]),ref=s.visit>=0?String(v[s.visit]??"").trim():"";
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
  if(max>16379)throw Error("Hay más citas por persona de las que admite Excel. Revisa el documento o acota el período.");
  const common=[...(typed?["Tipo de documento"]:[]),"Documento","Paciente","Clasificación","Total de citas"];
  const rows=[[[...common,...Array.from({length:max},(_,i)=>"Mes cita "+(i+1))]],[[...common,"Mes cita 1"]]];
  const counts=[0,0,0,0];
  for(const p of people.values()){
   counts[p.mask]++;
   const dates=p.dates.sort((a,b)=>(a||"~").localeCompare(b||"~")).map(day=>{
    if(!day){invalid++;return "Fecha por revisar";}
    return months[Number(day.slice(5,7))-1]+" "+day.slice(0,4);
   });
   rows[dates.length?0:1].push([...(typed?[p.type]:[]),p.id,p.name,["","HIPERTENSIÓN","DIABETES","HIPERTENSIÓN - DIABETES"][p.mask],dates.length,...dates]);
  }
  return {rows,counts,missing,extra,repeated,invalid,visits,total:people.size};
 }
 function render(root){
  const slots=sources.map(()=>({})),q=id=>root.querySelector("#att-"+id);
  let revision=0;
  root.innerHTML='<section class="section panel form-card att"><div class="section-heading"><h2>Asistencia a citas</h2><div class="actions">'+(Portal.canExport?'<button class="btn" id="att-blank">Descargar plantilla vacía</button>':'')+'<button class="btn" id="att-clear">Limpiar</button></div></div>'+
   '<p class="body-copy">Carga tres archivos o selecciona el mismo libro en cada casilla y elige la hoja correspondiente. Los datos se procesan en este navegador.</p>'+
   '<div class="att-grid">'+sources.map((label,i)=>'<section><h3>'+ (i+1)+' · '+label+'</h3><input type="file" aria-label="Base de '+label+'" id="att-file'+i+'" accept=".xlsx,.csv,.tsv,.txt"><div id="att-slot'+i+'"></div></section>').join("")+'</div>'+
   '<p class="note">Usa el mismo identificador en las tres bases. Cada fila de Atenciones cuenta como una cita, incluso el mismo día. Para agrupar filas de una cita, elige su ID. Las filas sin ID de cita se cuentan por separado.</p>'+
   '<div class="actions"><button class="btn primary" id="att-run" disabled>Cruzar las tres bases</button></div><div id="att-msg" role="status"></div><div id="att-result"></div></section>';
  function invalidate(){
   revision++;q("result").replaceChildren();q("msg").textContent="";
   q("run").disabled=slots.some(s=>!s.base||s.doc<0)||!(slots[2].date>=0);
  }
  q("clear").onclick=()=>render(root);
  function download(tabs,name){
   const a=document.createElement("a");
   a.href=URL.createObjectURL(F.xlsxSheets(tabs));a.download=name+".xlsx";a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  if(q("blank"))q("blank").onclick=async()=>{
   if(await Portal.authorize("exportacion")&&root.isConnected)
    download(sources.map((name,i)=>[name,[i===2?["Documento","Fecha de atención","ID cita"]:["Documento","Paciente"]]]),"Plantilla-hipertension-diabetes");
  };
  function select(box,label,values,selected,change){
   const field=document.createElement("label");field.className="field";field.textContent=label;
   const el=document.createElement("select");el.className="input";el.innerHTML=options(values,selected);
   el.onchange=()=>change(Number(el.value));field.append(el);box.append(field);
  }
  async function prepare(i,s){
   const box=q("slot"+i);box.replaceChildren();s.base=null;invalidate();
   const rev=++s.rev;
   if(s.book.sheets.length)select(box,"Hoja",s.book.sheets.map((h,k)=>[k,h]),s.sheet,k=>{s.sheet=k;s.header=1;prepare(i,s);});
   const field=document.createElement("label");field.className="field";field.textContent="Fila de encabezados";
   const num=document.createElement("input");num.type="number";num.min=1;num.className="input";num.value=s.header;
   num.onchange=()=>{s.header=Number(num.value);prepare(i,s);};field.append(num);box.append(field);
   const status=document.createElement("small");status.textContent="Leyendo filas…";box.append(status);
   try{
    const matrix=await s.book.sheet(s.sheet);
    if(slots[i]!==s||rev!==s.rev)return;
    let base;
    try{base=E.makeBase(matrix,s.file.name,s.header);}
    catch(error){
     if(!error.message.includes("no contiene registros"))throw error;
     base={headers:Array.from(matrix[s.header-1],(v,k)=>v||"Columna "+(k+1)),rows:[]};
    }
    s.base=base;
    status.textContent=base.rows.length?base.rows.length.toLocaleString("es-CO")+" registros":"Hoja sin registros. Verifica que sea la correcta.";
    const choices=base.headers.map((h,k)=>[k,h]);
    function column(key,label,guess,empty="Selecciona una columna"){
     s[key]=guess;
     select(box,label,[[-1,empty],...choices],guess,k=>{s[key]=k;invalidate();});
    }
    const find=(family,re)=>base.headers.findIndex(h=>E.family(h)===family||re.test(E.headerName(h)));
    column("doc","Número de documento",find("#0",/^(numeroidentificacion|numdoc|numid|documentoidentidad|nroidentificacion)$/));
    column("type","Tipo de documento",-1,"Solo número");
    if(i<2)column("name","Nombre del paciente",find("#1",/^(nombres|apellidosynombres)$/),"Sin nombre");
    else{
     column("date","Fecha de atención",find("#5",/^(fechacita|fechadecita|fechaingreso|fechaconsulta|fechaprestacion)$/));
     column("visit","ID de cita (opcional)",-1,"Contar cada fila");
    }
    invalidate();
   }catch(e){if(rev===s.rev){s.base=null;status.textContent=e.message;invalidate();}}
  }
  sources.forEach((label,i)=>{
   q("file"+i).onchange=async e=>{
    const file=e.target.files[0],s=slots[i]={file,header:1,rev:0,sheet:0};
    invalidate();q("slot"+i).textContent=file?"Abriendo archivo…":"";
    if(!file)return;
    try{
     s.book=await F.openFile(file);
     if(slots[i]!==s||!e.target.isConnected)return;
     const match=s.book.sheets.findIndex(h=>E.headerName(h)===E.headerName(label));
     s.sheet=Math.max(0,match);await prepare(i,s);
    }catch(err){if(slots[i]===s&&e.target.isConnected)q("slot"+i).textContent=err.message;}
   };
  });
  q("run").onclick=async e=>{
   const rev=++revision,button=e.currentTarget;
   q("result").replaceChildren();button.disabled=true;
   q("msg").textContent="Cruzando registros…";
   try{
    if(!await Portal.authorize("cruce")||rev!==revision||!button.isConnected)return;
    if(slots.some(s=>!s.base.rows.length)&&!confirm("Hay hojas sin registros. ¿Deseas continuar con las bases vacías seleccionadas?"))return;
    const data=combine(slots);
    Workspace.record("Cruce",data.total);
    const {rows,counts,invalid,missing,extra,repeated}=data;
    q("msg").textContent=[missing&&missing+" filas sin identificación completa excluidas.",extra&&extra+" filas de Atenciones sin paciente en las dos bases de origen.",invalid&&invalid+" citas con fecha por revisar incluidas en el conteo.",repeated&&repeated+" filas agrupadas por ID de cita."].filter(Boolean).join(" ");
    q("result").innerHTML='<div class="att-stats">'+[["Pacientes",data.total],["Solo hipertensión",counts[1]],["Solo diabetes",counts[2]],["Ambas",counts[3]],["Citas",data.visits]].map(([k,v])=>'<div>'+k+'<strong>'+v.toLocaleString("es-CO")+'</strong></div>').join("")+'</div><div class="actions">'+titles.map((t,i)=>'<button class="btn" id="att-tab'+i+'">'+t+' ('+(rows[i].length-1)+')</button>').join("")+(Portal.canExport?'<button class="btn primary" id="att-save">Descargar Excel · 2 hojas</button>':'')+'</div><div id="att-table"></div><div class="actions"><button class="btn" id="att-prev">Anterior</button><span id="att-page"></span><button class="btn" id="att-next">Siguiente</button></div>';
    let tab=rows[0].length>1?0:1,page=0;
    function draw(){
     const list=rows[tab],pages=Math.max(1,Math.ceil((list.length-1)/25));
     titles.forEach((_,i)=>q("tab"+i).setAttribute("aria-pressed",String(i===tab)));
     const row=(r,tag)=>'<tr>'+r.slice(0,30).map(c=>'<'+tag+'>'+esc(c)+'</'+tag+'>').join("")+'</tr>';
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
 return {render,combine,dateKey};
})();
if(typeof module!=="undefined")module.exports=Asistencia;
