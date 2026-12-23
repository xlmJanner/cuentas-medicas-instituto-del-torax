"use strict";
const ControlPagos=(()=>{
 const api=(...args)=>Registro.request(...args);
 // Marca reversible en la descripción, compatible con el servidor actual.
 const marker="⟦Papelera⟧ ";
 const trash=p=>p.description.startsWith(marker);
 const symbols={
  edit:["Editar","M4 16L16 4l4 4L8 20H4zM13 7l4 4"],
  remove:["Eliminar","M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"],
  restore:["Restaurar","M3 11a9 9 0 1 1 2 7M3 4v7h7"]
 };
 function action(kind,i,p){
  const [label,path]=symbols[kind],name=esc(label+" factura "+p.invoice);
  return '<button type="button" class="pay-icon '+kind+'" data-'+(kind==="edit"?"edit":"trash")+'="'+i+'" title="'+name+'" aria-label="'+name+'"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg></button>';
 }
 const fields=["date","invoice","description","total","advance","tax","energy","dispute","net","paid"];
 const labels=["Fecha factura","Factura","Descripción","Valor total","Anticipos / copagos","Retención 2 %","Energía","Glosa","Valor a pagar","Fecha de pago"];
 const money=new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0});
 const net=Gestion.net;
 const values=p=>fields.map(k=>k==="net"?net(p):p[k]);
 function input(k,i){
  if(k==="net")return "";
  const attrs=i===0||i===9?'type="date" min="0001-01-01" max="9999-12-31"':i<3?'maxlength="'+(i===1?50:300)+'"':'type="number" min="'+(i===3?1:0)+'" max="999999999999" step="1" '+(i>3?'value="0"':'');
  return '<label class="field">'+labels[i]+'<input class="input" name="'+k+'" '+attrs+(i===2||i===9?'':' required')+'></label>';
 }
 async function render(root){
  const write=Portal.canEditPayments??Portal.canExport;const G=Gestion;
  const box=document.createElement("div");
  box.className="payments";
  root.replaceChildren(box);
  box.innerHTML=`<section class="section panel form-card">
   ${write?`<form><fieldset disabled>
    <h3 id="pay-title">Registrar factura</h3>
    <p class="note">La retención es el 2 % del valor a pagar después de restar anticipos o copagos, energía y glosa. Se redondea al peso y puedes ajustarla. Deja la fecha de pago vacía si está pendiente. Evita datos de pacientes.</p>
    <div class="pay-grid">${fields.map(input).join("")}
    <label class="field">Nota de glosa<input class="input" name="disputeNote" maxlength="500"></label>
    </div>
    <p id="pay-base" class="note"></p>
    <div class="pay-toolbar"><output></output><button class="btn" type="button" id="pay-tax">Aplicar 2 %</button><button class="btn" type="button" id="pay-reset">Cancelar</button><button class="btn primary" id="pay-save">Guardar factura</button></div>
   </fieldset></form>`:""}
   <p role="status"></p>
  </section>
  <section class="section panel form-card">
   <div class="pay-toolbar"><h2>Facturas</h2><button class="btn" id="pay-load">Actualizar</button>${write?'<button class="btn" id="pay-import">Importar Excel</button>':""}${Portal.canExport?'<button class="btn" id="pay-export" disabled>Exportar Excel</button><button class="btn" id="pay-pdf" disabled>Exportar PDF</button>':""}</div>
   <div class="pay-grid">
    <label class="field">Factura o descripción<input class="input" type="search" id="pay-search"></label>
    <label class="field">Año de factura<select class="input" id="pay-year"></select></label>
    <label class="field">Estado<select class="input" id="pay-filter"><option>Todas</option><option>Pagadas</option><option>Pendientes</option><option>Papelera</option></select></label>
    <label class="field">Mes de factura<input type="month" class="input" id="pay-month"></label>
    <label class="field">Desde<input type="date" class="input" id="pay-from"></label><label class="field">Hasta<input type="date" class="input" id="pay-to"></label>
   </div>
   <div class="pay-grid" id="pay-summary"></div>
   <div id="pay-list"></div>
  </section>`;
  const q=s=>box.querySelector(s),form=q("form"),f=form?.elements;
  const year=q("#pay-year"),search=q("#pay-search"),filter=q("#pay-filter");
  let rows=[],shown=[],editing=null,auto=true,busy=false,ready=false;
  function message(s,warn=false){q("[role=status]").textContent=s;q("[role=status]").classList.toggle("warning",warn);}
  function lock(value){
   busy=value;q("#pay-load").disabled=value;
   if(write)q("fieldset").disabled=q("#pay-import").disabled=value||!ready;
   if(Portal.canExport){
    q("#pay-pdf").disabled=q("#pay-export").disabled=value||!ready||!shown.length||filter.selectedIndex===3;
    q("#pay-list").querySelectorAll("button").forEach(b=>b.disabled=value||!ready);
   }
  }
  function draw(){
   const term=search.value.trim().toLowerCase();
   const bin=filter.selectedIndex===3;
   const selected=["","Pagada","Pendiente",""][filter.selectedIndex];
   const month=q("#pay-month").value,from=q("#pay-from").value,to=q("#pay-to").value;
   shown=rows.filter(p=>trash(p)===bin&&(!year.value||p.date.startsWith(year.value))&&(!month||p.date.startsWith(month))&&(!from||p.date>=from)&&(!to||p.date<=to)&&(!selected||G.status(p)===selected)&&[p.invoice,p.description,p.disputeNote||""].some(s=>s.toLowerCase().includes(term)));
   const stat=(title,amount)=>'<div class="pay-stat">'+title+'<strong>'+money.format(G.sum(shown,amount))+'</strong></div>';
   q("#pay-summary").innerHTML=bin?'<p class="note">Fuera de los totales y exportaciones. Restaura la factura para reutilizar su número.</p>':stat("Total pagado",G.received)+stat("Por cobrar",G.balance)+stat("Glosas",p=>p.dispute);
   const actionable=p=>write&&p.canEdit===true&&(!bin||p.canDelete===true);
   const column=shown.every(actionable);
   function ownerCell(p,i){
    const owner=esc(Registro.ownerName(p,"pagos"));
    if(!actionable(p))return '<td>'+owner+'</td>';
    const buttons='<div class="pay-actions">'+(bin?action("restore",i,p):action("edit",i,p)+(p.canDelete===true?action("remove",i,p):""))+'</div>';
    return column?'<td>'+owner+'</td><td>'+buttons+'</td>':'<td><div class="pay-owner">'+owner+buttons+'</div></td>';
   }
   const cell=(v,j,p,i)=>{
    if(j===1)return '<button class="see-invoice" data-info="'+i+'">'+esc(v)+'</button>';
    if(j===9)return G.receipt(p);
    return esc(j===2&&bin?v.slice(marker.length):typeof v==="number"?money.format(v):v)+(j===7&&p.disputeNote?'<small class="detail">'+esc(p.disputeNote)+'</small>':"");
   };
   q("#pay-list").innerHTML=shown.length?'<div class="tbl-wrap"><table class="tbl"><thead><tr>'+labels.map(s=>'<th>'+s+'</th>').join("")+'<th>Usuario</th>'+(column?"<th>Acción</th>":"")+'</tr></thead><tbody>'+shown.map((p,i)=>'<tr>'+values(p).map((v,j)=>'<td>'+cell(v,j,p,i)+'</td>').join("")+ownerCell(p,i)+'</tr>').join("")+'</tbody></table></div>':'<p class="note">No hay facturas en esta vista.</p>';
   lock(busy);
  }
  function refresh(){
   const selected=year.value;
   rows.sort((a,b)=>b.date.localeCompare(a.date)||a.invoice.localeCompare(b.invoice));
   const years=[...new Set(rows.map(p=>p.date.slice(0,4)))];
   year.innerHTML='<option value="">Todos</option>'+years.map(y=>'<option>'+esc(y)+'</option>').join("");
   if(years.includes(selected))year.value=selected;
   draw();
  }
  async function load(){
   lock(true);message("Consultando facturas…");
   try{
    const result=await api("/api/pagos");
    if(!Array.isArray(result.payments))throw Error("Respuesta de pagos inválida.");
    rows=result.payments;ready=true;
    if(G.focus){const found=rows.find(p=>p.id===G.focus);G.focus=null;if(found){search.value=found.invoice;filter.selectedIndex=trash(found)?3:0;}else notify("Factura no disponible.");}
    refresh();message("");
   }catch(e){ready=false;message("No se pudo actualizar. "+e.message,true);}
   finally{lock(false);}
  }
  search.oninput=q("#pay-from").onchange=q("#pay-to").onchange=q("#pay-month").onchange=year.onchange=filter.onchange=()=>{if(ready)draw();};
  q("#pay-load").onclick=load;
  q("#pay-month").addEventListener("change",()=>{if(q("#pay-month").value){year.value="";draw();}});
  year.addEventListener("change",()=>{if(year.value){q("#pay-month").value="";draw();}});
  let restore,readForm;
  q("#pay-list").addEventListener("click",e=>{
   const b=e.target.closest("button");if(!b||busy||!ready)return;
   const {info}=b.dataset;
   if(info!=null){const p=shown[info];G.history(p,p.canEdit&&write&&!trash(p)?v=>restore(p,v):null);}
  });
  if(write){
   q("#pay-import").onclick=()=>G.importPayments(rows,load);
   // Mantener los movimientos de facturas anteriores en ediciones y borradores.
   let previous={};
   function read(){
    return {disputeNote:f.disputeNote.value,entries:previous.entries||[],review:!!previous.review,
     ...Object.fromEntries(fields.filter(k=>k!=="net").map(k=>[k,f[k].type==="number"?Number(f[k].value):f[k].value.trim()]))};
   }
   readForm=read;
   function preview(){
    const p=read(),base=G.taxBase(p),suggested=G.suggestedTax(p);
    if(auto){p.tax=suggested;f.tax.value=String(suggested);}
    f.paid.min=f.date.value||"0001-01-01";
    q("#pay-base").textContent=base<0?"Las deducciones superan el valor total.":
     "Base de retención · "+money.format(base)+(auto?"":" · El 2 % corresponde a "+money.format(suggested)+". Usa «Aplicar 2 %» para recalcular.");
    q("output").textContent="Valor a pagar · "+money.format(net(p));
    return p;
   }
   function reset(){
    form.reset();previous={};editing=null;auto=true;preview();
    q("#pay-title").textContent="Registrar factura";q("#pay-save").textContent="Guardar factura";
   }
   form.oninput=e=>{if(e.target===f.tax)auto=false;preview();};
   q("#pay-tax").onclick=()=>{auto=true;preview();};
   q("#pay-reset").onclick=()=>{reset();message("");};reset();
   q("#pay-list").onclick=async e=>{
    const action=e.target.closest("[data-trash]");
    if(action){
     const p=shown[Number(action.dataset.trash)];
     if(!p||busy||!ready||p.canEdit!==true||p.canDelete!==true)return;
     const restore=trash(p),description=restore?p.description.slice(marker.length):marker+p.description;
     if(description.length>312)return notify("Acorta la descripción a "+(300-marker.length)+" caracteres antes de mover la factura a la papelera.");
     if(!confirm((restore?"¿Restaurar la factura ":"¿Mover a la papelera la factura ")+p.invoice+" por "+money.format(net(p))+"?"+(editing?.id===p.id?" Se descartarán los cambios sin guardar.":"")))return;
     lock(true);
     try{
      const {payment}=await api("/api/pagos/"+encodeURIComponent(p.id),"PATCH",{...p,description});
      if(payment?.id!==p.id||payment.description!==description)throw Error("El servidor no confirmó el cambio.");
      rows=rows.map(r=>r.id===p.id?payment:r);
      if(editing?.id===p.id)reset();
      refresh();Mejoras.undo(restore?"Factura restaurada.":"Factura en papelera.",async()=>{
       const r=await api("/api/pagos/"+p.id,"PATCH",{...p,version:payment.version});
       rows=rows.map(x=>x.id===p.id?r.payment:x);refresh();
      });
     }catch(error){notify("Actualiza las facturas. "+error.message);}
     finally{lock(false);}
     return;
    }
    const button=e.target.closest("[data-edit]");
    if(!button||busy||!ready)return;
    editing=shown[button.dataset.edit];if(!editing||editing.canEdit!==true||trash(editing)){editing=null;return;}
    restore(editing,editing);
   };
   restore=(original,v)=>{
    editing=original;previous=v;
    for(const k of fields)if(k!=="net")f[k].value=v[k];
    f.disputeNote.value=v.disputeNote||"";
    auto=v.tax===G.suggestedTax(v);preview();message("");
    q("#pay-title").textContent=editing?"Editar factura "+editing.invoice:"Registrar factura";
    q("#pay-save").textContent=editing?"Guardar cambios":"Guardar factura";f.invoice.focus();
   };
   form.onsubmit=async e=>{
    e.preventDefault();if(busy||!ready)return;
    const body=preview();
    if(trash(body))return message("Este prefijo está reservado para la papelera.",true);
    if(!body.invoice)return message("Escribe el número de factura.",true);
    if(net(body)<0)return message("Las deducciones superan el valor total.",true);
    if(editing?.invoice.toUpperCase()!==body.invoice.toUpperCase()&&rows.some(p=>p.id!==editing?.id&&p.invoice.toUpperCase()===body.invoice.toUpperCase()))return message("Esta factura ya existe. Búscala en Todas o restáurala desde Papelera.",true);
    if(body.entries.length){
     const dates=body.entries.map(x=>x.date).sort(),last=dates.at(-1),remaining=G.delta(body);
     if(body.entries.length<100&&dates[0]>=body.date&&remaining>0&&body.paid>=last){
      body.entries=[...body.entries,{date:body.paid,amount:remaining}];
     }else if(dates[0]<body.date||body.paid!==(remaining<=0?last:"")){
      const change=body.paid?"un único pago el "+body.paid:"la factura pendiente";
      if(!confirm("El cambio sustituirá los pagos registrados por "+change+". El detalle anterior quedará en el historial. ¿Guardar el cambio?"))return;
      body.entries=[];
     }
    }
    lock(true);message("Guardando…");
    try{
     if(editing){
      body.version=editing.version;
      // Evitar que una fecha antigua ya retirada impida corregir la fecha de factura.
      if(editing.due&&editing.due<body.date)body.due="";
     }
     const {payment}=await api("/api/pagos"+(editing?"/"+encodeURIComponent(editing.id):""),editing?"PATCH":"POST",body);
     if(!payment?.id)throw Error("Actualiza para comprobar el registro.");
     rows=[payment,...rows.filter(p=>p.id!==payment.id)];
     reset();refresh();
     message("Factura "+payment.invoice+" guardada."+(shown.includes(payment)?"":" Los filtros actuales la ocultan."));
    }catch(err){message("No se confirmó el guardado. "+err.message,true);}
    finally{lock(false);}
   };
  }
  if(Portal.canExport){
   q("#pay-pdf").onclick=()=>{
    if(!ready||busy||filter.selectedIndex===3)return;
    const digits=new Intl.NumberFormat("es-CO",{useGrouping:"always",maximumFractionDigits:0});
    const pesos=n=>"$ "+digits.format(n);
    const info="Total pagado  "+pesos(G.sum(shown,G.received))+"     |     Por cobrar  "+pesos(G.sum(shown,G.balance));
    const headers=["Fecha de factura","Factura","Descripción","Valor Total","Anticipos y copagos","Retención","Energía","Glosa","Valor a pagar","Fecha de Pago"];
    const data=shown.map(p=>values(p).map((v,i)=>i===9?G.paymentText(p):i>=3&&i<=8?pesos(v):v));
    return Informes.save("Control de pagos",headers,[58,57,122,77,77,77,77,77,80,78],data,info);
   };
   q("#pay-export").onclick=async()=>{
    if(filter.selectedIndex===3||!await Portal.authorize("exportacion")||filter.selectedIndex===3||!box.isConnected||!ready)return;
    try{
     const detailed=shown.some(p=>p.entries?.length);
     const headers=[...labels,"Usuario","Nota glosa"];
     if(detailed)headers.push("Pagos registrados");
     const data=shown.map(p=>{
      const row=[...values(p),Registro.ownerName(p,"pagos"),p.disputeNote||""];
      if(detailed)row.push((p.entries||[]).map(x=>x.date+":"+x.amount).join("|"));
      return row;
     });
     const url=URL.createObjectURL(MedFiles.xlsxReport([headers,...data],true));
     const a=document.createElement("a");a.href=url;a.download="Pagos_"+(year.value||"todos")+".xlsx";a.click();
     setTimeout(()=>URL.revokeObjectURL(url),30000);
     Productivity.record("Exportación",shown.length);
    }catch(e){message(e.message,true);}
   };
  }

  await load();
  if(write&&ready)Mejoras.draft(form,"pago",()=>({id:editing?.id,version:editing?.version,data:readForm()}),d=>{
   const original=rows.find(p=>p.id===d.id);
   if(d.id&&(!original?.canEdit||original.version!==d.version))return notify("Esta factura cambió. Actualiza antes de editar.");
   restore(original||null,d.data);
  });
 }
 return {render};
})();
