"use strict";
/* Archivos RIPS solo en memoria. Los controles de sesión no reciben datos del archivo. */
const RipsPanel = (() => {
  const el=(tag,cls,label)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(label!==undefined)n.textContent=label;
    return n;
  };
  const amount=(n,one,many)=>n+" "+(n===1?one:many);
  const show=v=>v===undefined?"ausente":JSON.stringify(v).slice(0,110);
  const pretty=d=>JSON.stringify(d,null,2);
  const mb=1024*1024;
  const plainName=s=>s.replace(/\.json$/i,"").replace(/[^\p{L}\p{N}_.-]/gu,"_").slice(0,140)||"rips";
  function save(s,name){
    const url=URL.createObjectURL(new Blob([s],{type:"application/json;charset=utf-8"}));
    const a=el("a");a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function mount(host,toEditor){
    const entries=[];
    let page=0,busy=false;
    const write=Portal.canExport;
    host.innerHTML='<div class="rq-intro"><p>Revisa tu RIPS y descarga una copia corregida. El original queda intacto.</p>'+
      '<span>'+ic("lock")+' Sin envío al Ministerio</span></div>'+
      '<label class="rq-drop" data-file-zone>'+ic("upload")+'<strong>Seleccionar archivos JSON</strong>'+
      '<span>Arrástralos aquí o haz clic para buscarlos</span><small>Hasta 25 MB por archivo · 50 archivos · 60 MB en total</small>'+
      '<input type="file" id="rq-files" accept=".json,application/json" multiple aria-label="Seleccionar archivos JSON"></label>'+
      '<div class="rq-foot">'+ic("info")+'<span>Revisión local de estructura, usuarios, servicios y recaudos. No genera CUV ni certifica la aprobación de SISPRO. Descarga el resultado antes de salir de este módulo.</span></div>'+
      '<p class="rq-msg" id="rq-msg" role="status" aria-live="polite" aria-atomic="true"></p>'+
      '<div class="rq-toolbar" id="rq-tools" hidden><strong id="rq-count"></strong><div id="rq-all"></div></div>'+
      '<div id="rq-rows"></div><div class="rq-paging" id="rq-pager" hidden>'+
      '<label>Por página <select id="rq-size"><option>10</option><option>25</option><option>50</option></select></label>'+
      '<button type="button" class="btn" id="rq-prev">Anterior</button><span id="rq-page"></span><button type="button" class="btn" id="rq-next">Siguiente</button></div>';
    const q=id=>host.querySelector("#rq-"+id);
    const status=(s,type="")=>{q("msg").textContent=s;q("msg").dataset.tone=type;};
    if(!write)status("Tu nivel permite revisar los archivos. Para corregir o descargar se necesitan permisos de exportación.");
    async function active(task,run){
      if(busy||!host.isConnected||!Portal.canCross||task==="exportacion"&&!write)return;
      busy=true;host.setAttribute("aria-busy","true");q("files").disabled=true;
      try{
        status("Verificando permisos…");
        if(!await Portal.authorize(task)||!host.isConnected){status("No se pudo verificar el permiso. Vuelve a intentarlo.","error");return;}
        status("");await run();
      }catch(err){status(err.message||"No se completó la operación.","error");}
      finally{busy=false;host.removeAttribute("aria-busy");q("files").disabled=false;}
    }
    function button(label,go,style="btn",icon){
      const b=el("button",style);b.type="button";
      if(icon)b.innerHTML=ic(icon);
      b.append(document.createTextNode(label));b.onclick=()=>{if(!busy)return go();};return b;
    }
    async function raw(file,max){
      if(!file||file.size>max*mb)throw Error("Selecciona un archivo de hasta "+max+" MB.");
      const bytes=await file.arrayBuffer();
      try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
      catch{throw Error("El archivo no está codificado en UTF-8. Expórtalo de nuevo sin cambiar sus datos.");}
    }
    const opts=r=>({reference:r.reference,xml:r.xml,cover:r.cover,pay:r.pay});
    const dirty=r=>!!r.applied.length;
    const clean=r=>r.report&&!r.report.total&&!r.report.changes.length;
    const detail=r=>RipsLocal.state(r.report,r.applied.length);
    function commitContext(r,patch){
      const updated={...r,...patch};
      const report=RipsLocal.inspect(updated.data,opts(updated));
      Object.assign(r,patch,{report});render();
      const state=detail(r);status(state.title+". Revisa el resultado de esta factura.",state.tone);
    }
    function apply(rows){
      return active("exportacion",async()=>{
        let n=0;
        for(const r of rows){
          if(!entries.includes(r)||!r.report?.changes.length)continue;
          const next=RipsLocal.correct(r.data,opts(r));
          r.data=next.data;r.report=next.result;r.applied.push(...next.applied);
          n+=next.applied.length;
        }
        render();
        const needs=rows.filter(r=>!clean(r)).length;
        status(amount(n,"campo corregido","campos corregidos")+". "+(needs?
          amount(needs,"archivo requiere revisión.","archivos requieren revisión."):"Revisión local sin errores detectados. Ya puedes descargar el resultado."),needs?"warning":"success");
        if(n)Workspace.record("Corrección local de RIPS",n);
      });
    }
    function download(r,isReport){
      return active("exportacion",async()=>{
        if(!entries.includes(r))return;
        const base=plainName(r.name);
        if(isReport){
          const report={revision:"Local, sin envío ni CUV",factura:r.data?.numFactura||null,
            estado:detail(r).title,archivo:r.name,xml:r.xmlName||null,referencia:r.refName||null,
            error:r.error||null,cambios:r.applied,porCorregir:r.report?.changes||[],
            pendientes:r.report?.total??1,hallazgos:r.report?.pending||[]};
          save(pretty(report),base+"_revision.json");status("Informe de revisión descargado.");return;
        }
        if(!clean(r))throw Error("Quedan hallazgos sin resolver. Revisa los detalles antes de descargar el resultado.");
        save(dirty(r)?pretty(r.data):r.original,base+(dirty(r)?"_corregido":"_revisado")+".json");
        status("Descarga preparada. El archivo se procesó únicamente en este navegador.","success");
        Workspace.record("Descarga local de RIPS",1);
      });
    }
    function changesList(parent,label,items,done){
      if(!items.length)return;
      const box=el("details","rq-details");box.append(el("summary","",label+" ("+items.length+")"));
      const list=el("ol","rq-list");let shown=0;
      function more(){
        const end=Math.min(shown+60,items.length);
        for(;shown<end;shown++){
          const item=items[shown],li=el("li");
          li.append(el("code","",item.path||"/"));
          if(item.reason)li.append(el("strong","",show(item.old)+" → "+show(item.next)));
          li.append(el("span","",item.reason||item.msg));list.append(li);
        }
        next.hidden=shown>=items.length;
      }
      const next=button("Ver más",more,"btn");box.append(list,next);box.ontoggle=()=>{if(box.open&&!shown)more();};
      if(done==="open")box.open=true;parent.append(box);
    }
    function attach(r,kind,file){
      return active("cruce",async()=>{
        if(!entries.includes(r))return;
        const isXml=kind==="xml";
        const bytes=entries.reduce((sum,x)=>sum+(x.xmlBytes||0)+(x.refBytes||0),0)-(isXml?r.xmlBytes||0:r.refBytes||0);
        if(bytes+file.size>30*mb)throw Error("Los soportes de esta pestaña pueden sumar hasta 30 MB.");
        const doc=await raw(file,isXml?25:10);
        if(!host.isConnected)return;
        if(isXml){
          const xml=RipsLocal.invoice(doc);
          if(!RipsLocal.sameInvoice(r.data,xml))throw Error("El XML debe corresponder al número de factura y al NIT del obligado. No se aplicó el soporte.");
          commitContext(r,{xml,xmlName:file.name,xmlBytes:file.size,cover:null,pay:null});
        }else{
          const reference=RipsLocal.parse(doc);
          if(!RipsLocal.validRef(r.data,reference))throw Error("El soporte no coincide con la factura, el obligado y la nota.");
          if(!confirm("¿Verificaste que este JSON de la misma factura viene del facturador y coincide con los soportes? Se utilizará para corregir códigos de usuario y recaudo."))return;
          commitContext(r,{reference,refName:file.name,refBytes:file.size});
        }
        status("Soporte vinculado. "+detail(r).title+". Revisa el resultado de esta factura.");
      });
    }

    function support(card,r){
      const box=el("details","rq-details rq-support");
      box.append(el("summary","",r.xml||r.reference?"Soportes vinculados · Ver o cambiar":"Adjuntar XML o JSON verificado (opcional)"));
      box.append(el("p","","Si un código admite varias opciones, adjunta la factura XML o un RIPS verificado de la misma factura. No se cambian importes ni identificaciones."));
      const group=el("div","rq-actions");
      for(const [kind,label] of [["xml","Factura XML"],["ref","JSON verificado"]]){
        const input=el("input");input.type="file";input.hidden=true;
        input.accept=kind==="xml"?".xml,application/xml,text/xml":".json,application/json";
        input.onchange=()=>{const f=input.files[0];input.value="";if(f)return attach(r,kind,f);};
        group.append(input,button(label,()=>input.click(),"btn","link"));
        const filename=kind==="xml"?r.xmlName:r.refName;
        if(filename){
          group.append(el("span","rq-name",filename));
          if(!dirty(r))group.append(button("Quitar "+(kind==="xml"?"XML":"referencia"),()=>commitContext(r,kind==="xml"?
            {xml:null,xmlName:"",xmlBytes:0}:{reference:null,refName:"",refBytes:0})));
        }
      }
      box.append(group);
      if(!r.xml){
        const fields=el("div","form-grid");
        for(const [key,title,max] of [["cover","Cobertura del XML",20],["pay","Modalidad de pago",4]]){
          const field=el("label","field",title),select=el("select","input");
          select.append(new Option("Sin especificar",""));
          for(let i=1;i<=max;i++)select.append(new Option(String(i).padStart(2,"0"),String(i)));
          select.value=r[key]||"";select.onchange=()=>{if(!busy){r.open=true;commitContext(r,{[key]:select.value});}};
          field.append(select);fields.append(field);
        }
        box.append(fields);
      }else box.append(el("p","","Cobertura "+(r.xml.cover||"no identificada")+" · Modalidad "+(r.xml.pay||"no identificada")));
      box.open=!!r.open;box.ontoggle=()=>{if(box.isConnected)r.open=box.open;};
      card.append(box);
    }
    function build(r){
      const report=r.report,state=detail(r);
      const card=el("article","rq-row"),top=el("div","rq-top"),left=el("div","rq-meta");
      card.dataset.tone=state.tone;
      left.append(el("h3","",textId(r.data?.numFactura)||r.name),el("div","rq-name",(textId(r.data?.numFactura)?r.name+" · ":"")+
        (r.data?.tipoNota||"Factura")+" · "+r.date+" · "+Portal.username));
      const badge=el("strong","rq-badge");badge.innerHTML=ic(state.tone==="success"?"check":"alert");
      badge.append(document.createTextNode(state.title));top.append(left,badge);card.append(top);
      if(report){
        card.append(el("p","rq-stats",[amount(report.users,"usuario","usuarios"),amount(report.services,"servicio","servicios"),
          dirty(r)?amount(r.applied.length,"corrección aplicada","correcciones aplicadas"):"",
          report.changes.length?amount(report.changes.length,"corrección disponible","correcciones disponibles"):"",
          report.total?amount(report.total,"pendiente","pendientes"):"",clean(r)?"Sin errores detectados en las comprobaciones locales":""].filter(Boolean).join(" · ")));
      }else card.append(el("p","rq-stats",r.error));
      const actions=el("div","rq-actions");
      if(write){
        if(report?.changes.length)actions.append(button("Corregir errores",()=>apply([r]),"btn primary","check"));
        if(clean(r))actions.append(button(dirty(r)?"Descargar JSON corregido":"Descargar JSON",()=>download(r,false),"btn primary","download"));
        if(dirty(r))actions.append(button("Restaurar original",()=>{
          const data=RipsLocal.parse(r.original);
          const report=RipsLocal.inspect(data,opts(r));
          Object.assign(r,{data,applied:[],report});render();status("Original restaurado. Se conservaron los soportes.");
        }));
        if(!clean(r)&&toEditor&&r.original)actions.append(button("Abrir en el editor",()=>toEditor(new File([dirty(r)?pretty(r.data):r.original],r.name,{type:"application/json"}))));
        actions.append(button("Informe",()=>download(r,true),"btn","book"));
      }
      const remove=button("Retirar",()=>{
        if(dirty(r)&&!confirm("¿Retirar la copia de esta pestaña? Descárgala antes de retirarla si quieres conservarla."))return;
        entries.splice(entries.indexOf(r),1);render();status("Archivo retirado de esta pestaña.");
      },"btn rq-remove","trash");
      actions.append(remove);card.append(actions);
      if(report){
        changesList(card,"Cambios disponibles",report.changes);
        changesList(card,"Revisar con soportes",report.pending,entries.length===1?"open":"");
        if(report.pending.length<report.total)card.append(el("p","","Se muestran los primeros 20.000 hallazgos. Verifica los datos en el sistema de origen."));
        changesList(card,"Cambios aplicados",r.applied);
        if(r.reference||r.xml)card.append(el("small","rq-proof",[r.xmlName,r.refName].filter(Boolean).join(" · ")));
        support(card,r);
      }
      return card;
    }
    const textId=x=>typeof x==="string"&&x.trim()?"Factura "+x.trim():"";
    function render(){
      const list=q("rows"),size=+q("size").value,n=entries.length,pages=Math.max(1,Math.ceil(n/size));
      page=Math.min(page,pages-1);list.replaceChildren();q("tools").hidden=!n;
      q("count").textContent=amount(n,"archivo","archivos")+" · "+entries.filter(clean).length+" sin errores locales";
      const all=q("all");all.replaceChildren();
      if(write&&n>1&&entries.some(x=>x.report?.changes.length))
        all.append(button("Corregir errores del lote",()=>apply(entries.slice()),"btn primary","check"));
      for(const r of entries.slice(page*size,(page+1)*size))list.append(build(r));
      q("pager").hidden=n<=10;q("page").textContent=(page+1)+" de "+pages;
      q("prev").disabled=page===0;q("next").disabled=page>=pages-1;
    }
    q("size").onchange=()=>{page=0;render();};
    q("prev").onclick=()=>{if(page>0)page--;render();};q("next").onclick=()=>{page++;render();};
    q("files").onchange=()=>{
      const files=Array.from(q("files").files);q("files").value="";
      if(!files.length)return;
      return active("cruce",async()=>{
        let bytes=entries.reduce((n,e)=>n+e.bytes,0),added=0,skipped=0;
        status("Revisando los archivos en este dispositivo…");
        for(const f of files){
          if(!host.isConnected)return;
          if(entries.length>=50||bytes+f.size>60*mb||f.size>25*mb||!/\.json$/i.test(f.name)){skipped++;continue;}
          const r={name:f.name,bytes:f.size,date:new Date().toLocaleString("es-CO"),original:"",applied:[]};
          try{
            r.original=await raw(f,25);if(!host.isConnected)return;
            r.data=RipsLocal.parse(r.original);r.report=RipsLocal.inspect(r.data);
          }catch(err){r.error=err.message;r.report=null;}
          entries.splice(added,0,r);bytes+=r.bytes;added++;
        }
        page=0;render();
        if(skipped){status("Se omitieron "+skipped+" archivos por formato o tamaño. Verifica los límites de carga.","warning");return;}
        if(added===1){
          const r=entries[0];
          if(!r.report)status("No se pudo validar. "+r.error,"error");
          else if(clean(r))status("Carga exitosa. No se detectaron errores en la revisión local.","success");
          else if(r.report.changes.length)status(write?"Pulsa «Corregir errores» para aplicar las correcciones disponibles.":"Se detectaron errores. Tu nivel permite revisarlos.","ready");
          else status("Hay datos que requieren soporte. Consulta los detalles de la factura.","warning");
        }else{
          const cleanCount=entries.slice(0,added).filter(clean).length;
          status(cleanCount===added?"Carga exitosa. Los archivos pasaron las comprobaciones locales.":
            amount(added,"archivo revisado","archivos revisados")+" · "+(added-cleanCount)+" con hallazgos.",cleanCount===added?"success":"warning");
        }
      });
    };
  }
  return {mount};
})();
