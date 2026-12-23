"use strict";
const TablaDinamica=(()=>{
  const number=new Intl.NumberFormat("es-CO",{maximumFractionDigits:2});
  const money=cents=>"$"+number.format(cents/100);
  const label=month=>month.charAt(0)+month.slice(1).toLowerCase();
  const access=()=>Portal.crossAllowed&&Portal.canExport;
  const plural=n=>n===1?"1 tabla":n+" tablas";
  function summary(result,index){
    let count=0,cents=0;
    const amounts=result.tables.some(t=>t.hasValue);
    const lines=result.tables.map(t=>{
      const entry=t.total[index];
      count+=entry.count||0;
      cents+=entry.cents||0;
      return `<tr><th scope="row">${esc(t.label)}<small>${esc(t.source)}</small></th>
        <td>${number.format(entry.count||0)}</td>${amounts?"<td>"+(t.hasValue?money(entry.cents||0):"—")+"</td>":""}</tr>`;
    }).join("");
    const total=result.tables.every(t=>t.hasValue)?money(cents):"—";
    return `<table class="td-summary"><thead><tr><th scope="col">Plan y hoja de origen</th><th scope="col">Cantidad</th>${amounts?"<th scope='col'>Valor bruto</th>":""}</tr></thead>
      <tbody>${lines}</tbody><tfoot><tr><th scope="row">Total general</th><td>${number.format(count)}</td>${amounts?"<td>"+total+"</td>":""}</tr></tfoot></table>`;
  }
  function render(host){
    if(!access())return;
    host.innerHTML=`<section class="hero"><div class="hero-copy"><h1>Tabla dinámica</h1>
      <p>Elige el consolidado, revisa las hojas de origen y descarga una copia del Excel actualizado.</p></div></section>
      <div id="td-module">
        <section class="section panel td-card">
          <div id="td-pick">
            <h2>Consolidado de especialistas</h2>
            <p>Selecciona el libro completo con las tablas dinámicas y los datos acumulados hasta el último mes.</p>
            <label class="upload-zone" data-file-zone>${ic("upload")}<strong>Seleccionar archivo de Excel</strong>
              <span>También puedes arrastrarlo aquí</span><small>.xlsx · Hasta 30 MB</small>
              <input id="td-file" type="file" class="upload-native" accept=".xlsx" aria-label="Seleccionar archivo de Excel">
            </label>
          </div>
          <div id="td-selected" hidden>
            <span class="td-emblem">${ic("sheet")}</span><div><strong id="td-name"></strong><span id="td-period"></span></div>
            <button type="button" id="td-again" class="btn">Cambiar archivo</button>
          </div>
          <p class="td-info">${ic("lock")}<span>El libro se procesa en este dispositivo. El archivo original se conserva sin cambios.</span></p>
        </section>
        <section class="section panel td-card" id="td-config" hidden>
          <fieldset id="td-controls">
            <div class="td-heading">
              <h2><label for="td-target">Consolidado a actualizar</label></h2>
              <select id="td-target" class="input"></select>
            </div>
            <div id="td-mapping" hidden>
              <p id="td-hint"></p>
              <div class="td-links">
                <div class="td-map-row td-columns">
                  <label class="td-check"><input type="checkbox" id="td-all">Todas las tablas</label>
                  <span>Hoja con datos actualizados</span>
                </div>
                <div id="td-rows"></div>
              </div>
              <label class="td-check td-warning" id="td-warning" hidden>
                <input type="checkbox" id="td-confirm">Confirmo que quiero usar datos de otro año en este consolidado.
              </label>
              <div class="td-footer">
                <span id="td-selection" aria-live="polite"></span>
                <button type="button" class="btn primary" id="td-update">Actualizar tablas</button>
              </div>
            </div>
          </fieldset>
        </section>
        <div id="td-status" role="status" aria-live="polite"></div>
        <div id="td-error" role="alert"></div>
        <section class="section panel td-card" id="td-result" hidden>
          <div class="td-heading"><h2 id="td-heading"></h2>
            <label>Ver período<select class="input" id="td-month"></select></label>
          </div>
          <div id="td-values" aria-live="polite"></div>
          <div id="td-notes"></div>
          <div class="td-footer">
            <button type="button" class="btn" id="td-back">Cambiar selección</button>
            <button type="button" class="btn primary" id="td-download">${ic("download")}Descargar Excel actualizado</button>
          </div>
          <p class="td-info">La copia incluye todas las hojas y todos los meses del libro.</p>
        </section>
        <details class="work-fold td-details"><summary>Consultas incluidas en Particular</summary>
          <p>Solo se cuentan estas nueve consultas. Los demás servicios se conservan en la hoja de origen.</p>
          <ul>${Consolidado.specialties.map(s=>"<li>"+esc(s)+"</li>").join("")}</ul>
        </details>
      </div>`;
    const root=host.querySelector("#td-module");
    const el=id=>root.querySelector("#td-"+id);
    const input=el("file"),status=el("status"),error=el("error"),month=el("month"),download=el("download");
    const target=el("target"),update=el("update"),all=el("all"),confirm=el("confirm");
    const current=()=>root.isConnected&&location.hash==="#tabla-dinamica"&&access();
    let result=null,book=null,catalog=null,group=null,rows=[],busy=false;
    const clearError=()=>{error.textContent="";};
    function indicate(value){
      busy=value;
      input.disabled=el("controls").disabled=el("again").disabled=value;
      if(value){root.setAttribute("aria-busy","true");clearError();status.textContent="Validando permisos…";}
      else{root.removeAttribute("aria-busy");status.textContent="";}
    }
    function failure(e){
      if(current())error.textContent=e instanceof TypeError?"No se pudo leer el libro. Verifica la estructura de las hojas y sus tablas dinámicas.":e.message;
    }
    const selected=()=>rows.filter(r=>r.check.checked);
    function selection(){
      return {target:target.value,allowOtherYear:confirm.checked,
        sources:selected().map(r=>({id:r.table.id,sheet:r.source.value}))};
    }
    function sync(reset=true){
      clearError();
      if(reset)confirm.checked=false;
      const picked=selected(),n=picked.length;
      for(const {check,source} of rows)source.disabled=!check.checked;
      all.checked=n===rows.length&&n>0;all.indeterminate=n>0&&!all.checked;
      const mismatch=group?.year&&picked.some(({source})=>{
        const y=Consolidado.yearOf(source.value);
        return y&&y!==group.year;
      });
      el("warning").hidden=!mismatch;
      el("selection").textContent=n?"Solo se actualizará lo marcado en "+group.name+".":"Selecciona al menos una tabla.";
      update.textContent=n?"Actualizar "+plural(n):"Actualizar tablas";
      update.disabled=!n||!!(mismatch&&!confirm.checked);
    }
    function configure(){
      if(!current()||busy||!catalog)return;
      group=catalog.targets.find(t=>t.name===target.value);
      rows=[];clearError();el("mapping").hidden=!group;
      if(!group){el("rows").innerHTML="";return;}
      el("hint").textContent="Marca las tablas que quieres actualizar y revisa la hoja sugerida para cada una."+
        (group.tables.every(t=>!t.hasValue)?" Este consolidado solo muestra cantidades.":"");
      const sheets=[["","Selecciona una hoja"],...catalog.sheets.map(n=>[n,n])];
      el("rows").innerHTML=group.tables.map((t,i)=>`<div class="td-map-row">
        <label class="td-check"><input id="td-use-${i}" type="checkbox" checked>
          <span>${esc(t.label)}<small>${esc(t.id)}</small></span></label>
        <select id="td-source-${i}" class="input" aria-label="Hoja de origen de ${esc(t.label)}">${options(sheets,t.sheet)}</select>
      </div>`).join("");
      rows=group.tables.map((table,i)=>{
        const check=el("use-"+i),source=el("source-"+i);
        check.checked=true;source.value=table.sheet;
        check.onchange=source.onchange=()=>sync();
        return {check,source,table};
      });
      sync();
    }
    target.onchange=configure;
    all.onchange=()=>{rows.forEach(r=>{r.check.checked=all.checked;});sync();};
    confirm.onchange=()=>sync(false);
    el("again").onclick=()=>{if(current()&&!busy){render(host);host.querySelector("#td-file").focus();}};
    month.onchange=()=>{if(current()&&result)el("values").innerHTML=summary(result,Number(month.value));};
    function showConfig(){
      result=null;clearError();
      const n=catalog.targets.length;
      el("period").textContent=n===1?"1 consolidado disponible":n+" consolidados disponibles";
      el("config").hidden=false;el("result").hidden=true;
      el("values").innerHTML=el("notes").innerHTML="";
      target.focus();
    }
    el("back").onclick=()=>{if(current()&&!download.disabled)showConfig();};
    input.onchange=async()=>{
      const file=input.files[0];
      if(!file||busy||!current())return;
      indicate(true);
      try{
        if(!await Portal.authorize("cruce")||!current())return;
        status.textContent="Buscando los consolidados del libro…";
        const data=await Consolidado.inspect(file);
        if(!current())return;
        book=file;catalog=data;input.value="";
        el("pick").hidden=true;el("selected").hidden=false;el("name").textContent=file.name;
        const initial=data.targets.length===1?data.targets[0].name:"";
        target.innerHTML=options([["","Selecciona el consolidado"],...data.targets.map(t=>[t.name,t.name])],initial);
        target.value=initial;
      }catch(e){failure(e);}
      finally{input.value="";indicate(false);}
      if(current()&&book){configure();showConfig();}
    };
    update.onclick=async()=>{
      if(!book||!current()||busy||update.disabled)return;
      const config=selection();
      indicate(true);
      try{
        Consolidado.validateSelection(catalog,config);
        if(!await Portal.authorize("cruce")||!current())return;
        const data=await Consolidado.update(book,config,message=>{if(current())status.textContent=message;});
        if(!current())return;
        result=data;
        const n=data.tables.length;
        el("heading").textContent=data.target;
        el("period").textContent=plural(n)+(n===1?" actualizada":" actualizadas")+" · Hasta "+Consolidado.months[data.last].toLowerCase()+(data.year?" de "+data.year:"");
        month.innerHTML=options([...Consolidado.months.slice(0,data.last+1).map((m,i)=>[i,label(m)]),[12,"Acumulado"]],data.last);
        month.value=String(data.last);month.onchange();
        const notes=[];
        for(const t of data.tables){
          if(t.withoutOrder)notes.push(t.label+" · "+number.format(t.withoutOrder)+(t.withoutOrder===1?" fila sin orden.":" filas sin orden.")+
            (t.hasValue?" Se suma el valor sin aumentar la cantidad.":" Se excluyen del conteo."));
          if(t.amountsMissing)notes.push(t.label+" · "+number.format(t.amountsMissing)+" "+(t.amountsMissing===1?"fila sin valor bruto.":"filas sin valor bruto."));
        }
        el("notes").innerHTML=notes.length?`<details class="td-note"><summary>Observaciones del año</summary>${notes.map(s=>"<p>"+esc(s)+"</p>").join("")}</details>`:"";
        el("config").hidden=true;el("result").hidden=false;
        month.focus();
        Workspace.record("Herramienta de Excel · Tabla dinámica",n);
      }catch(e){failure(e);}
      finally{indicate(false);}
    };
    download.onclick=async()=>{
      if(!result||!current()||download.disabled)return;
      download.disabled=true;
      try{
        if(!await Portal.authorize("exportacion")||!current())return;
        const period=label(Consolidado.months[result.last]);
        const suffix=result.year||result.target.replace(/[^a-z0-9_-]+/gi,"_");
        Gestion.download(result.blob,"Consolidado_Especialistas_"+suffix+"_"+period+".xlsx");
        Workspace.record("Exportación de tablas dinámicas",result.tables.length);
      }catch{if(current())notify("No se pudo descargar la copia. Vuelve a intentarlo.");}
      finally{download.disabled=false;}
    };
  }
  return {render};
})();
