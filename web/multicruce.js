"use strict";
const reconcileMany=function reconcileMany(sources, mode, compare, progress, clean){
  if(sources.length<2||sources.length>8)throw Error("Carga entre dos y ocho bases.");
  const byKey=new Map(), groups=[];
  for(let s=0;s<sources.length;s++){
    const {base,key,extra,field}=sources[s];
    const allFields=[field,...(sources[s].more||[])], fields=allFields.filter(x=>x!==null&&x!==undefined), firstFields=[sources[0].field,...(sources[0].more||[])].filter(x=>x!==null&&x!==undefined);
    if(allFields.slice(0,fields.length).some(x=>x===null||x===undefined))throw Error("Selecciona los campos en orden, sin dejar campos intermedios vacíos.");
    if(fields.length!==firstFields.length||new Set(fields).size!==fields.length||fields.some(x=>!Number.isInteger(x)||x<0||x>=base?.headers.length))throw Error("Selecciona el mismo número de campos distintos en todas las bases.");
    if(!base||!Number.isInteger(key)||key<0||key>=base.headers.length)throw Error("Selecciona una clave válida en cada base.");
    if(extra!==null&&(!Number.isInteger(extra)||extra<0||extra>=base.headers.length||extra===key))throw Error("Selecciona una segunda clave diferente.");
    if(field!==null&&(!Number.isInteger(field)||field<0||field>=base.headers.length))throw Error("Selecciona un campo válido.");
    if((extra===null)!==(sources[0].extra===null))throw Error("Configura la segunda clave y el campo en todas las bases, o en ninguna.");
    for(const row of base.rows){
      progress?.();
      const first=String(row.v[key]??"").trim();
      const parts=[clean?first.replace(/[^\p{L}\p{N}]/gu,""):first,...(extra===null?[]:[String(row.v[extra]??"").trim()])];
      const missing=parts.some(x=>!x),id=JSON.stringify(parts);
      let g=missing?null:byKey.get(id);
      if(!g){g={parts,missing,rows:Array.from({length:sources.length},()=>[])};groups.push(g);if(!missing)byKey.set(id,g);}
      g.rows[s].push(row);
    }
  }
  for(const g of groups){
    const present=g.rows.map((r,i)=>r.length?i:-1).filter(i=>i>=0);
    g.present=present.length;g.status=g.missing?"Sin clave":g.rows.some(r=>r.length>1)?"Clave repetida":present.length===sources.length?"En todas":"En algunas";
    g.check="No aplica";
    const selected=s=>[s.field,...(s.more||[])].filter(x=>x!==null&&x!==undefined);
    g.checks=[];
    if(!g.missing&&!g.rows.some(r=>r.length>1)&&present.length>1&&selected(sources[0]).length){
      const first=present[0],a=g.rows[first][0];
      g.checks=selected(sources[first]).map((f,j)=>{const checks=present.slice(1).map(i=>{const b=g.rows[i][0],h=selected(sources[i])[j];return compare(a.v[f],b.v[h],Array.isArray(mode)?mode[j]:mode,a.numeric?.[f],b.numeric?.[h]);});return checks.includes("different")?"Diferente":checks.every(c=>c==="equal")?"Coincide":"Por revisar";});
      g.check=g.checks.includes("Diferente")?"Diferente":g.checks.every(c=>c==="Coincide")?"Coincide":"Por revisar";
    }
  }
  return groups;
};
if(typeof module!=="undefined"&&module.exports)module.exports=reconcileMany;
const Multi=(()=>{
 let clean=false,slots=[{},{}], result=null, active=null, page=0, mode=["exact","exact","exact","exact","exact"], filter="all", search="", revision=0;
 const invalidate=()=>{result=null;page=0;revision++;};
 function render(root){
  active=root;
  root.innerHTML='<section class="section panel form-card"><h2>Bases de datos</h2><p class="body-copy">Carga de 2 a 8 bases independientes. Selecciona la hoja, los encabezados y las columnas de identificación. Los originales se conservan en el archivo privado cuando está habilitado. La configuración de trabajo es temporal.</p>'+uploadZone("multi-upload","Seleccionar archivos",true)+'<div id="multi-files"></div><div id="multi-slots"></div><div class="actions"><button type="button" class="btn" id="multi-add">Añadir Base</button><button type="button" class="btn" id="multi-clear">Vaciar cruce</button></div><div class="form-grid">'+mode.map((v,j)=>'<label class="field">Comparación del campo '+(j+1)+'<select data-m-mode="'+j+'">'+options(Object.entries(E.modeLabels),v)+'</select></label>').join("")+'</div><div class="actions"><button type="button" class="btn primary" id="multi-run">Ejecutar cruce</button></div><p id="multi-msg" role="status"></p></section><section class="section" id="multi-result"></section>';
  const get=id=>root.querySelector("#"+id), list=get("multi-slots");
  async function loadSlot(next,file){try{next.book=await F.openFile(file);next.sheet=0;next.header=1;next.sep="";}catch(e){next.error=e.message;}finally{next.loading=false;}}
  const receive=async files=>{
   if(!files.length)return;
   const available=8-slots.filter(s=>s.name).length;
   if(files.length>available){notify("Solo puedes cargar hasta ocho bases. Retira alguna antes de continuar.");return;}
   invalidate();const jobs=[];
   for(const file of files){let i=slots.findIndex(s=>!s.name);if(i<0)i=slots.length;const next={name:file.name,loading:true,loadedAt:Date.now()};slots[i]=next;jobs.push([next,file]);}
   render(root);for(const [next,file] of jobs){await loadSlot(next,file);if(active===root&&root.isConnected)render(root);}
  };
  get("multi-upload").onchange=e=>receive(Array.from(e.target.files));Archive.mount(root,file=>receive([file]));
  get("multi-files").innerHTML='<div class="upload-panel panel"><div class="section-heading"><h2>Archivos cargados</h2><small>'+slots.filter(s=>s.book||s.base).length+' de 8 posibles</small></div><div class="tbl-wrap upload-table"><table class="tbl"><thead><tr><th>Base</th><th>Archivo</th><th>Fecha de carga</th><th>Registros</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+slots.map((s,i)=>'<tr><td>Base '+(i+1)+'</td><td class="file-name-cell"><strong>'+esc(s.name||"Sin archivo")+'</strong></td><td>'+fileDate(s.loadedAt)+'</td><td>'+(s.base?s.base.rows.length.toLocaleString("es-CO"):"—")+'</td><td>'+fileBadge(s.error?"Error":s.loading?"Leyendo":s.base?"Preparado":s.book?"Pendiente":"Sin archivo",!!s.base)+'</td><td><button type="button" class="icon-btn" data-m-go="'+i+'" title="Configurar archivo" aria-label="Configurar archivo">'+ic("settings")+'</button></td></tr>').join("")+'</tbody></table></div></div>';
  for(const button of get("multi-files").querySelectorAll("[data-m-go]"))button.onclick=()=>root.querySelector("#multi-slot-"+button.dataset.mGo)?.scrollIntoView({behavior:"smooth",block:"start"});
  slots.forEach((slot,i)=>{
   const card=document.createElement("section");card.className="section panel inset";card.id="multi-slot-"+i;card.innerHTML='<div class="section-heading"><h3>Base '+(i+1)+'</h3><button type="button" class="btn" data-m-remove>Retirar</button></div>'+'<label class="file-replace">'+ic("upload")+' '+esc(slot.name?"Cambiar archivo":"Seleccionar archivo")+'<input class="upload-native" type="file" accept=".xlsx,.csv,.tsv,.txt" data-m-file aria-label="Seleccionar archivo de esta base"></label>'+'<p class="body-copy">'+esc(slot.name||"Sin archivo")+'</p>';
   list.append(card);
   const q=s=>card.querySelector(s);
   q("[data-m-remove]").disabled=!slot.name&&slots.length<=2;
   q("[data-m-remove]").onclick=()=>{if(slot.name&&!confirm("¿Retirar este archivo?"))return;if(slots.length<=2)slots[i]={};else slots.splice(i,1);invalidate();render(root);};
   q("[data-m-file]").onchange=async ev=>{
    const file=ev.target.files[0];if(!file)return;
    invalidate();const next={name:file.name,loading:true,loadedAt:Date.now()};slots[i]=next;render(root);
    try{next.book=await F.openFile(file);next.sheet=0;next.header=1;next.sep="";}catch(e){next.error=e.message;}finally{next.loading=false;if(active===root&&root.isConnected&&slots.includes(next))render(root);}
   };
   if(slot.loading){card.insertAdjacentHTML("beforeend",'<p role="status">Leyendo archivo…</p>');return;}
   if(slot.error)card.insertAdjacentHTML("beforeend",'<p class="note error">'+esc(slot.error)+'</p>');
   if(slot.book){
   card.insertAdjacentHTML("beforeend",'<div class="form-grid">'+(slot.book.type==="xlsx"?'<label class="field">Hoja<select data-m-sheet>'+options(slot.book.sheets.map((s,j)=>[j,s]),slot.sheet)+'</select></label>':'<label class="field">Separador<select data-m-sep>'+options([["","Automático"],[";","Punto y coma"],[",","Coma"],["\t","Tabulación"],["|","Barra vertical"]],slot.sep)+'</select></label>')+'<label class="field">Fila de encabezados<input type="number" min="1" step="1" class="input" data-m-header value="'+esc(slot.header)+'"></label></div><button type="button" class="btn" data-m-use>Usar esta base</button>');
   const changed=()=>{slot.sheet=Number(q("[data-m-sheet]")?.value||0);slot.sep=q("[data-m-sep]")?.value||"";slot.header=Number(q("[data-m-header]").value);slot.base=null;slot.error="";invalidate();render(root);};
   for(const input of card.querySelectorAll("[data-m-sheet],[data-m-sep],[data-m-header]"))input.onchange=changed;
   q("[data-m-use]").onclick=async()=>{
    const rev=++revision;const button=q("[data-m-use]");button.disabled=true;result=null;
    try{const matrix=await slot.book.sheet(slot.sheet,slot.sep);if(revision!==rev||slots[i]!==slot)return;slot.base=E.makeBase(matrix,slot.name,slot.header,slot.book.sheets[slot.sheet]||"");slot.key=Math.max(0,slot.base.headers.findIndex(h=>E.family(h)==="#0"));slot.extra=null;slot.field=null;slot.more=[];slot.error="";}
    catch(e){slot.error=e.message;}finally{if(active===root&&root.isConnected&&slots.includes(slot))render(root);}
   };
   }
   if(!slot.base)return;
   card.insertAdjacentHTML("beforeend",'<p class="note">'+slot.base.rows.length.toLocaleString("es-CO")+' registros cargados.</p><div class="form-grid"><label class="field">Clave principal<select data-m-key>'+cols(slot.base,slot.key)+'</select></label><label class="field">Segunda clave (opcional)<select data-m-extra>'+options([["","Ninguna"],...slot.base.headers.map((h,j)=>[j,h])],slot.extra??"")+'</select></label><label class="field">Campo a comparar (opcional)<select data-m-field>'+options([["","Solo presencia"],...slot.base.headers.map((h,j)=>[j,h])],slot.field??"")+'</select></label></div>');
   card.insertAdjacentHTML("beforeend",'<div class="form-grid">'+[0,1,2,3].map(j=>'<label class="field">Campo adicional '+(j+2)+'<select data-m-more="'+j+'">'+options([["","Ninguno"],...slot.base.headers.map((h,k)=>[k,h])],slot.more?.[j]??"")+'</select></label>').join("")+'</div>');
   for(const sel of card.querySelectorAll("[data-m-more]"))sel.onchange=e=>{slot.more=slot.more||[];slot.more[Number(sel.dataset.mMore)]=e.target.value===""?null:Number(e.target.value);invalidate();draw(root);};
   for(const [attr,k] of [["key","key"],["extra","extra"],["field","field"]])q("[data-m-"+attr+"]").onchange=e=>{slot[k]=e.target.value===""?null:Number(e.target.value);invalidate();draw(root);};
  });
  if(slots.every(s=>s.base))Datos.configTools(get("multi-slots"),slots.map(s=>s.base),()=>({mode,clean,cols:slots.map(({key,extra,field,more})=>({key,extra,field,more}))}),v=>{if(!v.cols||v.cols.length!==slots.length)throw Error("Configuración incompatible.");v.cols.forEach((x,i)=>{for(const k of ["key","extra","field","more"])slots[i][k]=x[k];});mode=v.mode;clean=!!v.clean;invalidate();render(root);},clean,v=>{clean=v;invalidate();draw(root);});
  get("multi-add").disabled=slots.length>=8;
  get("multi-add").onclick=()=>{slots.push({});invalidate();render(root);root.querySelector("#multi-slot-"+(slots.length-1))?.scrollIntoView({block:"center"});};
  get("multi-clear").onclick=()=>{if(slots.some(s=>s.name)&&!confirm("¿Vaciar todas las bases del cruce?"))return;slots=[{},{}];invalidate();const done=clearAll;clearAll=null;done();};
  for(const sel of root.querySelectorAll("[data-m-mode]"))sel.onchange=e=>{mode[Number(sel.dataset.mMode)]=e.target.value;invalidate();draw(root);};
  get("multi-run").onclick=async()=>{const rev=revision;if(!await Portal.authorize("cruce")||revision!==rev||!root.isConnected)return;try{if(slots.some(s=>!s.base))throw Error("Carga y confirma cada base antes de ejecutar el cruce.");const value=await Datos.calculate("many",slots,{mode,clean});if(revision!==rev||!root.isConnected)return;result=value;if(typeof Workspace!=="undefined")Workspace.record("Cruce de bases",result.length);page=0;filter="all";search="";get("multi-msg").textContent="Cruce completado.";draw(root);}catch(e){result=null;get("multi-msg").textContent=e.message;draw(root);}};
  draw(root);
 }
 function draw(root){
  const out=root.querySelector("#multi-result");if(!out)return;
  if(!result){out.innerHTML='<p class="panel empty">Configura los archivos y ejecuta el cruce.</p>';return;}
  const items=result.filter(g=>(filter==="all"||g.status===filter||g.check===filter)&&(!search||E.fold(g.parts.join(" ")).includes(E.fold(search))));
  const selected=s=>[s.field,...(s.more||[])].filter(x=>x!==null&&x!==undefined);
  const headers=["Clave",...slots.flatMap((s,i)=>["Base "+(i+1)+" · "+s.name,...selected(s).map(f=>"B"+(i+1)+" · "+s.base.headers[f])]),"Presencia","Comparación",...selected(slots[0]).map((_,j)=>"Verificación "+(j+1))];
  const row=g=>[g.parts.join(" / "),...g.rows.flatMap((r,i)=>[r.length?String(r.length):"Ausente",...selected(slots[i]).map(f=>r.length===1?String(r[0].v[f]??""):r.length?"Clave repetida":"")]),g.status,g.check,...selected(slots[0]).map((_,j)=>g.checks[j]||"No aplica")];
  out.innerHTML='<div class="section-heading"><h2>'+items.length.toLocaleString("es-CO")+' claves</h2><div class="actions">'+(Portal.canExport?'<button class="btn" id="multi-csv">Exportar CSV</button><button class="btn" id="multi-xlsx">Exportar Excel</button>':'')+'</div></div><div class="panel"><div class="table-tools"><input id="multi-search" class="input" placeholder="Buscar por clave" value="'+esc(search)+'"><select id="multi-filter">'+options([["all","Todos"],["En todas","En todas"],["En algunas","En algunas"],["Clave repetida","Clave repetida"],["Sin clave","Sin clave"],["Diferente","Con diferencias"],["Coincide","Coincide"],["Por revisar","Por revisar"]],filter)+'</select></div>'+table(headers,items.slice(page*20,page*20+20).map(row))+'<div class="page-bar"><span>'+Math.min(page*20+1,items.length)+'–'+Math.min((page+1)*20,items.length)+' de '+items.length+'</span><div class="actions"><button class="btn" id="multi-prev">Anterior</button><button class="btn" id="multi-next">Siguiente</button></div></div></div>';
  const q=id=>out.querySelector("#"+id);
  q("multi-search").onchange=e=>{search=e.target.value;page=0;draw(root);};
  q("multi-filter").onchange=e=>{filter=e.target.value;page=0;draw(root);};
  q("multi-prev").disabled=page===0;q("multi-next").disabled=(page+1)*20>=items.length;
  q("multi-prev").onclick=()=>{page--;draw(root);};q("multi-next").onclick=()=>{page++;draw(root);};
  const pick=Portal.canExport?Datos.picker(out,headers):null;
  for(const ext of ["csv","xlsx"]){const button=q("multi-"+ext);if(button)button.onclick=async()=>{const rev=revision;if(!await Portal.authorize("exportacion")||!root.isConnected||rev!==revision)return;try{const rows=pick([headers,...items.map(row)]),blob=ext==="csv"?F.csvReport(rows):F.xlsxReport(rows),url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download="Cruce_de_bases."+ext;link.click();Workspace.record("Exportación",items.length);setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(e){notify(e.message);}};}
 }
 let clearAll=null;
 function expand(bases,cfg,done){
  if((cfg.keys.length>2||cfg.fields.length>5)&&!confirm("Al añadir bases se conservan las primeras dos claves y los primeros cinco campos. ¿Continuar?"))return;
  clean=!!cfg.clean;clearAll=done;
  slots=bases.map((base,i)=>{
   if(!base)return {};
   const side=i?"b":"a";
   return {name:base.name,base,loadedAt:base.loadedAt,key:cfg.keys[0]?.[side]??0,extra:cfg.keys[1]?.[side]??null,field:cfg.fields[0]?.[side]??null,more:cfg.fields.slice(1,5).map(f=>f[side])};
  });
  mode=Array.from({length:5},(_,j)=>cfg.fields[j]?.mode||"exact");
  slots.push({});invalidate();render(document.querySelector("#work"));
  document.querySelector("#multi-slot-2")?.scrollIntoView({block:"center"});
 }
 return {render,expand,expanded:()=>!!clearAll};
})();
