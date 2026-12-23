"use strict";
const TablaDinamica=(()=>{
  const number=new Intl.NumberFormat("es-CO",{maximumFractionDigits:2});
  const money=cents=>"$"+number.format(cents/100);
  const label=month=>month.charAt(0)+month.slice(1).toLowerCase();
  const access=()=>Portal.crossAllowed&&Portal.canExport;
  function summary(result,index){
    let count=0,cents=0;
    const lines=result.tables.map(t=>{
      const entry=t.total[index];
      count+=entry.count||0;
      cents+=entry.cents||0;
      return `<tr><th scope="row">${esc(t.label)}</th><td>${number.format(entry.count||0)}</td><td>${money(entry.cents||0)}</td></tr>`;
    }).join("");
    return `<table class="td-summary"><thead><tr><th scope="col">Plan</th><th scope="col">Cantidad</th><th scope="col">Valor bruto</th></tr></thead>
      <tbody>${lines}</tbody><tfoot><tr><th scope="row">Total general</th><td>${number.format(count)}</td><td>${money(cents)}</td></tr></tfoot></table>`;
  }
  function render(host){
    if(!access())return;
    host.innerHTML=`<section class="hero"><div class="hero-copy"><h1>Tabla dinámica</h1>
      <p>Actualiza el consolidado de especialistas de 2026 y descarga una copia del libro completo.</p></div></section>
      <div id="td-module">
        <section class="section panel td-card">
          <div id="td-pick">
            <h2>Consolidado de especialistas</h2>
            <p>Selecciona el Excel que contiene las cuatro tablas dinámicas y las hojas actualizadas de Particular, Póliza, PAC y Unisalud.</p>
            <label class="upload-zone" data-file-zone>${ic("upload")}<strong>Seleccionar archivo de Excel</strong>
              <span>También puedes arrastrarlo aquí</span><small>.xlsx · Hasta 30 MB</small>
              <input id="td-file" type="file" class="upload-native" accept=".xlsx" aria-label="Seleccionar archivo de Excel">
            </label>
          </div>
          <div id="td-selected" hidden>
            <span class="td-emblem">${ic("sheet")}</span><div><strong id="td-name"></strong><span id="td-period"></span></div>
            <button type="button" id="td-again" class="btn">Cambiar archivo</button>
          </div>
          <div id="td-status" role="status" aria-live="polite"></div>
          <div id="td-error" role="alert"></div>
          <p class="td-info">${ic("lock")}<span>El archivo se procesa en este dispositivo. El original y el consolidado de 2025 se conservan sin cambios.</span></p>
        </section>
        <section class="section panel td-card" id="td-result" hidden>
          <div class="td-heading"><h2>Consolidado 2026</h2>
            <label>Ver período<select class="input" id="td-month"></select></label>
          </div>
          <div id="td-values" aria-live="polite"></div>
          <div id="td-notes"></div>
          <div class="td-footer">
            <span>La descarga incluye todos los meses del libro.</span>
            <button type="button" class="btn primary" id="td-download">${ic("download")}Descargar Excel actualizado</button>
          </div>
        </section>
        <details class="work-fold td-details"><summary>Consultas incluidas en Particular</summary>
          <p>Solo se suman estas nueve especialidades. El resto de los servicios se conserva en la hoja de origen.</p>
          <ul>${Consolidado.specialties.map(s=>"<li>"+esc(s)+"</li>").join("")}</ul>
        </details>
      </div>`;
    const root=host.querySelector("#td-module");
    const el=id=>root.querySelector("#td-"+id);
    const input=el("file"),status=el("status"),error=el("error"),month=el("month"),download=el("download");
    const current=()=>root.isConnected&&location.hash==="#tabla-dinamica"&&access();
    let result=null;
    el("again").onclick=()=>{if(current()){render(host);host.querySelector("#td-file").focus();}};
    month.onchange=()=>{if(current()&&result)el("values").innerHTML=summary(result,Number(month.value));};
    input.onchange=async()=>{
      const file=input.files[0];
      if(!file||input.disabled||!current())return;
      input.disabled=true;
      error.textContent="";status.textContent="Validando permisos…";
      root.setAttribute("aria-busy","true");
      try{
        if(!await Portal.authorize("cruce")||!current()){status.textContent="";return;}
        const data=await Consolidado.update(file,message=>{if(current())status.textContent=message;});
        if(!current())return;
        result=data;
        input.value="";
        el("pick").hidden=true;el("selected").hidden=false;
        el("name").textContent=file.name;
        el("period").textContent="4 tablas actualizadas · Hasta "+Consolidado.months[data.last].toLowerCase()+" de 2026";
        month.innerHTML=options([...Consolidado.months.slice(0,data.last+1).map((m,i)=>[i,label(m)]),[12,"Acumulado"]],data.last);
        month.onchange();
        const notes=[];
        for(const t of data.tables){
          if(t.withoutOrder)notes.push(t.label+" · "+number.format(t.withoutOrder)+" "+(t.withoutOrder===1?"fila sin orden. Su valor se suma":"filas sin orden. Sus valores se suman")+" sin aumentar la cantidad.");
          if(t.amountsMissing)notes.push(t.label+" · "+number.format(t.amountsMissing)+" "+(t.amountsMissing===1?"fila sin valor bruto.":"filas sin valor bruto."));
        }
        el("notes").innerHTML=notes.length?`<details class="td-note"><summary>Observaciones del año</summary>${notes.map(s=>"<p>"+esc(s)+"</p>").join("")}</details>`:"";
        status.textContent="";
        el("result").hidden=false;
        month.focus({preventScroll:true});
        Workspace.record("Herramienta de Excel · Tabla dinámica",4);
      }catch(e){
        if(!current())return;
        error.textContent=e instanceof TypeError?"No se pudo leer la estructura del libro. Verifica las hojas y las cuatro tablas dinámicas.":e.message;
        status.textContent="";
      }finally{
        input.value="";input.disabled=false;root.removeAttribute("aria-busy");
      }
    };
    download.onclick=async()=>{
      if(!result||!current()||download.disabled)return;
      download.disabled=true;
      try{
        if(!await Portal.authorize("exportacion")||!current())return;
        const period=label(Consolidado.months[result.last]);
        Gestion.download(result.blob,"Consolidado_Especialistas_2026_"+period+".xlsx");
        Workspace.record("Exportación de tablas dinámicas",4);
      }catch{if(current())notify("No se pudo descargar la copia. Vuelve a intentarlo.");}
      finally{download.disabled=false;}
    };
  }
  return {render};
})();
