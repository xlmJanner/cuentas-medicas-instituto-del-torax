"use strict";
const Gestion=(()=>{
 const today=()=>new Date(Date.now()-18000000).toISOString().slice(0,10);
 const money=n=>new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0}).format(n);
 const net=p=>p.total-p.advance-p.tax-p.energy-p.dispute;
 const entries=p=>p.entries?.length?p.entries:p.paid?[{date:p.paid,amount:net(p)}]:[];
 const received=p=>entries(p).reduce((s,v)=>s+v.amount,0);
 const delta=p=>net(p)-received(p);
 const balance=p=>Math.max(0,delta(p));
 const status=p=>p.review||delta(p)<0?"En revisión":p.paid||net(p)===0?"Pagada":p.due&&p.due<today()?"Vencida":received(p)>0?"Pago parcial":"Pendiente";
 const elapsed=p=>Math.floor((Date.parse(p.paid||today())-Date.parse(p.date))/86400000);
 const sum=(rows,fn)=>rows.reduce((v,p)=>v+BigInt(fn(p)),0n);
 const send=(path,data,method="POST")=>Portal.request(path,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 function receipt(p){
  const state=status(p),cls={"Pagada":"paid","Pendiente":"pending","Vencida":"late","Pago parcial":"part","En revisión":"review"}[state];
  return `<div><span class="pay-status pay-status-${cls}">${state}</span>${p.paid?" "+esc(p.paid):""}<small class="detail">${elapsed(p)} días${p.due?" · Vence "+esc(p.due):""}</small></div>`;
 }
 async function documents(kind,p){
  const path="/api/soportes/"+kind+"/"+p.id;
  modal("Soportes · "+(p.invoice||p.title),'<div id="docs">Consultando…</div>');
  const root=$("#docs");
  async function draw(){
   try{
    const {files,edit}=await Portal.request(path);
    root.innerHTML=`${edit?'<label class="field">Adjuntar archivo de hasta 10 MB<input class="input" type="file" accept=".pdf,.jpg,.jpeg,.png,.xlsx,.docx,.txt,.csv"></label><small>PDF, imagen, Excel, Word o texto. Evita datos de pacientes.</small>':""}${files.map((f,i)=>`<div class="line"><button class="btn" data-open="${i}" ${f.removed?"disabled":""}>${esc(f.name)} · ${Math.ceil(f.bytes/1024)} KB</button>${edit?`<button class="btn" data-change="${i}">${f.removed?"Restaurar":"Eliminar"}</button>`:""}</div>`).join("")||"<p>Sin soportes.</p>"}<p role="status"></p>`;
    const run=async(b,fn)=>{b.disabled=true;try{await fn();}catch(e){root.querySelector("[role=status]").textContent=e.message;}finally{b.disabled=false;}};
    if(edit)root.querySelector("input").onchange=e=>run(e.target,async()=>{
     if(!e.target.files[0])return;
     const body=new FormData();body.append("file",e.target.files[0]);await Portal.request(path,{method:"POST",body});await draw();
    });
    root.onclick=e=>{
     const b=e.target.closest("button");if(!b)return;
     const f=files[b.dataset.open??b.dataset.change],url=path+"/"+f.id;
     run(b,async()=>{
      if(b.dataset.change!=null){
       if(!f.removed&&!confirm("¿Mover a la papelera este soporte?"))return;
       await Portal.request(url,{method:f.removed?"PATCH":"DELETE"});await draw();
      }else{
       const res=await Access.response(url);if(!res.ok)throw Error("No se pudo descargar.");
       download(await res.blob(),f.name);
      }
     });
    };
   }catch(e){root.textContent=e.message;}
  }
  await draw();
 }
 function download(blob,name){
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 async function history(p,edit){
  modal("Factura "+p.invoice,'<div id="versions">Consultando…</div>');
  const root=$("#versions");
  try{
   const {versions}=await Portal.request("/api/versiones/"+p.id);
   root.innerHTML=versions.map((v,i)=>`<section class="subsection"><h3>Versión ${v.version} · ${esc(v.editor)}</h3>
   <small>${v.modified?fileDate(v.modified*1000):"Registro previo"} · ${esc(v.invoice)} · ${esc(v.date)}</small>
   <p>${esc(v.description)}</p><p>${esc(status(v))} · Vencimiento ${esc(v.due||"sin definir")}</p>
   ${table(["Total","Anticipos","Retención","Energía","Glosa","Neto","Recibido","Diferencia"],[[v.total,v.advance,v.tax,v.energy,v.dispute,net(v),received(v),delta(v)].map(money)])}
   <p>${esc(v.disputeNote)}</p>${entries(v).length?table(["Fecha de pago","Abono"],entries(v).map(x=>[x.date,money(x.amount)])):""}
   ${i&&edit&&!v.description.startsWith("⟦Papelera⟧ ")?`<button class="btn" data-v="${i}">Recuperar en el formulario</button>`:""}</section>`).join("");
   root.onclick=e=>{const b=e.target.closest("[data-v]");if(b){$("#modal").close();edit(versions[b.dataset.v]);}};
  }catch(e){root.textContent=e.message;}
 }
 function parseRows(matrix,existing){
  const aliases={invoice:["factura","numerofactura","numerodefactura"],date:["fechafactura","fecha","fechadefactura"],total:["valortotal","total"],description:["descripcion"],advance:["anticiposcopagos","anticipos","copagos"],tax:["retencion2","retencion"],energy:["energia"],dispute:["glosa"],paid:["fechadepago","fechapago"],due:["vencimiento","fechadevencimiento"],amount:["recibido","valorrecibido"],abonos:["abonos"],review:["revision"],disputeNote:["notaglosa"]};
  const h=(matrix[0]||[]).map(x=>MedEngine.fold(x).replace(/[^a-z0-9]/g,""));
  const map=Object.fromEntries(Object.entries(aliases).map(([k,a])=>[k,h.findIndex(x=>a.includes(x))]));
  if([map.invoice,map.date,map.total].includes(-1))throw Error("Faltan encabezados. Usa la plantilla.");
  const date=x=>{if(!x)return "";const v=x.replace(/^(\d{2})[/-](\d{2})[/-](\d{4})$/,"$3-$2-$1").replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3");if(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error("Fecha inválida.");return v;};
  const amount=x=>{x=x.replace(/[\s$]/g,"");if(!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(x)||+x.replaceAll(".","")>999999999999)throw Error("Valor no válido. Usa pesos enteros.");return +x.replaceAll(".","");};
  const seen=new Set(existing.map(p=>p.invoice.toUpperCase())),rows=[];
  matrix.slice(1).forEach((r,i)=>{
   if(!r?.some(v=>String(v??"").trim()))return;
   const get=k=>String(r[map[k]]??"").trim();
   try{
    const p={date:date(get("date")),invoice:get("invoice").toUpperCase(),description:get("description"),total:amount(get("total")),paid:date(get("paid")),due:date(get("due")),disputeNote:get("disputeNote"),review:/^(sí|si|1|true)$/i.test(get("review"))};
    for(const k of ["advance","tax","energy","dispute"])p[k]=get(k)?amount(get(k)):k==="tax"?Math.round(p.total/50):0;
    if(get("abonos"))p.entries=get("abonos").split("|").map(x=>{const [d,n]=x.trim().split(":");return {date:date(d),amount:amount(n)};});
    if(!p.entries?.length&&get("amount")&&amount(get("amount"))!==(p.paid?net(p):0))throw Error("Especifica los abonos con sus fechas.");
    if(!p.invoice||p.invoice.length>50||!p.date||!p.total||net(p)<0||p.description.length>300||p.description.startsWith("⟦Papelera⟧ ")||p.paid&&p.paid<p.date||p.due&&p.due<p.date||p.entries?.some(e=>!e.amount||e.date<p.date))throw Error("Revisa valores y fechas.");
    if(seen.has(p.invoice))throw Error("Factura repetida "+p.invoice);
    seen.add(p.invoice);rows.push(p);
   }catch(e){throw Error("Fila "+(i+2)+" · "+e.message);}
  });
  if(!rows.length)throw Error("El archivo no contiene facturas.");return rows;
 }
 function importPayments(existing,onDone){
  modal("Importar facturas",`<p>Primera hoja, encabezados en la fila 1. Usa fechas AAAA-MM-DD y pesos enteros. Si dejas la retención vacía se calcula el 2 %. Para varios abonos escribe fecha:valor y sepáralos con |.</p>
  <div class="line"><button class="btn" id="template">Plantilla Excel</button><input type="file" id="batch" accept=".xlsx,.csv,.txt,.tsv"></div><div id="batch-result" role="status"></div><button class="btn primary" id="confirm-batch" hidden></button>`);
  const out=$("#batch-result"),b=$("#confirm-batch"),file=$("#batch");
  $("#template").onclick=()=>download(MedFiles.xlsxReport([["Factura","Fecha factura","Descripción","Valor total","Anticipos / copagos","Retención 2 %","Energía","Glosa","Fecha de pago","Vencimiento","Abonos","Nota glosa"]]),"Formato_facturas.xlsx");
  file.onchange=async()=>{
   b.hidden=true;if(!file.files.length)return;file.disabled=true;
   try{
    const book=await MedFiles.openFile(file.files[0]),rows=parseRows(await book.sheet(0),existing);
    out.innerHTML="<p>Vista previa de las primeras 20 filas · Neto "+money(sum(rows,net))+"</p>"+table(["Factura","Fecha","Neto"],rows.slice(0,20).map(p=>[p.invoice,p.date,money(net(p))]));
    b.hidden=false;b.textContent="Registrar "+rows.length+" facturas";
    b.onclick=async()=>{
     b.disabled=file.disabled=true;let n=0;
     try{
      for(const p of rows){
       if(!b.isConnected||!$("#modal").open)break;
       out.textContent="Registradas "+n+" de "+rows.length+". Cierra para detener después de esta fila.";
       await Registro.request("/api/pagos","POST",p);n++;
      }
      out.textContent="Registradas "+n+" facturas.";notify(out.textContent);
     }catch(e){out.textContent="Registradas "+n+". Se detuvo en "+rows[n].invoice+". "+e.message+" Verifica la lista antes de continuar.";}
     finally{b.hidden=true;await onDone();}
    };
   }catch(e){out.textContent=e.message;}
   finally{file.disabled=false;}
  };
 }
 return {today,money,net,entries,received,delta,balance,status,elapsed,sum,receipt,send,download,documents,history,parseRows,importPayments};
})();
