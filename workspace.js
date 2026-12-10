"use strict";
const Workspace=(()=>{
 const sections={inicio:"Inicio",fevrips:"RIPS y SISPRO",excel:"Herramientas de Excel",validacion:"Validación de bases",facturacion:"Facturación",radicacion:"Radicación",glosas:"Glosas",devoluciones:"Devoluciones",pagos:"Conciliación de pagos",autorizaciones:"Autorizaciones",indicadores:"Indicadores",historial:"Historial de actividades",configuracion:"Plantillas",auditoria:"Auditoría de bases",automatizaciones:"Automatizaciones",pendientes:"Mis pendientes",notificaciones:"Notificaciones"};
 const schemas={
 facturacion:{fields:["Factura","Fecha","Valor","Estado","Observación"],states:["Pendiente","Facturada","Anulada"],money:2},
 radicacion:{fields:["Factura","Fecha","Número de radicado","Estado","Observación"],states:["Pendiente","Radicada","Devuelta"]},
 glosas:{fields:["Factura","Fecha","Valor glosado","Estado","Motivo"],states:["Recibida","En revisión","Respondida","Aceptada","Levantada"],money:2},
 devoluciones:{fields:["Factura","Fecha","Motivo","Estado","Observación"],states:["Recibida","En corrección","Reenviada","Resuelta"]},
 pagos:{fields:["Factura","Fecha","Valor facturado","Valor pagado","Estado","Observación"],states:["Pendiente","Parcial","Conciliado"],money:2},
 autorizaciones:{fields:["Autorización","Fecha","Factura","Estado","Observación"],states:["Pendiente","Válida","Inconsistente","Vencida"]}
 };
 const ledger=Object.fromEntries(Object.keys(schemas).map(k=>[k,[]]));
 const log=[],books=[];let output=null,template=null,excelMode="trim",activeRoot=null;
 const record=(action,count=0)=>{log.unshift([new Date().toLocaleString("es-CO",{timeZone:"America/Bogota"}),action,String(count)]);if(log.length>1000)log.pop();Productivity.record(action,count);};
 // Módulos en pausa: conservar su implementación sin habilitar sus rutas.
 const paused=new Set(["fevrips","glosas","devoluciones","pagos","indicadores","facturacion","radicacion","autorizaciones"]);
 const allowed=k=>k==="inicio"||(!paused.has(k)&&(["excel","validacion","historial","configuracion","auditoria","automatizaciones","pendientes","notificaciones"].includes(k)||Object.hasOwn(schemas,k))&&Portal.canCross);
 const q=(root,id)=>root.querySelector("#"+id);
 const panel=(title,body)=>'<section class="section panel form-card"><h2>'+esc(title)+'</h2>'+body+'</section>';
 const action=(id,label,primary=false)=>'<button type="button" class="btn '+(primary?"primary":"")+'" id="'+id+'">'+esc(label)+'</button>';
 const field=(name,content)=>'<label class="field">'+esc(name)+content+'</label>';
 const select=(id,opts,val)=>'<select class="input" id="'+id+'">'+options(opts,val)+'</select>';
 const input=(id,type="text",attrs="")=>'<input class="input" id="'+id+'" type="'+type+'" '+attrs+'>';
 const info=s=>'<p class="note">'+esc(s)+'</p>';
 const localNote="Información temporal de esta pestaña. No se envía a EPS SURA ni se guarda en el servidor. Exporta el resultado antes de cerrar o recargar.";
 const money=v=>{const s=String(v??"").trim();if(!s)return NaN;const n=E.numeric(s,"cop");return n===null?NaN:Number(n);};
 const format=n=>new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:2}).format(n);
 function date(v){const s=String(v??"").trim();let m=s.match(/^(\d{4})[-/]?(\d{2})[-/]?(\d{2})$/),y,mo,d;if(m){[,y,mo,d]=m;}else{m=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);if(!m)return null;[,d,mo,y]=m;}const dt=new Date(Date.UTC(+y,+mo-1,+d));return dt.getUTCFullYear()===+y&&dt.getUTCMonth()===+mo-1&&dt.getUTCDate()===+d?dt:null;}
 function age(a,b){const x=date(a),y=date(b);if(!x||!y||y<x)return "";let n=y.getUTCFullYear()-x.getUTCFullYear();if(y.getUTCMonth()<x.getUTCMonth()||y.getUTCMonth()===x.getUTCMonth()&&y.getUTCDate()<x.getUTCDate())n--;return String(n);}
 function iso(v){const d=date(v);return d?d.toISOString().slice(0,10):String(v??"");}
 async function permitted(root,task="cruce"){return root.isConnected&&await Portal.authorize(task)&&root.isConnected;}
 async function download(root,rows,name,ext){if(!Portal.canExport||!await permitted(root,"exportacion"))return;try{const blob=ext==="csv"?F.csvReport(rows):F.xlsxReport(rows),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name+"."+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);record("Exportación "+name,Math.max(0,rows.length-1));}catch(e){notify(e.message);}}
 function exports(root,rows,name){for(const ext of ["csv","xlsx"]){const b=q(root,"ws-"+ext);if(b)b.onclick=()=>download(root,rows(),name,ext);}}
 const exportButtons=()=>Portal.canExport?'<div class="actions">'+action("ws-xlsx","Exportar Excel",true)+action("ws-csv","Exportar CSV")+'</div>':"";
 function result(root,headers,rows,name){const out=q(root,"ws-result");out.innerHTML=panel(rows.length.toLocaleString("es-CO")+" registros",exportButtons()+table(headers,rows.slice(0,50))+(rows.length>50?info("Vista previa de 50 registros. La exportación incluye todos."):""));exports(out,()=>[headers,...rows],name);}
 async function importFiles(files,root,target){if(!await permitted(root))return;const loaded=[];for(const file of files){const book=await F.openFile(file);if(!root.isConnected)return;loaded.push({name:file.name,book,sheet:0,header:1,loadedAt:Date.now()});}target.push(...loaded);record("Carga de archivos",loaded.length);}
 async function read(b){return E.makeBase(await b.book.sheet(b.sheet),b.name,b.header,b.book.sheets[b.sheet]||"");}
 const choices=(b,first="")=>[[first,"Seleccionar columna"],...b.headers.map((h,i)=>[String(i),h])];
 function renderExcel(root,validation=false){
  activeRoot=root;root.innerHTML=panel(validation?"Archivos para validar":"Archivos de trabajo",info(localNote)+uploadZone("ws-files","Seleccionar archivos",true)+'<div id="ws-books"></div>'+action("ws-clear","Vaciar archivos"))+'<div id="ws-settings"></div><div id="ws-result"></div>';
  const redraw=()=>renderExcel(root,validation);
  const receive=async files=>{try{await importFiles(files,root,books);if(root.isConnected){output=null;redraw();}}catch(err){notify(err.message);}};
  q(root,"ws-files").onchange=e=>receive([...e.target.files]);Archive.mount(root,file=>receive([file]));
  q(root,"ws-clear").onclick=()=>{books.length=0;output=null;redraw();};
  const list=q(root,"ws-books");list.innerHTML='<div class="upload-panel panel"><div class="section-heading"><h2>Archivos cargados</h2><small>'+books.length+' archivos</small></div><div class="tbl-wrap upload-table"><table class="tbl"><thead><tr><th>Archivo</th><th>Fecha de carga</th><th>Configuración</th><th>Registros</th><th>Estado</th><th>Acciones</th></tr></thead><tbody></tbody></table></div>'+(!books.length?'<p class="empty">No hay archivos cargados.</p>':"")+'</div>';const body=list.querySelector("tbody");
  books.forEach((b,i)=>{const el=document.createElement("tr");el.innerHTML='<td class="file-name-cell"><strong>'+esc(b.name)+'</strong></td><td>'+fileDate(b.loadedAt)+'</td><td><div class="upload-settings">'+(b.book.type==="xlsx"?field("Hoja",select("ws-sheet-"+i,b.book.sheets.map((s,n)=>[n,s]),b.sheet)):"")+field("Fila de encabezados",input("ws-header-"+i,"number",'min="1" value="'+b.header+'"'))+'</div></td><td>'+(b.base?b.base.rows.length.toLocaleString("es-CO"):"—")+'</td><td>'+fileBadge(b.base?"Preparado":"Pendiente",!!b.base)+'</td><td><div class="file-actions"><button type="button" class="icon-btn" id="ws-use-'+i+'" title="Preparar archivo" aria-label="Preparar archivo">'+ic("check")+'</button><button type="button" class="icon-btn" id="ws-remove-'+i+'" title="Retirar archivo" aria-label="Retirar archivo">'+ic("trash")+'</button></div></td>';body.append(el);
   const sh=q(el,"ws-sheet-"+i),hr=q(el,"ws-header-"+i);const change=()=>{b.sheet=Number(sh?.value||0);b.header=Number(hr.value);b.base=null;output=null;redraw();};if(sh)sh.onchange=change;hr.onchange=change;
   q(el,"ws-use-"+i).onclick=async()=>{try{if(!await permitted(root))return;const base=await read(b);if(!root.isConnected||!books.includes(b))return;b.base=base;output=null;redraw();}catch(e){notify(e.message);}};
   q(el,"ws-remove-"+i).onclick=()=>{books.splice(i,1);output=null;redraw();};
  });
  const ready=books.filter(b=>b.base);if(!ready.length)return;
  const settings=q(root,"ws-settings");const modes=validation?[["validate","Validar campos obligatorios, claves repetidas y fechas"]]:[["trim","Limpiar espacios y filas vacías"],["special","Quitar caracteres especiales (columna seleccionada)"],["upper","Convertir texto a mayúsculas"],["lower","Convertir texto a minúsculas"],["replace","Buscar y reemplazar texto literal"],["concat","Unir dos columnas"],["date","Convertir fechas a AAAA-MM-DD"],["document","Normalizar documento (conservar ceros)"],["age","Calcular edad a la fecha de atención"],["combine","Combinar bases por encabezado"],["split","Filtrar / dividir base por valor"],["money","Normalizar valores colombianos"],["reconcile","Conciliar facturación y pagos por factura"]];
  if(!modes.some(x=>x[0]===excelMode))excelMode=modes[0][0];
  settings.innerHTML=panel("Configurar operación",field("Operación",select("ws-mode",modes,excelMode))+field("Archivo principal",select("ws-base",ready.map((b,i)=>[i,b.name]),0))+'<div id="ws-cols"></div>'+action("ws-run","Ejecutar",true));
  const drawCols=()=>{const b=ready[Number(q(settings,"ws-base").value)].base;const m=q(settings,"ws-mode").value;const el=q(settings,"ws-cols");if(m==="reconcile"){const first=Number(q(settings,"ws-base").value);el.innerHTML=field("Factura en archivo facturado",select("ws-col",choices(b),""))+field("Valor facturado",select("ws-col2",choices(b),""))+field("Archivo de pagos",select("ws-pay-base",[["","Seleccionar segundo archivo"],...ready.map((x,i)=>[i,x.name]).filter(x=>x[0]!==first)],""))+'<div id="ws-pay-cols"></div>';q(el,"ws-pay-base").onchange=e=>{const x=ready[Number(e.target.value)]?.base;q(el,"ws-pay-cols").innerHTML=e.target.value===""||!x?"":field("Factura en pagos",select("ws-pay-key",choices(x),""))+field("Valor pagado",select("ws-pay-value",choices(x),""));};return;}el.innerHTML=m==="combine"||m==="trim"?"":field(m==="age"?"Fecha de nacimiento":m==="validate"?"Columna obligatoria / clave":"Columna",select("ws-col",choices(b),""))+(m==="age"?field("Fecha de atención",select("ws-col2",choices(b),"")):m==="validate"?field("Fecha a validar (opcional)",select("ws-col2",[["","No validar fecha"],...b.headers.map((h,i)=>[i,h])],"")):m==="split"?field("Valor exacto",input("ws-value")):m==="replace"?field("Buscar texto",input("ws-find"))+field("Reemplazar por",input("ws-replace")):m==="concat"?field("Segunda columna",select("ws-col2",choices(b),"")):"");};
  q(settings,"ws-mode").onchange=e=>{excelMode=e.target.value;drawCols();};q(settings,"ws-base").onchange=drawCols;drawCols();
  q(settings,"ws-run").onclick=async()=>{if(!await permitted(root))return;try{const m=q(settings,"ws-mode").value,b=ready[Number(q(settings,"ws-base").value)].base,c=q(settings,"ws-col")?.value,d=q(settings,"ws-col2")?.value;let h=[...b.headers],r=b.rows.map(x=>h.map((_,i)=>String(x.v[i]??"")));
   if(!["trim","combine"].includes(m)&&(!c&&c!=="0"))throw Error("Selecciona una columna.");
   const col=Number(c);
   if(m==="reconcile"){const pay=q(settings,"ws-pay-base").value,pk=q(settings,"ws-pay-key")?.value,pv=q(settings,"ws-pay-value")?.value;if(d===""||pay===""||pk===undefined||pk===""||pv===undefined||pv===""||c===d||pk===pv)throw Error("Selecciona los dos archivos y sus columnas de factura y valor.");const payment=ready[Number(pay)].base;const out=reconcilePayments(b,payment,col,Number(d),Number(pk),Number(pv));h=out.h;r=out.r;}
   else if(m==="combine"){h=[...new Set(ready.flatMap(x=>x.base.headers))];r=ready.flatMap(x=>x.base.rows.map(row=>h.map(k=>String(row.v[x.base.headers.indexOf(k)]??""))));}
   else if(m==="trim")r=r.map(row=>row.map(v=>v.trim().replace(/\s+/g," "))).filter(row=>row.some(Boolean));
   else if(m==="split"){const v=q(settings,"ws-value").value.trim();r=r.filter(row=>row[col].trim()===v);}
   else if(m==="replace"){const a=q(settings,"ws-find").value,v=q(settings,"ws-replace").value;if(!a)throw Error("Escribe el texto que buscas.");r=r.map(row=>{row[col]=row[col].split(a).join(v);return row;});}
   else if(m==="concat"){if(d===""||d===c)throw Error("Selecciona dos columnas distintas.");h.push("Columnas unidas");r=r.map(row=>[...row,[row[col],row[Number(d)]].filter(Boolean).join(" ")]);}
   else if(m==="age"){if(d==="")throw Error("Selecciona la fecha de atención.");h.push("Edad");r=r.map(row=>[...row,age(row[col],row[Number(d)])]);}
   else if(m==="validate"){const counts=new Map();for(const row of r){const k=row[col].trim();if(k)counts.set(k,(counts.get(k)||0)+1);}h.push("Validación");r=r.map(row=>{const k=row[col].trim(),errors=[];if(!k)errors.push("Campo vacío");if(k&&counts.get(k)>1)errors.push("Clave repetida");if(d!==""&&!date(row[Number(d)]))errors.push("Fecha inválida");return [...row,errors.join("; ")||"Correcto"];});}
   else r=r.map(row=>{const v=row[col];row[col]=m==="special"?v.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}\s]/gu,""):m==="upper"?v.toLocaleUpperCase("es-CO"):m==="lower"?v.toLocaleLowerCase("es-CO"):m==="date"?iso(v):m==="document"?v.trim().replace(/[\s.-]/g,""):m==="money"?(Number.isFinite(money(v))?String(money(v)).replace(".",","):v):v;return row;});
   if(h.length>512||r.length>100000||h.length*r.length>4000000)throw Error("Resultado supera los límites de exportación; divide los archivos.");output={h,r,name:m,validation};record("Herramienta: "+m,r.length);result(root,h,r,m);
  }catch(e){notify(e.message);}};
  if(output&&output.validation===validation)result(root,output.h,output.r,output.name);
 }
 function reconcilePayments(b,p,key,value,pkey,pvalue){const map=new Map(),issues=[];function collect(base,k,v,side){for(const row of base.rows){const id=String(row.v[k]??"").trim(),amount=row.numeric?.[v]!==undefined?Number(row.numeric[v]):money(row.v[v]),cents=Math.round(amount*100);if(!id||!Number.isSafeInteger(cents)||amount<0){issues.push([id,side===0?String(row.v[v]??""):"",side===1?String(row.v[v]??""):"","","Por revisar: clave o valor inválido en "+(side===0?"facturación":"pagos")+" · fila "+row.n]);if(id){const existing=map.get(id)||{totals:[0,0],counts:[0,0],invalid:false};existing.invalid=true;map.set(id,existing);}continue;}const g=map.get(id)||{totals:[0,0],counts:[0,0],invalid:false};g.totals[side]+=cents;g.counts[side]++;if(!Number.isSafeInteger(g.totals[side]))g.invalid=true;map.set(id,g);}}collect(b,key,value,0);collect(p,pkey,pvalue,1);const fmt=n=>String(n/100).replace(".",",");return {h:["Factura","Valor facturado","Valor pagado","Saldo","Estado"],r:[...Array.from(map,([id,g])=>[id,g.invalid?"":fmt(g.totals[0]),g.invalid?"":fmt(g.totals[1]),g.invalid?"":fmt(g.totals[0]-g.totals[1]),g.invalid?"Por revisar":!g.counts[0]?"Sin factura":!g.counts[1]?"Sin pago":g.totals[0]===g.totals[1]?"Conciliado":g.totals[0]>g.totals[1]?"Saldo pendiente":"Pago superior"]),...issues]};}
 function renderLedger(root,k){const s=schemas[k],data=ledger[k],writable=Portal.canExport;let edit=-1;root.innerHTML=panel(sections[k],info(localNote)+(k==="pagos"?action("ws-reconcile","Conciliar dos reportes automáticamente",true):"")+(writable?'<details class="work-fold" id="ws-entry-fold"><summary>Agregar o editar registro</summary><form id="ws-entry"><div class="form-grid">'+s.fields.map((f,i)=>field(f,f==="Estado"?select("ws-f"+i,s.states.map(v=>[v,v]),s.states[0]):input("ws-f"+i,f==="Fecha"?"date":"text",i===0?'required maxlength="100"':'maxlength="250"'))).join("")+'</div><div class="actions"><button class="btn primary" type="submit">Guardar registro</button>'+action("ws-cancel","Cancelar edición")+'</div></form></details>':info("Nivel de consulta: no permite editar ni exportar."))+(writable?'<details class="work-fold"><summary>Importar o exportar archivos</summary>'+uploadZone("ws-import","Importar archivo con los encabezados de esta sección")+exportButtons()+'</details>':"")+'<div id="ws-rows"></div>');
  if(k==="pagos")q(root,"ws-reconcile").onclick=()=>{excelMode="reconcile";location.hash="#excel";};
  const stateCol=s.fields.indexOf("Estado");const head=[...s.fields,...(k==="pagos"?["Saldo"]:[])];const rowOut=r=>[...r,...(k==="pagos"?[Number.isFinite(money(r[2]))&&Number.isFinite(money(r[3]))?String(Math.round((money(r[2])-money(r[3]))*100)/100).replace(".",","):"Por revisar"]:[])];
  const valid=r=>{if(!String(r[0]??"").trim())throw Error("Identificador obligatorio.");if(!s.states.includes(r[stateCol]))throw Error("Estado no válido: "+r[stateCol]);if(r[1]&&!date(r[1]))throw Error("Fecha inválida.");for(const c of k==="pagos"?[2,3]:s.money!==undefined?[s.money]:[]){if(r[c]!==""&&(!Number.isFinite(money(r[c]))||money(r[c])<0))throw Error("Valor monetario inválido.");}return r;};
  const draw=()=>{const out=q(root,"ws-rows");out.innerHTML='<div class="section-heading"><h3>'+data.length+' registros</h3></div>'+table([...head,...(writable?["Acción"]:[])],data.slice(0,100).map((r,i)=>[...rowOut(r),...(writable?["Registro "+(i+1)]:[])]))+(writable?field("Número de registro para editar o eliminar (1 en adelante)",input("ws-editno","number",'min="1" max="'+data.length+'"'))+'<div class="actions">'+action("ws-edit","Editar")+action("ws-delete","Eliminar")+'</div>':"")+(data.length>100?info("Vista previa de los primeros 100. Exporta para revisar el listado completo."):"");if(writable){const index=()=>Number(q(out,"ws-editno").value)-1;q(out,"ws-edit").onclick=()=>{const i=index();if(!data[i])return;edit=i;q(root,"ws-entry-fold").open=true;s.fields.forEach((_,j)=>q(root,"ws-f"+j).value=data[i][j]);q(root,"ws-f0").focus();};q(out,"ws-delete").onclick=async()=>{const i=index(),r=data[i];if(!r||!confirm("¿Eliminar este registro?")||!await permitted(root,"exportacion")||data[i]!==r)return;data.splice(i,1);edit=-1;q(root,"ws-entry").reset();record("Eliminar registro en "+sections[k],1);draw();};}};
  if(writable){const form=q(root,"ws-entry");form.onsubmit=async e=>{e.preventDefault();if(!await permitted(root,"exportacion"))return;try{const r=valid(s.fields.map((_,i)=>q(root,"ws-f"+i).value.trim()));if(edit<0){if(data.length>=100000)throw Error("Límite de 100.000 registros.");data.push(r);}else data[edit]=r;record("Guardar registro en "+sections[k],1);edit=-1;form.reset();q(root,"ws-entry-fold").open=false;draw();}catch(e){notify(e.message);}};q(root,"ws-cancel").onclick=()=>{edit=-1;form.reset();q(root,"ws-entry-fold").open=false;};
   q(root,"ws-import").onchange=async e=>{const file=e.target.files[0];if(!file||!await permitted(root,"exportacion"))return;try{const book=await F.openFile(file),b=E.makeBase(await book.sheet(0),file.name);if(!root.isConnected)return;const idx=s.fields.map(f=>b.headers.findIndex(h=>E.fold(h)===E.fold(f)));if(idx.some(i=>i<0))throw Error("Encabezados requeridos: "+s.fields.join(", "));const imported=b.rows.map(r=>valid(idx.map((i,j)=>j===1?iso(r.v[i]):String(r.v[i]??"").trim())));if(data.length+imported.length>100000)throw Error("Límite de 100.000 registros.");for(const row of imported)data.push(row);record("Importar "+sections[k],imported.length);draw();}catch(e){notify(e.message);}};
   exports(root,()=>[head,...data.map(rowOut)],k);}
  draw();
 }
 function dashboard(root,k){if(k==="inicio"){const links=Portal.canCross?[["cruce","Cruzar bases","merge"],["consulta","Consultar pacientes","person"],["excel","Herramientas de Excel","sheet"]]:[["consulta","Consultar pacientes","person"]];root.innerHTML=panel("Accesos rápidos",'<div class="home-shortcuts">'+links.map(([id,label,icon])=>'<a href="#'+id+'">'+ic(icon)+esc(label)+'</a>').join("")+'</div>'+info(localNote));return;}const cards=Object.entries(schemas).filter(([id])=>!paused.has(id)).map(([id,s])=>{const data=ledger[id],amount=s.money!==undefined?data.reduce((n,r)=>n+(Number.isFinite(money(r[s.money]))?money(r[s.money]):0),0):null;return '<a class="metric blue" href="#'+id+'"><strong class="metric-value">'+data.length+'</strong><span class="metric-name">'+esc(sections[id])+'</span>'+(amount!==null?'<small>'+esc(format(amount))+'</small>':"")+'</a>';});root.innerHTML=panel(k==="inicio"?"Bienvenido":"Indicadores de la sesión",info(localNote)+(Portal.canCross?'<div class="summary">'+cards.join("")+'</div>':'<a class="btn primary" href="#consulta">Consultar pacientes</a>')+(Portal.canCross?'<div class="actions"><a class="btn primary" href="#cruce">Cruce de bases</a><a class="btn" href="#excel">Herramientas de Excel</a></div>':""));}
 function settings(root){root.innerHTML=panel("Plantillas de cruce",info("Guarda únicamente la configuración de columnas de las dos bases actuales. Puedes descargar la plantilla y reutilizarla después. No contiene filas de pacientes.")+action("ws-save","Guardar configuración")+action("ws-restore","Aplicar configuración")+action("ws-forget","Eliminar plantilla")+action("ws-template-export","Descargar plantilla")+field("Importar plantilla JSON",input("ws-template-import","file",'accept=".json,application/json"'))+info("Las nuevas versiones se detectan sin recargar automáticamente, para proteger tu trabajo."));q(root,"ws-save").onclick=async()=>{if(!await permitted(root))return;try{if(!bases.every(Boolean))throw Error("Carga las dos bases.");E.checkConfig(bases,cfg);template={headers:bases.map(b=>[...b.headers]),cfg:structuredClone(cfg)};record("Guardar plantilla");notify("Plantilla guardada durante esta sesión.");}catch(e){notify(e.message);}};q(root,"ws-restore").onclick=async()=>{if(!await permitted(root))return;if(!template||!bases.every(Boolean)||JSON.stringify(template.headers)!==JSON.stringify(bases.map(b=>b.headers)))return notify("Carga bases con los mismos encabezados de la plantilla.");cfg=structuredClone(template.cfg);groups=null;visible=[];location.hash="#cruce";};q(root,"ws-forget").onclick=()=>{template=null;notify("Plantilla retirada.");};q(root,"ws-template-export").onclick=async()=>{if(!await permitted(root,"exportacion")||!Portal.canExport)return;if(!template)return notify("Guarda primero una configuración.");const blob=new Blob([JSON.stringify({version:1,...template},null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="plantilla_cruce.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};q(root,"ws-template-export").hidden=!Portal.canExport;q(root,"ws-template-import").onchange=async e=>{const f=e.target.files[0];if(!f||!await permitted(root))return;try{if(f.size>250000)throw Error("Plantilla demasiado grande.");const x=JSON.parse(await f.text());if(!root.isConnected)return;if(x.version!==1||!Array.isArray(x.headers)||x.headers.length!==2||x.headers.some(h=>!Array.isArray(h)||h.length>512||h.some(v=>typeof v!=="string"))||!Array.isArray(x.cfg?.keys)||!Array.isArray(x.cfg?.fields))throw Error("Formato de plantilla inválido.");E.checkConfig(x.headers.map(headers=>({headers})),x.cfg);template={headers:x.headers,cfg:{keys:x.cfg.keys.map(p=>({a:p.a,b:p.b})),fields:x.cfg.fields.map(p=>({a:p.a,b:p.b,mode:p.mode}))}};notify("Plantilla importada. Carga las bases correspondientes y aplícala.");}catch(e){notify(e.message);}};}
 function render(root,k){if(!allowed(k))return;if(k==="auditoria"||k==="automatizaciones")return Productivity.workflow(root,k==="auditoria");if(k==="pendientes"||k==="notificaciones")return Productivity.tasks(root,k==="notificaciones");if(k==="fevrips")return FevRips.render(root);if(k==="inicio"||k==="indicadores")return dashboard(root,k);if(k==="excel"||k==="validacion")return renderExcel(root,k==="validacion");if(Object.hasOwn(schemas,k))return renderLedger(root,k);if(k==="historial"){root.innerHTML=panel("Actividades de esta sesión",info("Historial temporal de esta pestaña, no es un registro de auditoría central.")+exportButtons()+table(["Fecha y hora","Operación","Cantidad"],log));exports(root,()=>[["Fecha y hora","Operación","Cantidad"],...log],"historial");const central=document.createElement("div");root.prepend(central);Productivity.history(central);return;}if(k==="configuracion"){settings(root);const saved=document.createElement("div");root.prepend(saved);Productivity.templates(saved);}}
 function startUpdates(version){let shown=false;const check=async()=>{if(shown||document.hidden)return;try{const r=await fetch(new URL("index.html?check="+Date.now(),location.href),{cache:"no-store"});if(!r.ok)return;const doc=new DOMParser().parseFromString(await r.text(),"text/html"),next=doc.querySelector('meta[name="portal-version"]')?.content;if(!next||next===version)return;shown=true;const b=document.createElement("button");b.type="button";b.className="btn";b.textContent="Nueva versión disponible";b.onclick=()=>{if(confirm("Exporta primero tus archivos. ¿Actualizar y perder los datos temporales de esta pestaña?"))location.reload();};document.querySelector(".topbar").append(b);}catch{}};setInterval(check,60000);window.addEventListener("focus",check);}
 return {sections,allowed,render,record,startUpdates};
})();

/* Prevalidación local de la matriz publicada por SISPRO, consultada 06-12-2026.
   No sustituye el MUV, no transmite archivos ni genera códigos CUV. */
const FevRips=(()=>{
 const source="https://www.sispro.gov.co/central-financiamiento/Pages/facturacion-electronica.aspx";
 const matrix={
  1:[[1,2,3,4],[1,2,3,4],[1,2,4,5]],
  2:[[4],[1,2,3,4],[1,2,5]],
  3:[[],[],[]],
  4:[[1,4],[9],[5]],
  5:[[1,2,3,4],[8],[4,5]],
  6:[[1,4],[1,2,3,4,5,6,7,8,9,10,11,12,13,14],[1,5]],
  7:[[1,3,4],[1,2,3,4,5,6,7,8,9,10,11,12,13,14],[1,5]],
  8:[[4],[5],[5]],
  9:[[4],[7],[5]],
  10:[[1,2,3,4],[10],[3,4,5]],
  11:[[1,2,3,4],[11],[3,4,5]],
  12:[[1,4],[12],[3,4,5]],
  13:[[1,2,3,4],[4,5,10,12,14],[2,3,4,5]],
  14:[[1,2,3,4],[6],[4,5]],
  15:[[1,4],[10],[4,5]],
  16:[[1,2,3,4],[1,2,3],[1,2,4,5]],
  17:[[1,2,3,4],[3],[1,2,4,5]]
 };
 const code=(x,max)=>/^\d{1,2}$/.test(String(x??"").trim())&&Number(x)>=1&&Number(x)<=max?Number(x):null;
 const two=x=>String(x).padStart(2,"0");
 const opts=n=>'<option value="">Seleccionar</option>'+Array.from({length:n},(_,i)=>'<option value="'+(i+1)+'">'+two(i+1)+(n===17&&i===0?' · sujeto a deshabilitación':'')+'</option>').join("");
 const field=(id,title,n)=>'<label class="field">'+title+'<select class="input" id="'+id+'">'+opts(n)+'</select></label>';
 const note=s=>'<p class="note">'+esc(s)+'</p>';
 const card=(title,body)=>'<section class="section panel form-card"><h2>'+esc(title)+'</h2>'+body+'</section>';
 function check(c,p,u,r,doc,cups){
  const results=[];
  const add=(status,msg)=>results.push({status,msg});
  c=code(c,17);p=code(p,4);u=code(u,14);r=code(r,5);
  if(!c){add("Revisar","Cobertura ausente o no asignada.");return results;}
  const row=matrix[c];
  for(const [value,list,name] of [[p,row[0],"Modalidad de pago"],[u,row[1],"Tipo de usuario"],[r,row[2],"Concepto de recaudo"]]){
   if(value===null)add("Revisar",name+": falta código válido.");
   else if(!list.includes(value))add("Rechazo previsto",name+" "+two(value)+" no permitido para cobertura "+two(c)+".");
  }
  if(c===1)add("Revisar","Cobertura 01: SISPRO anunció su próxima deshabilitación; revisar 16 o 17 según corresponda.");
  if(r===4&&doc==="JSON")add("Rechazo previsto","Concepto 04 exclusivo del XML, no del RIPS JSON.");
  if(c===16&&r===1)add("Revisar","La celda 16/01 está marcada con asterisco en SISPRO; verificar la nota oficial vigente.");
  if(c===16&&r===2){
   if(/^(8902|8903)/.test(String(cups??"")))add("Rechazo previsto","Cobertura 16 y recaudo 02 no aplican a grupos 8902 y 8903.");
   else if(!cups)add("Revisar","Verificar si la tecnología pertenece a 8902 o 8903 (cobertura 16/recaudo 02).");
  }
  if(c===17&&r===2)add("Revisar","Cobertura 17/recaudo 02: no aplica al régimen subsidiado; confirmar régimen.");
  return results;
 }
 function matrixHtml(){
  const headers=n=>Array.from({length:n},(_,i)=>'<th scope="col">'+two(i+1)+'</th>').join("");
  const cells=(row,n,c,g)=>Array.from({length:n},(_,i)=>{
   const yes=row.includes(i+1),mark=g===2?(c===16&&i===0?'*':c===16&&i===1?'**':c===17&&i===1?'***':i===3&&yes?'*':''):'';
   return '<td style="text-align:center;'+(yes?'background:#e2edff;color:#174b87;font-weight:700':'')+'">'+(yes?'X'+mark:'—')+'</td>';
  }).join("");
  return '<div style="overflow:auto;max-width:100%"><table style="border-collapse:collapse;min-width:1060px;width:100%"><thead><tr><th rowspan="2" scope="col">Cobertura</th><th colspan="4" scope="colgroup">XML · Modalidad de pago</th><th colspan="14" scope="colgroup">JSON · Tipo de usuario</th><th colspan="5" scope="colgroup">JSON/XML · Recaudo</th></tr><tr>'+headers(4)+headers(14)+headers(5)+'</tr></thead><tbody>'+Object.entries(matrix).map(([c,row])=>'<tr><th scope="row">'+two(c)+(Number(c)===1?' †':'')+'</th>'+cells(row[0],4,+c,0)+cells(row[1],14,+c,1)+cells(row[2],5,+c,2)+'</tr>').join("")+'</tbody></table></div>';
 }
 const permitted=async root=>root.isConnected&&await Portal.authorize("cruce")&&root.isConnected;
 function show(root,issues,passMsg){
  const n=issues.filter(x=>x.status==="Rechazo previsto").length,review=issues.length-n;
  const out=root.querySelector("#fev-results");
  out.innerHTML='<h3 role="status">'+(n?n+" posibles rechazos":review?"Requiere revisión":"Sin hallazgos en las comprobaciones realizadas")+'</h3>'+note(passMsg)+(issues.length?'<ul>'+issues.slice(0,150).map(x=>'<li><strong>'+esc(x.status)+'</strong> · '+esc(x.msg)+'</li>').join("")+'</ul>':'')+(issues.length>150?note("Se muestran los primeros 150 de "+issues.length+" hallazgos. Corrige y vuelve a validar."):"");
 }
 const limit=25*1024*1024;
 async function read(file){
  if(!file||file.size>limit)throw Error("Selecciona un archivo de hasta 25 MB.");
  return file.text();
 }
 function xmlInvoice(raw){
  if(/<!DOCTYPE/i.test(raw))throw Error("XML con DOCTYPE no permitido.");
  const x=new DOMParser().parseFromString(raw,"application/xml");
  if(x.getElementsByTagName("parsererror").length||x.getElementsByTagNameNS("*","parsererror").length)throw Error("XML inválido.");
  let node=x.documentElement;
  if(node.localName==="AttachedDocument"){
   const embedded=[...node.getElementsByTagNameNS("*","Description")].map(e=>e.textContent.trim()).find(s=>/^<\?xml|^<(?:[\w.-]+:)?(?:Invoice|CreditNote|DebitNote)\b/.test(s));
   if(!embedded)throw Error("No se pudo localizar la factura XML incluida en AttachedDocument.");
   return xmlInvoice(embedded);
  }
  if(!["Invoice","CreditNote","DebitNote"].includes(node.localName))throw Error("El XML no es una FEV, NC o ND reconocible.");
  const id=[...node.children].find(el=>el.localName==="ID")?.textContent.trim();
  const elements=[...node.getElementsByTagNameNS("*","Value")];
  const single=scheme=>{const codes=[...new Set(elements.filter(el=>el.getAttribute("schemeName")===scheme).map(el=>code(el.getAttribute("schemeID"),scheme==="salud_cobertura.gc"?17:4)).filter(Boolean))];return codes.length===1?codes[0]:null;};
  const revenues=[...node.getElementsByTagNameNS("*","Amount")].filter(el=>el.parentElement?.localName==="BillingReferenceLine"&&el.parentElement?.parentElement?.localName==="BillingReference").map(el=>code(el.getAttribute("currencyCodeListVersionID"),5)).filter(Boolean);
  return {id,kind:node.localName,cover:single("salud_cobertura.gc"),pay:single("salud_modalidad_pago.gc"),revenues};
 }

 function correctionEditor(root){
  const host=root.querySelector("#fev-editor");
  const writable=Portal.canExport;
  if(!writable){host.innerHTML=note("La edición y descarga están disponibles para niveles 1 a 3. El nivel 4 conserva la prevalidación.");return;}
  host.innerHTML='<div id="fev-queue"></div><details class="work-fold" style="margin-top:20px"><summary>Editor avanzado individual de RIPS</summary>'+note("Modo exclusivamente local: corrige un borrador, confirma los datos contra los soportes reales y descarga otro archivo. No se envía nada a SISPRO ni se modifica el XML firmado.")+
  '<div class="form-grid"><label class="field" data-file-zone>RIPS JSON a corregir<input type="file" class="input" id="fix-file" accept=".json,application/json"></label></div>'+
  '<div class="actions"><button type="button" class="btn" id="fix-load">Cargar JSON</button><button type="button" class="btn" id="fix-reuse">Usar JSON de prevalidación</button><button type="button" class="btn" id="fix-reset" disabled>Restaurar original</button><button type="button" class="btn" id="fix-undo" disabled>Deshacer último cambio</button><button type="button" class="btn" id="fix-close">Retirar archivo</button></div>'+
  '<p id="fix-status" role="status"></p><div id="fix-work" hidden><div class="actions"><button type="button" class="btn primary" id="fix-check">Validar borrador</button></div>'+
  note("Para revisar la matriz, selecciona la cobertura y modalidad de pago reales en los campos superiores. El XML es opcional. Las sugerencias no autorizan cambios de datos clínicos o financieros.")+
  '<label class="field">Filtrar hallazgos<input class="input" id="fix-filter" placeholder="Documento del paciente, campo o error"></label><div id="fix-issues"></div>'+
  '<h3>Corrección automática</h3>'+note("Los formatos inequívocos se proponen automáticamente. Cuando un código cambia de significado, elige una opción por grupo solo después de verificar los soportes de todos los registros afectados.")+'<div id="fix-auto-list" style="overflow:auto"></div><label><input type="checkbox" id="fix-auto-confirm"> Verifiqué los soportes reales de todos los registros para los cambios de código seleccionados.</label><div class="actions"><button type="button" class="btn primary" id="fix-auto-apply" disabled>Aplicar solamente</button><button type="button" class="btn" disabled title="Integración MUV pendiente">Aplicar y enviar (no disponible)</button></div>'+note("Aplicar solamente modifica el borrador, vuelve a revisarlo y permite descargarlo. Aplicar y enviar requiere la conexión oficial al MUV.")+'<h3>Editar cualquier campo del JSON</h3>'+note("Selecciona un hallazgo o escribe su ruta JSON Pointer (ej.: /usuarios/0/tipoUsuario). Escribe el valor como JSON: texto entre comillas, número sin comillas, null cuando corresponda. Los índices empiezan en 0.")+
  '<div class="form-grid"><label class="field">Ruta del campo<input class="input" id="fix-path" autocomplete="off"></label><label class="field">Nuevo valor JSON<input class="input" id="fix-value" autocomplete="off"></label></div>'+
  '<label class="field" id="fix-options-wrap" hidden>Elegir código compatible<select class="input" id="fix-options"><option value="">Seleccionar código</option></select></label><label class="field">Motivo de corrección (sin datos personales)<input class="input" id="fix-reason" maxlength="180"></label>'+
  '<label><input type="checkbox" id="fix-confirm"> Confirmo que el valor coincide con los soportes reales.</label><div class="actions"><button type="button" class="btn primary" id="fix-apply">Aplicar a este campo</button><button type="button" class="btn" id="fix-batch">Corregir hallazgos equivalentes…</button></div>'+
  '<details><summary>Editor avanzado de JSON (incluye errores de sintaxis y campos no previstos)</summary>'+note("Edición manual de todo el contenido. Revisa los cambios antes de aplicarlos. No se modifica la factura electrónica.")+'<label class="field">Borrador JSON<textarea id="fix-raw" class="input" rows="14" spellcheck="false" autocomplete="off"></textarea></label><button type="button" class="btn" id="fix-raw-apply">Aplicar edición avanzada</button></details>'+
  '<h3>Historial de cambios de esta pestaña</h3><div id="fix-history"></div><div class="actions"><button type="button" class="btn primary" id="fix-download">Descargar JSON corregido · sin enviar</button></div>'+note("El resultado no es un CUV ni una aprobación oficial. No se guarda en el servidor. Al salir o recargar se pierde este borrador; descarga antes de cerrar.")+'</div></details>';
  const e=id=>host.querySelector("#fix-"+id), val=id=>root.querySelector("#fev-"+id)?.value||"";
  let original="",name="",draft=null,issues=[],history=[],seq=0,rawInvalid=false,loaded=false;
  const permit=async()=>root.isConnected&&Portal.canExport&&await Portal.authorize("exportacion")&&root.isConnected;
  const status=s=>{e("status").textContent=s;};
  const pretty=x=>JSON.stringify(x,null,2);
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const pointer=parts=>"/"+parts.map(p=>String(p).replace(/~/g,"~0").replace(/\//g,"~1")).join("/");
  function parse(raw){
   const data=JSON.parse(raw);
   if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Se requiere un objeto JSON de RIPS.");
   const stack=[data];while(stack.length){const x=stack.pop();for(const v of Object.values(x)){if(typeof v==="number"&&(!Number.isFinite(v)||(Number.isInteger(v)&&!Number.isSafeInteger(v))))throw Error("Hay números fuera del rango seguro de JSON en el navegador. Corrígelos en el sistema de origen.");if(v&&typeof v==="object")stack.push(v);}}
   return data;
  }
  function locate(data,path){
   if(typeof path!=="string"||!path.startsWith("/")||/~(?![01])/.test(path))throw Error("Ruta JSON Pointer inválida.");
   const parts=path.slice(1).split("/").map(x=>x.replace(/~1/g,"/").replace(/~0/g,"~"));
   if(parts.some(p=>["__proto__","constructor","prototype"].includes(p)))throw Error("Ruta no permitida.");
   let parent=data;
   for(const p of parts.slice(0,-1)){if(!parent||typeof parent!=="object"||!Object.hasOwn(parent,p))throw Error("La ruta no existe.");parent=parent[p];}
   const key=parts.at(-1);
   if(!parent||typeof parent!=="object"||(Array.isArray(parent)&&(!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=parent.length)))throw Error("Ruta no válida.");
   return {parent,key,exists:Object.hasOwn(parent,key),value:parent[key]};
  }
  function write(data,path,value){const {parent,key}=locate(data,path);Object.defineProperty(parent,key,{value,writable:true,enumerable:true,configurable:true});}
  function add(out,path,msg,kind="Revisar",choices=[]){if(out.length<20000)out.push({path,msg,kind,choices});}
  function scan(data,cover,pay){
   const out=[],c=code(cover,17),p=code(pay,4),row=c?matrix[c]:null;
   if(!row)add(out,"","Selecciona la cobertura real para comprobar la matriz.");
   else if(!p||!row[0].includes(p))add(out,"","Modalidad de pago ausente o incompatible; revisa el XML original.");
   if(c===1)add(out,"","Cobertura 01 sujeta a deshabilitación; verifica la cobertura real.");
   for(const key of ["numDocumentoIdObligado","numFactura"]){if(typeof data[key]!=="string"||!data[key].trim())add(out,pointer([key]),"Identificador ausente o no textual; verifica el documento de origen.");}
   if(!Array.isArray(data.usuarios)||!data.usuarios.length){add(out,"/usuarios","Falta un arreglo de usuarios con registros.");return out;}
   for(const [i,u] of data.usuarios.entries()){
    const base=["usuarios",i];
    if(!u||typeof u!=="object"||Array.isArray(u)){add(out,pointer(base),"Registro de usuario inválido.");continue;}
    const user=code(u.tipoUsuario,14),up=pointer([...base,"tipoUsuario"]);
    if(!user||typeof u.tipoUsuario!=="string"||!(/^\d{2}$/.test(u.tipoUsuario))||(row&&!row[1].includes(user)))add(out,up,"Tipo de usuario ausente, con formato incorrecto o incompatible con la cobertura.", "Posible rechazo",(row?row[1]:Array.from({length:14},(_,j)=>j+1)).map(two));
    for(const key of ["tipoDocumentoIdentificacion","numDocumentoIdentificacion","fechaNacimiento"]){if(typeof u[key]!=="string"||!u[key].trim())add(out,pointer([...base,key]),"Dato del usuario ausente o no textual; verificar fuente.");}
    const services=u.servicios;
    if(!services||typeof services!=="object"||Array.isArray(services)){add(out,pointer([...base,"servicios"]),"Estructura de servicios inválida.");continue;}
    for(const [group,arr] of Object.entries(services)){
     if(!Array.isArray(arr)){add(out,pointer([...base,"servicios",group]),"El grupo de servicios debe revisarse.");continue;}
     for(const [j,s] of arr.entries()){
      const sp=[...base,"servicios",group,j];
      if(!s||typeof s!=="object"||Array.isArray(s)){add(out,pointer(sp),"Registro de servicio inválido.");continue;}
      const rec=code(s.conceptoRecaudo,5),cups=s.codConsulta||s.codProcedimiento||"",rp=pointer([...sp,"conceptoRecaudo"]);
      if(Object.hasOwn(s,"conceptoRecaudo")||["consultas","procedimientos","medicamentos","otrosServicios"].includes(group)){
       let possible=(row?row[2]:[1,2,3,5]).filter(v=>v!==4);
       if(c===16&&/^(8902|8903)/.test(String(cups)))possible=possible.filter(v=>v!==2);
       if(!rec||typeof s.conceptoRecaudo!=="string"||!/^\d{2}$/.test(s.conceptoRecaudo)||!possible.includes(rec))add(out,rp,"Concepto de recaudo ausente, con formato incorrecto o incompatible. Verifica el recaudo real.", "Posible rechazo",possible.map(two));
       if((c===16&&rec===1)||(c===17&&rec===2)||(c===16&&rec===2&&!cups))add(out,rp,"Excepción de la matriz: confirma la nota oficial y los soportes antes de modificar.");
       if(rec===5&&typeof s.valorPagoModerador==="number"&&s.valorPagoModerador!==0)add(out,pointer([...sp,"valorPagoModerador"]),"Recaudo no aplica con valor distinto de cero: verifica concepto, valor y FEV de recaudo.");
       if(rec&&rec!==5&&typeof s.valorPagoModerador==="number"&&s.valorPagoModerador===0)add(out,pointer([...sp,"valorPagoModerador"]),"Concepto de recaudo con valor cero: verificar si corresponde.");
      }
      for(const key of ["valorPagoModerador","vrServicio"]){if(Object.hasOwn(s,key)&&(typeof s[key]!=="number"||!Number.isFinite(s[key])||s[key]<0))add(out,pointer([...sp,key]),"Valor monetario con formato incorrecto o negativo. Contrasta los soportes.");}
      if(Object.hasOwn(s,"consecutivo")&&(!Number.isSafeInteger(s.consecutivo)||s.consecutivo<1))add(out,pointer([...sp,"consecutivo"]),"Consecutivo inválido o no entero positivo.");
     }
    }
   }
   return out;
  }



  // El archivo de referencia debe provenir del facturador y estar verificado.
  function evidencePlan(data,reference,hits,cover){
   if(!data||!reference||!data.numFactura||!data.numDocumentoIdObligado||data.numFactura!==reference.numFactura||data.numDocumentoIdObligado!==reference.numDocumentoIdObligado||data.tipoNota!==reference.tipoNota||data.numNota!==reference.numNota)return [];
   const c=code(cover,17);if(!c||c===1)return [];
   const userKey=u=>u&&typeof u.tipoDocumentoIdentificacion==="string"&&typeof u.numDocumentoIdentificacion==="string"&&u.numDocumentoIdentificacion.trim()?JSON.stringify([u.tipoDocumentoIdentificacion,u.numDocumentoIdentificacion]):null;
   const unique=(arr,key)=>{const m=new Map();for(const x of arr||[]){const k=key(x);if(k)m.set(k,m.has(k)?null:x);}return m;};
   const refs=unique(reference.usuarios,userKey),targets=unique(data.usuarios,userKey);
   const groups=[],seen=new Set();
   const serviceKey=s=>{if(!s||!Number.isSafeInteger(Number(s.consecutivo))||Number(s.consecutivo)<1)return null;return String(Number(s.consecutivo));};
   const serviceCode=s=>["codConsulta","codProcedimiento","codTecnologiaSalud","codMedicamento","codServicio"].filter(k=>typeof s?.[k]==="string"&&s[k].trim()).map(k=>[k,s[k]]);
   const dates=s=>["fechaInicioAtencion","fechaDispensAdmon","fechaSuministroTecnologia","fechaEgreso"].filter(k=>typeof s?.[k]==="string"&&s[k].trim()).map(k=>[k,s[k]]);
   for(const h of hits){
    if(!h.path||seen.has(h.path)||!h.choices?.length)continue;
    const m=h.path.match(/^\/usuarios\/(\d+)\/(?:tipoUsuario|servicios\/([^/]+)\/(\d+)\/conceptoRecaudo)$/);
    if(!m)continue;
    const u=data.usuarios[Number(m[1])],key=userKey(u),ref=refs.get(key);
    if(!key||!ref||targets.get(key)!==u)continue;
    let value,reason;
    if(!m[2]){
     value=ref.tipoUsuario;reason="Tipo de usuario del soporte verificado para el mismo documento y factura";
    }else{
     const group=m[2],arr=u.servicios?.[group],refarr=ref.servicios?.[group];if(!Array.isArray(arr)||!Array.isArray(refarr))continue;
     const service=arr[Number(m[3])],sk=serviceKey(service);
     if(!sk||unique(arr,serviceKey).get(sk)!==service)continue;
     const rs=unique(refarr,serviceKey).get(sk);
     if(!rs||!serviceCode(service).length||!dates(service).length||!eq(serviceCode(service),serviceCode(rs))||!eq(dates(service),dates(rs)))continue;
     // No ajustar dinero ni referencias de recaudo por inferencia; si difieren, revisar el soporte.
     if(typeof service.valorPagoModerador!=="number"||service.valorPagoModerador!==rs.valorPagoModerador||!eq(service.numFEVPagoModerador??null,rs.numFEVPagoModerador??null))continue;
     value=rs.conceptoRecaudo;
     if(value==="05"&&(rs.valorPagoModerador!==0||!!rs.numFEVPagoModerador))continue;
     if(value!=="05"&&!(rs.valorPagoModerador>0))continue;
     if((c===16&&(value==="01"||value==="02"))||(c===17&&value==="02"))continue;
     reason="Concepto del soporte verificado: misma factura, usuario, servicio, fecha, consecutivo, importe y referencia de recaudo";
    }
    if(typeof value!=="string"||!h.choices.includes(value))continue;
    let item;try{item=locate(data,h.path);}catch{continue;}
    if(eq(item.value,value))continue;
    seen.add(h.path);groups.push({key:item.key,old:item.value,exists:item.exists,automatic:true,next:value,choices:h.choices,paths:[h.path],reason});
   }
   return groups;
  }

  function invoiceQueue(){
   const zone=host.querySelector("#fev-queue"),entries=[];
   let page=0,busy=false;
   zone.innerHTML='<style>.rips-drop{display:flex;min-height:160px;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#eff4fa;border:2px dashed #c1d2e7;border-radius:10px;cursor:pointer;padding:24px;text-align:center}.rips-drop.drag{background:#d9eaff}.rips-queue-table{width:100%;border-collapse:collapse}.rips-queue-table th,.rips-queue-table td{padding:12px;border-bottom:1px solid #d9e3ef;text-align:left}.rips-queue-table th{background:#dce5ef;font-size:.8rem}.rips-state{display:inline-block;border-radius:18px;padding:5px 10px;font-size:.75rem;font-weight:700;background:#edf3fa;color:#275786}.rips-state.bad{background:#ffebeb;color:#a52222}.rips-state.good{background:#e5f8ee;color:#096443}.rips-queue-actions{display:flex;gap:5px;flex-wrap:wrap}.rips-queue-actions button{min-width:34px;padding:7px}.rips-dialog{width:min(680px,94vw);max-height:85vh;overflow:auto;background:white;color:#172b44;border:1px solid #c4d4e6;border-radius:14px;padding:22px}.rips-dialog::backdrop{background:#173b6880;backdrop-filter:blur(3px)}.rips-notice{padding:12px;border:1px solid #ecd587;background:#fff9e8;border-radius:8px;color:#80531d}</style>'+
   '<label class="rips-drop" tabindex="0" data-file-zone>'+ic("upload")+'<strong>Seleccionar archivo JSON</strong><span>Arrastra o haz clic para seleccionar uno o varios archivos</span><input type="file" id="rq-files" accept=".json,application/json" multiple hidden></label>'+
   '<p class="note">Los archivos permanecen únicamente en la memoria de esta pestaña. No se envían al servidor ni a SISPRO. Descarga antes de recargar o cambiar de sección.</p><p id="rq-msg" role="status"></p>'+
   '<div class="section-heading"><h3>JSONs cargados</h3><label>Registros por página <select id="rq-size" class="input"><option>10</option><option>25</option><option>50</option></select></label></div>'+
   '<div style="overflow:auto"><table class="rips-queue-table"><thead><tr><th>N° FACTURA</th><th>TIPO FACTURA</th><th>FECHA</th><th>USUARIO</th><th>ESTATUS</th><th>ACCIONES</th></tr></thead><tbody id="rq-rows"></tbody></table></div><div class="actions"><button class="btn" id="rq-prev">Anterior</button><span id="rq-page"></span><button class="btn" id="rq-next">Siguiente</button></div>'+
   '<dialog class="rips-dialog" id="rq-modal" aria-labelledby="rq-title"><h2 id="rq-title">Soluciones disponibles</h2><div id="rq-body"></div><div class="actions"><button class="btn" id="rq-cancel">No aplicar</button><button class="btn primary" id="rq-apply">Aplicar sin enviar</button><button class="btn" disabled title="Integración MUV pendiente">Aplicar y re-enviar</button></div></dialog><input type="file" id="rq-xml" accept=".xml,text/xml,application/xml" hidden><input type="file" id="rq-reference" accept=".json,application/json" hidden>';
   const q=id=>zone.querySelector("#rq-"+id),msg=s=>q("msg").textContent=s;
   const allow=async()=>root.isConnected&&await permit()&&root.isConnected;
   const dl=(text,name,type)=>{const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
   function inspect(row){
    row.hits=row.data?scan(row.data,row.cover,row.pay):[{path:"",msg:"JSON inválido: "+row.parseError,kind:"Revisar",choices:[]}];
    if(row.xml){
     if(row.xml.kind==="Invoice"&&row.xml.id!==row.data?.numFactura)row.hits.push({path:"",msg:"El número del XML no coincide con el JSON. Adjunta la factura correcta.",kind:"Revisar",choices:[]});
     if(row.xml.kind!=="Invoice")row.hits.push({path:"",msg:"NC/ND requiere verificar referencias.",kind:"Revisar",choices:[]});
     for(const n of row.xml.revenues||[])if(row.cover&&matrix[Number(row.cover)]&&!matrix[Number(row.cover)][2].includes(n))row.hits.push({path:"",msg:"Posible CIN006 · XML: concepto de recaudo "+two(n)+" incompatible con cobertura "+two(Number(row.cover))+". Corregir en el facturador autorizado y adjuntar XML válido.",kind:"Error XML",choices:[]});
    }
    const evidenced=row.data?evidencePlan(row.data,row.reference,row.hits,row.cover):[],used=new Set(evidenced.flatMap(g=>g.paths));
    row.groups=row.data?[...evidenced,...autoPlan(row.data,row.hits).filter(g=>g.automatic).map(g=>({...g,paths:g.paths.filter(p=>!used.has(p)),reason:"Normalización sin cambiar significado"})).filter(g=>g.paths.length)]:[];
   }
   function renderRows(){
    const size=Number(q("size").value),pages=Math.max(1,Math.ceil(entries.length/size));page=Math.min(page,pages-1);
    q("rows").replaceChildren();
    for(const r of entries.slice(page*size,(page+1)*size)){
     const tr=document.createElement("tr"),cell=t=>{const x=document.createElement("td");x.textContent=t;tr.append(x);return x;};
     cell(String(r.data?.numFactura||r.name));cell(!r.data?"SIN IDENTIFICAR":r.data.tipoNota?String(r.data.tipoNota):"NORMAL");cell(r.date);cell(Portal.username);
     const state=document.createElement("span");state.className="rips-state "+(r.hits.length?"bad":"good");state.textContent=r.hits.length?"REVISAR ("+r.hits.length+")":r.changed?"CORREGIDO LOCAL":"SIN HALLAZGOS LOCALES";cell("").append(state);
     const actions=cell("");actions.className="rips-queue-actions";
     const action=(icon,label,fn,disabled=false)=>{const b=document.createElement("button");b.type="button";b.className="btn";b.title=label;b.setAttribute("aria-label",label);b.innerHTML=ic(icon);b.disabled=disabled;b.onclick=fn;actions.append(b);};
     action("alert","Ver errores y soluciones",()=>open(r));
     action("settings","Soluciones disponibles",()=>open(r));
     action("link","Adjuntar JSON de referencia verificado",()=>{referenceRow=r;q("reference").value="";q("reference").click();});
     action("file","Adjuntar XML de esta factura",()=>{xmlRow=r;q("xml").value="";q("xml").click();});
     action("book","Descargar informe de errores",async()=>{if(!await allow()||!entries.includes(r))return;inspect(r);const report={factura:r.data?.numFactura??null,archivo:r.name,cobertura:r.cover||null,modalidad:r.pay||null,xml:r.xmlName||null,estado:"Prevalidación local, no enviado",hallazgos:r.hits.map(h=>({tipo:h.kind,detalle:h.msg,ruta:h.path,opciones:h.choices})),nota:"Los errores XML requieren corrección en el sistema facturador autorizado. Verificar soportes reales."};dl(pretty(report),r.name.replace(/\.json$/i,"")+"_informe_errores.json","application/json");});
     action("download","Descargar JSON",async()=>{if(!await allow()||!entries.includes(r))return;if(r.hits.length&&!confirm("Hay hallazgos pendientes. ¿Descargar igualmente?"))return;dl(r.data?pretty(r.data):r.original,r.name.replace(/\.json$/i,"")+(r.changed?"_corregido":"")+".json","application/json");},!r.data);
     action("trash","Eliminar de la lista",()=>{if(confirm("¿Retirar esta factura de la lista local?")){entries.splice(entries.indexOf(r),1);renderRows();}});
     q("rows").append(tr);
    }
    if(!entries.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.textContent="No hay JSONs cargados.";tr.append(td);q("rows").append(tr);}
    q("page").textContent="Página "+(page+1)+" de "+pages+" · "+entries.length+" archivos";q("prev").disabled=page===0;q("next").disabled=page>=pages-1;
   }
   let active=null,xmlRow=null,referenceRow=null;
   function open(r){
    if(!entries.includes(r))return;
    active=r;inspect(r);renderRows();
    const body=q("body");body.replaceChildren();
    const p=document.createElement("p");p.textContent="Factura "+String(r.data?.numFactura||r.name)+" · "+r.hits.length+" hallazgos locales.";body.append(p);if(!r.data){const a=document.createElement("p");a.textContent="Para reparar sintaxis inválida, abre el editor avanzado individual y carga el archivo original.";body.append(a);}
    const context=document.createElement("div");context.className="form-grid";body.append(context);
    for(const [key,label,n] of [["cover","Cobertura real",17],["pay","Modalidad de pago real",4]]){
     const l=document.createElement("label");l.className="field";l.textContent=label;const s=document.createElement("select");s.className="input";s.innerHTML=opts(n);s.value=r[key]||"";s.disabled=!!r.xml?.[key];s.onchange=()=>{r[key]=s.value;open(r);};l.append(s);context.append(l);
    }
    const xmlInfo=document.createElement("p");xmlInfo.textContent=r.xml?"XML adjunto: "+r.xmlName+" · conceptos reconocidos: "+(r.xml.revenues.map(two).join(", ")||"ninguno (revisión adicional necesaria)"):"Sin XML: las validaciones cruzadas son parciales. Adjunta el XML desde el listado.";body.append(xmlInfo);
    const sourceInfo=document.createElement("p");sourceInfo.textContent=r.reference?"Soporte de referencia: "+r.referenceName:"Para resolver códigos que cambian de significado, adjunta desde el listado un JSON de referencia verificado, exportado por el facturador para esta misma factura. Sin evidencia no se adivinan valores.";body.append(sourceInfo);
    const list=document.createElement("ul");list.style.maxHeight="180px";list.style.overflow="auto";for(const h of r.hits.slice(0,150)){const li=document.createElement("li");li.textContent=h.kind+" · "+h.msg+(h.path?" · "+h.path:"");list.append(li);}body.append(list);
    if(r.hits.length>150){const more=document.createElement("p");more.textContent="Se muestran 150 de "+r.hits.length+" hallazgos.";body.append(more);}
    const controls=[];
    const info=document.createElement("p");info.textContent=r.groups.length?"Soluciones detectadas automáticamente: "+r.groups.reduce((n,g)=>n+g.paths.length,0)+" campos. No tienes que escoger códigos.":"No hay soluciones automáticas respaldadas para estos hallazgos. Adjunta los soportes o corrige en el sistema de origen.";body.append(info);
    for(const g of r.groups){
     const l=document.createElement("label");l.className="field";l.textContent=g.key+" · "+(g.exists?JSON.stringify(g.old):"ausente")+" · "+g.paths.length+" registros";
     const select={value:"auto"};const proposal=document.createElement("p");proposal.textContent="→ "+JSON.stringify(g.next)+" · "+g.reason;l.append(proposal);const detail=document.createElement("details"),summary=document.createElement("summary");summary.textContent="Ver registros afectados";detail.append(summary);const paths=document.createElement("p");paths.textContent=g.paths.slice(0,30).join(" · ")+(g.paths.length>30?" · y "+(g.paths.length-30)+" más":"");detail.append(paths);l.append(detail);body.append(l);controls.push({g,select});
    }
    
    const warning=document.createElement("p");warning.className="rips-notice";warning.textContent="Aplicar sin enviar ejecuta las soluciones detectadas con respaldo y vuelve a validar el JSON local. Los errores sin evidencia y del XML quedan pendientes. No se altera la firma ni se genera CUV.";body.append(warning);
    q("apply").disabled=!r.groups.length;
    q("apply").onclick=async()=>{
     if(!await allow()||active!==r||!entries.includes(r)||!q("modal").open)return;
     try{
      const plan=[];for(const {g,select} of controls){if(!select.value)continue;const value=g.automatic?g.next:select.value;if(!g.automatic&&!g.choices.includes(value))throw Error("Código no permitido.");for(const path of g.paths){const old=locate(r.data,path);if(old.exists!==g.exists||!eq(old.value,g.old))throw Error("Los datos cambiaron. Reabre la factura.");plan.push({path,value,semantic:!g.automatic});}}
      if(!plan.length)throw Error("Selecciona al menos una corrección.");

      const next=structuredClone(r.data);for(const x of plan)write(next,x.path,x.value);parse(pretty(next));r.data=next;r.changed=true;inspect(r);q("modal").close();renderRows();msg(plan.length+" campos corregidos. "+r.hits.length+" hallazgos pendientes. No enviado a SISPRO.");Workspace.record("Corrección local de factura RIPS",plan.length);
     }catch(err){warning.textContent=err.message;}
    };
    if(!q("modal").open)q("modal").showModal();
   }
   q("cancel").onclick=()=>q("modal").close();
   q("reference").onchange=async()=>{
    const r=referenceRow,file=q("reference").files[0];if(!r||!file||!await allow()||!entries.includes(r))return;
    try{
     if(file.size>10*1024*1024)throw Error("El soporte debe pesar hasta 10 MB.");
     if(entries.reduce((n,x)=>n+(x.referenceBytes||0),0)-(r.referenceBytes||0)+file.size>30*1024*1024)throw Error("Límite total de soportes: 30 MB.");
     const ref=parse(await read(file));
     if(!root.isConnected||!entries.includes(r))return;
     if(!r.data||!ref.numFactura||!ref.numDocumentoIdObligado||ref.numFactura!==r.data.numFactura||ref.numDocumentoIdObligado!==r.data.numDocumentoIdObligado||ref.tipoNota!==r.data.tipoNota||ref.numNota!==r.data.numNota||!Array.isArray(ref.usuarios))throw Error("El soporte no coincide con la factura, obligado o nota.");
     if(!confirm("Confirma que este JSON fue obtenido del sistema de facturación autorizado y que sus datos fueron verificados contra los soportes originales. No uses otro archivo con errores."))return;
     r.reference=ref;r.referenceName=file.name;r.referenceBytes=file.size;inspect(r);renderRows();msg("Soporte de referencia cargado. Se calcularon soluciones con coincidencias exactas.");open(r);
    }catch(err){msg(err.message);}
   };
   q("xml").onchange=async()=>{const r=xmlRow,file=q("xml").files[0];if(!r||!file||!await allow()||!entries.includes(r))return;try{const info=xmlInvoice(await read(file));if(!root.isConnected||!entries.includes(r))return;if(info.kind==="Invoice"&&info.id!==r.data?.numFactura)throw Error("El XML seleccionado no corresponde al número de factura del JSON.");r.xml=info;r.xmlName=file.name;if(info.cover)r.cover=String(info.cover);if(info.pay)r.pay=String(info.pay);inspect(r);renderRows();msg("XML adjuntado para revisión local.");open(r);}catch(err){msg(err.message);}};
   q("files").onchange=async()=>{
    if(busy)return;const files=[...q("files").files];q("files").value="";if(!files.length||!await allow()||busy)return;busy=true;q("files").disabled=true;
    let last=null;
    try{for(const file of files){if(!root.isConnected)return;if(entries.length>=50){msg("Límite de 50 archivos por pestaña.");break;}if(entries.reduce((n,r)=>n+r.bytes,0)+file.size>60*1024*1024){msg("Límite total de 60 MB de archivos originales por pestaña.");break;}try{const raw=await read(file);if(!root.isConnected)return;const r={name:file.name,original:raw,bytes:file.size,date:new Date().toLocaleString("es-CO"),data:null,cover:val("cover"),pay:val("pay"),changed:false};try{r.data=parse(raw);}catch(err){r.parseError=err.message;}inspect(r);entries.unshift(r);last=r;}catch(err){msg(file.name+": "+err.message);}}page=0;renderRows();if(last&&files.length===1&&last.hits.length)open(last);}finally{busy=false;q("files").disabled=false;}
   };
   zone.querySelector(".rips-drop").onkeydown=ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();q("files").click();}};
   q("size").onchange=()=>{page=0;renderRows();};q("prev").onclick=()=>{page--;renderRows();};q("next").onclick=()=>{page++;renderRows();};renderRows();
  }

  function autoPlan(data,hits){
   const groups=new Map(),seen=new Set();
   for(const hit of hits){
    if(!hit.path||seen.has(hit.path))continue;
    let item;try{item=locate(data,hit.path);}catch{continue;}
    const key=item.key,old=item.value;
    if(!["tipoUsuario","conceptoRecaudo","consecutivo"].includes(key))continue;
    const choices=hit.choices||[];
    let next=null;
    if(key==="consecutivo"){
     if(typeof old==="string"&&/^[1-9]\d*$/.test(old)&&Number.isSafeInteger(Number(old)))next=Number(old);
     else continue;
    }else{
     const n=code(old,key==="tipoUsuario"?14:5);
     if(n&&choices.includes(two(n))&&!eq(old,two(n)))next=two(n);
     else if(!choices.length)continue;
    }
    const automatic=next!==null;
    const id=JSON.stringify([key,item.exists,old,automatic?next:choices]);
    if(!groups.has(id))groups.set(id,{key,old,exists:item.exists,automatic,next,choices,paths:[]});
    groups.get(id).paths.push(hit.path);seen.add(hit.path);
   }
   return [...groups.values()];
  }
  let autoGroups=[],autoDraft=null,autoCover="",autoPay="";
  function drawAuto(){
   autoDraft=draft;autoCover=val("cover");autoPay=val("pay");
   autoGroups=draft?autoPlan(draft,issues):[];
   const target=e("auto-list");target.replaceChildren();e("auto-confirm").checked=false;
   if(!autoGroups.length){target.textContent="No hay correcciones automáticas propuestas. Los demás hallazgos requieren revisión manual.";e("auto-apply").disabled=true;return;}
   const table=document.createElement("table"),head=document.createElement("thead"),body=document.createElement("tbody");
   head.innerHTML="<tr><th>Campo</th><th>Valor actual</th><th>Corrección propuesta</th><th>Registros</th></tr>";table.append(head,body);
   for(const [i,g] of autoGroups.entries()){
    const tr=document.createElement("tr");
    const td=t=>{const el=document.createElement("td");el.textContent=t;tr.append(el);return el;};
    td(g.key);td(g.exists?JSON.stringify(g.old):"(ausente)");
    const cell=td("");
    if(g.automatic){
     const label=document.createElement("label"),box=document.createElement("input");box.type="checkbox";box.checked=true;box.id="fix-auto-choice-"+i;label.append(box,document.createTextNode(" "+JSON.stringify(g.next)+" · mismo valor, formato corregido"));cell.append(label);
    }else{
     const select=document.createElement("select");select.className="input";select.id="fix-auto-choice-"+i;select.append(new Option("No modificar / revisar soportes",""),...g.choices.map(v=>new Option(v,v)));cell.append(select);
    }
    const last=td(String(g.paths.length)),detail=document.createElement("details"),summary=document.createElement("summary");summary.textContent="Ver rutas";detail.append(summary);
    const paths=document.createElement("p");paths.textContent=g.paths.slice(0,30).join(" · ")+(g.paths.length>30?" · y "+(g.paths.length-30)+" más":"");detail.append(paths);last.append(detail);body.append(tr);
   }
   target.append(table);
   e("auto-apply").disabled=false;
  }
  e("auto-apply").onclick=async()=>{
   if(!await permit()||!draft)return;
   try{
    if(autoDraft!==draft||autoCover!==val("cover")||autoPay!==val("pay"))throw Error("Los datos de validación cambiaron. Pulsa Validar borrador para actualizar las propuestas.");
    if(e("raw").value!==pretty(draft))throw Error("Aplica primero los cambios pendientes del editor avanzado.");
    const plan=[];
    for(const [i,g] of autoGroups.entries()){
     const control=document.getElementById("fix-auto-choice-"+i);
     const value=g.automatic?(control.checked?g.next:null):(control.value||null);
     if(value===null)continue;
     if(!g.automatic&&!g.choices.includes(value))throw Error("Código fuera de las opciones permitidas.");
     for(const path of g.paths){const current=locate(draft,path);if(current.exists!==g.exists||!eq(current.value,g.old))throw Error("El campo cambió; vuelve a validar.");plan.push({path,value,semantic:!g.automatic});}
    }
    if(!plan.length)throw Error("Selecciona al menos una corrección.");
    if(plan.some(x=>x.semantic)&&!e("auto-confirm").checked)throw Error("Confirma que los códigos elegidos corresponden a TODOS los soportes de los registros afectados.");
    if(!confirm("Aplicar "+plan.length+" correcciones al borrador local. No se enviará a SISPRO. ¿Continuar?"))return;
    const next=structuredClone(draft);for(const x of plan)write(next,x.path,x.value);parse(pretty(next));
    record(next,"Aplicar solamente · "+plan.length+" campos",plan.some(x=>x.semantic)?"Códigos confirmados por el operador y formatos normalizados":"Normalización de formato sin cambiar el significado");
   }catch(err){status(err.message);}
  };

  async function validate(){
   if(!draft){issues=[];draw();drawAuto();return;}
   const id=++seq,current=draft,cover=val("cover"),pay=val("pay");
   const out=scan(current,cover,pay),file=root.querySelector("#fev-xml")?.files[0];
   if(file){try{const xml=xmlInvoice(await read(file));if(xml.kind==="Invoice"&&xml.id!==current.numFactura)add(out,"/numFactura","Número de factura distinto del XML. Verifica el documento correcto antes de cambiarlo.","Posible rechazo");else if(xml.kind!=="Invoice")add(out,"","NC/ND: la referencia a la factura requiere revisión independiente.");}catch(err){add(out,"","No se pudo revisar XML: "+err.message);}}
   if(id!==seq||draft!==current||!root.isConnected)return;
   issues=out;draw();drawAuto();status(out.length?(out.length>=20000?"Al menos ":"")+out.length+" hallazgos locales. No equivale a la respuesta del MUV.":"Sin hallazgos en estas comprobaciones limitadas. No es validación oficial.");
  }
  function draw(){
   const patient=x=>{const m=x.path.match(/^\/usuarios\/(\d+)(?:\/|$)/);return m?String(draft?.usuarios?.[Number(m[1])]?.numDocumentoIdentificacion??""):"";};
   const needle=e("filter").value.toLowerCase(),filtered=issues.filter(x=>(x.path+" "+x.msg+" "+x.kind+" "+patient(x)).toLowerCase().includes(needle));
   e("issues").innerHTML=filtered.length?'<div style="overflow:auto"><table><thead><tr><th>Hallazgo</th><th>Campo y valor actual</th><th>Códigos posibles</th><th>Acción</th></tr></thead><tbody>'+filtered.slice(0,200).map((x,i)=>{
    let value="";try{value=x.path?JSON.stringify(locate(draft,x.path).value)??"(ausente)":"";}catch{}
    return '<tr><td>'+esc(x.kind+": "+x.msg)+'</td><td>'+esc(x.path)+(patient(x)?'<br>Documento: '+esc(patient(x)):"")+'<br>'+esc(value.slice(0,200))+'</td><td>'+esc(x.choices.join(", ")||"Verificar soporte")+'</td><td>'+(x.path?'<button class="btn" type="button" data-fix-index="'+i+'">Corregir</button>':"Revisar origen")+'</td></tr>';
   }).join("")+'</tbody></table></div>'+note(filtered.length>200?"Se muestran 200 de "+filtered.length+"; utiliza el filtro para localizar otros.":"Hallazgos mostrados: "+filtered.length):note("No hay hallazgos para mostrar con este filtro.");
   e("issues").querySelectorAll("[data-fix-index]").forEach(b=>b.onclick=()=>{const x=filtered[Number(b.dataset.fixIndex)];e("path").value=x.path;try{e("value").value=JSON.stringify(locate(draft,x.path).value)??"";}catch{e("value").value="";}e("confirm").checked=false;const opt=e("options");opt.replaceChildren(new Option("Seleccionar código",""),...x.choices.map(v=>new Option(v,v)));e("options-wrap").hidden=!x.choices.length;(x.choices.length?opt:e("value")).focus();});
   e("history").innerHTML=history.length?'<ol>'+history.slice().reverse().map(h=>'<li>'+esc(h.label+" · "+h.reason)+'</li>').join("")+'</ol>':note("Sin cambios aplicados.");
   e("undo").disabled=!history.length;e("reset").disabled=!loaded;e("download").disabled=!draft||rawInvalid;
  }
  function refresh(){e("raw").value=draft?pretty(draft):original;e("options-wrap").hidden=true;e("auto-apply").disabled=true;e("auto-list").replaceChildren();autoDraft=null;draw();}
  function record(next,label,reason){
   if(history.length>=20)throw Error("Límite de 20 cambios por sesión; descarga y vuelve a cargar el borrador si necesitas continuar.");
   history.push({before:draft,invalid:rawInvalid,raw:e("raw").value,label,reason});draft=next;rawInvalid=false;e("confirm").checked=false;refresh();validate();Workspace.record("Corrección local de RIPS",1);
  }
  function requireConfirm(){const reason=e("reason").value.trim();if(!e("confirm").checked||!reason)throw Error("Confirma los soportes e indica el motivo de corrección.");return reason;}
  async function load(file){
   if(!await permit())return;
   if(loaded&&!confirm("¿Retirar el borrador actual? Descarga primero si quieres conservarlo."))return;
   try{
    const raw=await read(file);if(!root.isConnected)return;
    original=raw;name=file.name;loaded=true;draft=null;history=[];issues=[];rawInvalid=false;++seq;e("work").hidden=false;e("path").value=e("value").value=e("reason").value="";e("confirm").checked=false;
    try{draft=parse(raw);refresh();await validate();}catch(err){rawInvalid=true;refresh();e("raw").value=original;e("raw").closest("details").open=true;status("Revisa el JSON en el editor avanzado: "+err.message);}
   }catch(err){status(err.message);}
  }
  invoiceQueue();
  e("load").onclick=()=>load(e("file").files[0]);
  e("file").onchange=()=>{if(e("file").files[0])load(e("file").files[0]);};
  e("reuse").onclick=()=>load(root.querySelector("#fev-json")?.files[0]);
  e("filter").oninput=draw;
  e("options").onchange=()=>{if(e("options").value)e("value").value=JSON.stringify(e("options").value);e("confirm").checked=false;};
  e("path").oninput=()=>{e("options-wrap").hidden=true;e("confirm").checked=false;};
  e("value").oninput=()=>{e("confirm").checked=false;};
  e("check").onclick=async()=>{if(await permit())await validate();};
  for(const id of ["cover","pay"]){root.querySelector("#fev-"+id).addEventListener("change",()=>{e("auto-apply").disabled=true;if(draft)status("Cambió la cobertura o modalidad de pago. Pulsa Validar borrador para recalcular las propuestas.");});}
  e("apply").onclick=async()=>{
   if(!await permit()||!draft)return;
   try{
    const reason=requireConfirm(),path=e("path").value.trim(),value=JSON.parse(e("value").value),old=locate(draft,path);if(e("raw").value!==pretty(draft))throw Error("Aplica primero los cambios pendientes del editor avanzado.");
    if(old.exists&&eq(old.value,value))throw Error("El valor no cambió.");
    const next=structuredClone(draft);write(next,path,value);parse(pretty(next));record(next,"Campo "+path,reason);
   }catch(err){status(err.message);}
  };
  e("batch").onclick=async()=>{
   if(!await permit()||!draft)return;
   try{
    const reason=requireConfirm(),path=e("path").value.trim(),value=JSON.parse(e("value").value),old=locate(draft,path),selected=issues.find(x=>x.path===path&&x.choices.length);if(e("raw").value!==pretty(draft))throw Error("Aplica primero los cambios pendientes del editor avanzado.");
    if(!selected||!["conceptoRecaudo","tipoUsuario"].includes(old.key))throw Error("La corrección múltiple solo se permite para hallazgos equivalentes de tipo de usuario o recaudo.");
    if(eq(old.value,value))throw Error("El valor no cambió.");
    const paths=[...new Set(issues.filter(x=>x.choices.includes(value)&&x.path.endsWith("/"+old.key)).map(x=>x.path))].filter(p=>{try{const a=locate(draft,p);return a.exists===old.exists&&eq(a.value,old.value);}catch{return false;}});
    if(!paths.includes(path))throw Error("El nuevo código debe estar entre las opciones de la matriz para el campo seleccionado.");
    const preview=paths.slice(0,8).join("\n");
    if(!confirm("Cambiar "+paths.length+" campos "+old.key+" de "+JSON.stringify(old.value)+" a "+JSON.stringify(value)+" únicamente si verificaste TODOS los soportes.\n"+preview+(paths.length>8?"\n…":"")))return;
    const next=structuredClone(draft);for(const p of paths)write(next,p,value);parse(pretty(next));record(next,"Corrección múltiple de "+paths.length+" campos "+old.key,reason);
   }catch(err){status(err.message);}
  };
  e("raw-apply").onclick=async()=>{
   if(!await permit())return;
   try{const reason=requireConfirm(),next=parse(e("raw").value);if(draft&&eq(draft,next))throw Error("No se encontraron cambios.");if(!confirm("Aplicar el contenido completo del editor avanzado al borrador. ¿Revisaste todos los cambios?"))return;record(next,"Edición avanzada",reason);}catch(err){status(err.message);}
  };
  e("undo").onclick=async()=>{if(!await permit()||!history.length)return;const h=history.pop();draft=h.before;rawInvalid=h.invalid;++seq;refresh();if(rawInvalid)e("raw").value=h.raw;await validate();status("Última corrección deshecha. Vuelve a validar si corresponde.");};
  e("reset").onclick=async()=>{if(!await permit()||!loaded||!confirm("¿Descartar todas las correcciones y restaurar el original?"))return;history=[];issues=[];++seq;try{draft=parse(original);rawInvalid=false;}catch{draft=null;rawInvalid=true;}refresh();await validate();};
  e("close").onclick=()=>{if(!loaded||confirm("¿Retirar archivo y borrador?")){++seq;original="";name="";draft=null;loaded=false;history=[];issues=[];rawInvalid=false;e("file").value="";e("work").hidden=true;e("raw").value="";e("path").value=e("value").value=e("reason").value="";e("confirm").checked=false;draw();status("Archivo retirado.");}};
  e("download").onclick=async()=>{
   if(!await permit()||!draft||rawInvalid)return;
   try{
    if(e("raw").value!==pretty(draft))throw Error("Hay cambios sin aplicar en el editor avanzado. Aplícalos o restáuralos antes de descargar.");
    await validate();
    if(!root.isConnected||!draft)return;
    if(issues.length&&!confirm("El borrador aún presenta "+issues.length+" hallazgos locales. ¿Descargar de todos modos para seguir corrigiendo fuera de la página?"))return;
    const url=URL.createObjectURL(new Blob([pretty(draft)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download=(name.replace(/\.json$/i,"")||"rips")+"_corregido.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);Workspace.record("Descarga local de RIPS corregido",1);status("JSON descargado localmente. No enviado a SISPRO.");
   }catch(err){status(err.message);}
  };
 }

 function render(root){
  root.innerHTML=card("Carga de JSON",'<div id="fev-editor"></div>')+card("Prevalidación FEV-RIPS",note("Matriz oficial consultada el 6 de diciembre de 2026. Los archivos se leen localmente en esta pestaña. El resultado NO es una validación oficial del Ministerio ni una radicación.")+'<p><a href="'+source+'" target="_blank" rel="noopener noreferrer">Abrir SISPRO: matriz, manuales y validador oficial</a></p><div class="form-grid">'+field("fev-cover","Cobertura o plan de beneficio",17)+field("fev-pay","Modalidad de pago (XML)",4)+field("fev-user","Tipo de usuario (JSON)",14)+field("fev-revenue","Concepto de recaudo",5)+'<label class="field">Documento del recaudo<select class="input" id="fev-doc"><option>JSON</option><option>XML</option></select></label><label class="field">Código CUPS (si aplica)<input class="input" id="fev-cups" maxlength="20"></label></div><div class="actions"><button type="button" class="btn primary" id="fev-check">Validar combinación</button></div>')+
  card("Cargar FEV XML y RIPS JSON",note("Selecciona la cobertura y modalidad de pago del XML en los campos superiores. Se contrasta el número de factura de una FEV y se revisa el tipo de usuario y el concepto de recaudo de los servicios del JSON cuando están disponibles. NC/ND requieren revisión adicional.")+'<div class="form-grid"><label class="field" data-file-zone>Archivo RIPS JSON<input class="input" type="file" id="fev-json" accept=".json,application/json"></label><label class="field" data-file-zone>Factura electrónica XML<input class="input" type="file" id="fev-xml" accept=".xml,text/xml,application/xml"></label></div><div class="actions"><button type="button" class="btn primary" id="fev-files">Prevalidar archivos</button><button type="button" class="btn" id="fev-clear">Limpiar archivos y resultados</button></div><div id="fev-results" aria-live="polite"></div>')+
  card("Validaciones cruzadas entre documentos (FEV/NC/ND/RIPS)",note("X: combinación permitida; —: combinación no permitida. † Cobertura 01 sujeta a deshabilitación. Consulta las excepciones del micrositio oficial.")+matrixHtml()+note("* Concepto de recaudo 04 exclusivo del XML; la matriz de SISPRO también marca la celda 16/01 con un asterisco, por lo que requiere verificación. ** No aplica a grupos 8902 y 8903. *** No aplica a régimen subsidiado."))+
  card("Envío y radicación",note("Flujo oficial: obtener XML y JSON, validar mediante el MUV y obtener el CUV real, luego radicar ante EPS SURA con sus soportes. Esta página no está conectada al MUV: no envía, no obtiene CUV ni radica automáticamente. Utiliza el validador autorizado y registra el número de radicado en el módulo existente.")+'<div class="actions"><a class="btn" href="'+source+'" target="_blank" rel="noopener noreferrer">Consultar MUV oficial</a><a class="btn" href="#radicacion">Ir a Radicación</a></div>');
  // Mantener todos los controles y archivos montados al cambiar de pestaña.
  const panels=[...root.querySelectorAll(":scope > section")];
  const groups=[
   ["carga","Carga y corrección",[panels[0]]],
   ["validacion","Validación FEV-RIPS",[panels[1],panels[2]]],
   ["matriz","Tablas SISPRO",[panels[3]]],
   ["envio","Envío y radicación",[panels[4]]]
  ];
  const tabs=document.createElement("div");tabs.className="workspace-tabs";tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","RIPS y SISPRO");root.prepend(tabs);
  const views=[];
  for(const [id,label,items] of groups){
   const b=document.createElement("button");b.type="button";b.id="fev-tab-"+id;b.textContent=label;b.setAttribute("role","tab");b.setAttribute("aria-controls","fev-view-"+id);tabs.append(b);
   const p=document.createElement("div");p.id="fev-view-"+id;p.className="workspace-tabpanel";p.setAttribute("role","tabpanel");p.setAttribute("aria-labelledby",b.id);root.append(p);for(const item of items)if(item)p.append(item);
   views.push({b,p});
  }
  function choose(i,focus=false){views.forEach(({b,p},j)=>{const selected=i===j;b.setAttribute("aria-selected",String(selected));b.tabIndex=selected?0:-1;p.hidden=!selected;});if(focus)views[i].b.focus();}
  views.forEach(({b},i)=>{b.onclick=()=>choose(i);b.onkeydown=e=>{let next;if(e.key==="ArrowRight")next=(i+1)%views.length;else if(e.key==="ArrowLeft")next=(i+views.length-1)%views.length;else if(e.key==="Home")next=0;else if(e.key==="End")next=views.length-1;else return;e.preventDefault();choose(next,true);};});
  choose(Portal.canExport?0:1);

  correctionEditor(root);
  const q=id=>root.querySelector("#fev-"+id),v=id=>q(id).value;
  q("check").onclick=async()=>{if(!await permitted(root))return;show(root,check(v("cover"),v("pay"),v("user"),v("revenue"),v("doc"),v("cups")),"Solo se revisa la combinación seleccionada. No equivale al CUV.");Workspace.record("Prevalidación de combinación FEV-RIPS");};
  q("files").onclick=async()=>{
   if(!await permitted(root))return;
   const button=q("files");button.disabled=true;
   try{
    const [jraw,xraw]=await Promise.all([read(q("json").files[0]),read(q("xml").files[0])]);
    if(!root.isConnected)return;
    const data=JSON.parse(jraw),xml=xmlInvoice(xraw),issues=[];
    if(!data||!Array.isArray(data.usuarios)||!data.usuarios.length)throw Error("JSON sin arreglo de usuarios con registros. No se ha validado su esquema completo.");
    const add=(status,msg)=>issues.push({status,msg});
    if(xml.kind==="Invoice"){
     if(!xml.id||typeof data.numFactura!=="string"||!data.numFactura.trim())add("Revisar","Falta número de factura en el XML o JSON.");
     else if(xml.id!==data.numFactura.trim())add("Rechazo previsto","El número de factura no coincide en XML y JSON.");
    }else add("Revisar","NC/ND: verificar referencia a factura y tipo de nota con el MUV.");
    let count=0;
    for(const [i,u] of data.usuarios.entries()){
     if(!u||typeof u!=="object"){add("Revisar","Usuario "+(i+1)+": estructura inválida.");continue;}
     const arrays=Object.values(u.servicios||{}).filter(Array.isArray);
     let records=0;
     for(const arr of arrays)for(const item of arr){
      records++;count++;
      const results=check(v("cover"),v("pay"),u.tipoUsuario,item?.conceptoRecaudo,"JSON",item?.codConsulta||item?.codProcedimiento||"");
      for(const result of results)issues.push({status:result.status,msg:"Usuario "+(i+1)+", servicio "+records+": "+result.msg});
     }
     if(!records){
      add("Revisar","Usuario "+(i+1)+": no se encontraron servicios para revisar.");
      for(const result of check(v("cover"),v("pay"),u.tipoUsuario,null,"JSON",""))issues.push({status:result.status,msg:"Usuario "+(i+1)+": "+result.msg});
     }
    }
    show(root,issues,data.usuarios.length+" usuarios y "+count+" servicios revisados. No se valida el esquema íntegro ni la firma del XML. Los códigos de cobertura y modalidad son los seleccionados manualmente.");
    Workspace.record("Prevalidación local FEV-RIPS",count);
   }catch(err){if(root.isConnected)show(root,[{status:"Revisar",msg:err instanceof SyntaxError?"JSON inválido.":err.message}],"No se completó la revisión.");}finally{button.disabled=false;}
  };
  q("clear").onclick=()=>{q("json").value="";q("xml").value="";q("results").replaceChildren();};
 }
 return {render,check};
})();
