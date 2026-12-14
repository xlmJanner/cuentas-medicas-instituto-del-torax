"use strict";
/* Prevalidación en memoria. Sin dependencias de red, almacenamiento, credenciales ni envío. */
const RipsLocal = (() => {
  const object = x => x !== null && typeof x === "object" && !Array.isArray(x);
  const text = x => typeof x === "string" && x.trim() !== "";
  const digits = x => (typeof x === "string" || typeof x === "number") && /^\d+$/.test(String(x).trim());
  const money = x => digits(x) && Number.isSafeInteger(Number(x)) && Number(x) >= 0 ? Number(x) : null;
  const pair = x => String(x).padStart(2, "0");
  const code = (x,max) => digits(x) && String(x).trim().length<=2 && +x>=1 && +x<=max ? pair(+x) : null;
  const numbered = x => money(x) > 0 ? String(Number(x)) : null;
  const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
  const billed = ["consultas","procedimientos","medicamentos","otrosServicios"];
  const services = new Set([...billed,"urgencias","hospitalizacion","recienNacidos"]);
  const supported = ["01","02","03","05"];
  const forbidden = new Set(["constructor","prototype","__proto__"]);

  // JSON.parse acepta claves repetidas y redondea números. Evitar pérdidas antes de exportar.
  function parse(input) {
    if(typeof input!=="string" || input.length>25*1024*1024) throw Error("El JSON supera el límite de 25 MB.");
    const raw=input.replace(/^\uFEFF/,"");
    let data;
    try { data=JSON.parse(raw); } catch(e) {
      const at=e.message.match(/position (\d+)/i);
      const line=at?raw.slice(0,+at[1]).split("\n").length:null;
      throw Error("Sintaxis JSON inválida"+(line?" cerca de la línea "+line:"")+". Revisa el archivo en el editor avanzado.");
    }
    if(!object(data)) throw Error("Se necesita un objeto JSON de RIPS con usuarios.");
    const stack=[];
    const tokens=/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?|[\[\]{}]/g;
    for(const match of raw.matchAll(tokens)){
      const t=match[0];
      if(t==="{"||t==="["){
        if(stack.length>=64)throw Error("La estructura del JSON es demasiado profunda.");
        stack.push(t==="{"?new Set():null);
      } else if(t==="}"||t==="]")stack.pop();
      else if(t[0]==='"'){
        let i=match.index+t.length;
        while(/\s/.test(raw[i]||""))i++;
        if(raw[i]!==":")continue;
        const k=JSON.parse(t), keys=stack.at(-1);
        if(forbidden.has(k)||keys.has(k))throw Error("Hay claves repetidas o no admitidas en el JSON. Revisa el origen.");
        keys.add(k);
      } else {
        const n=Number(t);
        if(!Number.isFinite(n)||(Number.isInteger(n)&&!Number.isSafeInteger(n))||
           (/[Ee]/.test(t))||String(n)!==t.replace(/(\.\d*?[1-9])0+$|\.0+$/,"$1"))
          throw Error("Hay un número que podría perder precisión al reescribir el JSON. Revisa el archivo de origen.");
      }
    }
    return data;
  }

  const unique=(array,key)=>{
    const m=new Map();
    for(const item of Array.isArray(array)?array:[]){
      const k=key(item);
      if(k)m.set(k,m.has(k)?null:item);
    }
    return m;
  };
  const userKey=u=>object(u)&&text(u.tipoDocumentoIdentificacion)&&text(u.numDocumentoIdentificacion)
    ?JSON.stringify([u.tipoDocumentoIdentificacion,u.numDocumentoIdentificacion]):null;
  const serviceKey=s=>object(s)?numbered(s.consecutivo):null;
  const identity=d=>object(d)&&text(d.numFactura)&&text(d.numDocumentoIdObligado);
  function validRef(d,ref){
    return identity(d)&&identity(ref)&&["numFactura","numDocumentoIdObligado","tipoNota","numNota"].every(k=>d[k]===ref[k])
      &&Array.isArray(ref.usuarios)&&ref.usuarios.length>0;
  }
  function matchesService(s,t){
    if(!object(t)||!serviceKey(s)||serviceKey(s)!==serviceKey(t))return false;
    const codes=["codConsulta","codProcedimiento","codTecnologiaSalud","codMedicamento","codServicio"],
      dates=["fechaInicioAtencion","fechaDispensAdmon","fechaSuministroTecnologia","fechaEgreso","fechaDispensacion"];
    return codes.some(k=>text(s[k])) && dates.some(k=>text(s[k])) &&
      [...codes,...dates,"codPrestador","numAutorizacion","idMIPRES","numFEVPagoModerador"].every(k=>(s[k]??null)===(t[k]??null)) &&
      money(s.valorPagoModerador)!==null && money(s.valorPagoModerador)===t.valorPagoModerador;
  }
  function validDate(s){
    if(!/^\d{4}-\d\d-\d\d$/.test(s))return false;
    const date=new Date(s+"T00:00:00Z");
    return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===s;
  }
  function sameInvoice(d,xml){
    return identity(d)&&!d.tipoNota&&!d.numNota&&xml.kind==="Invoice"&&xml.id===d.numFactura&&xml.issuer===d.numDocumentoIdObligado;
  }
  // Solo evidencia explícita de la misma FEV. Nunca inferir un recaudo positivo por semejanza de importes.
  function xmlEvidence(data,xml){
    const byInvoice=new Map();
    if(!xml||!sameInvoice(data,xml))return byInvoice;
    const totals=new Map();
    for(const u of data.usuarios||[]){
      for(const g of billed){
        const arr=u?.servicios?.[g];
        if(!Array.isArray(arr))continue;
        for(const s of arr){
          const key=s?.numFEVPagoModerador;
          if(!text(key))continue;
          const n=money(s.valorPagoModerador);
          totals.set(key,n===null?NaN:(totals.get(key)??0)+n);
        }
      }
    }
    for(const item of xml.lines||[]){
      const {ref,value,kind}=item;
      if(!text(ref))continue;
      byInvoice.set(ref,byInvoice.has(ref)||!["01","02","03"].includes(kind)||!Number.isSafeInteger(value)||value<=0||
        value!==totals.get(ref)?null:kind);
    }
    return byInvoice;
  }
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

  function inspect(data, context={}){
    const pending=[], changes=[];
    let total=0,count=0;
    const issue=(path,msg,choices=[])=>{
      total++;
      if(pending.length<20000)pending.push({path,msg,choices,kind:"Revisar"});
    };
    const fix=(path,old,next,reason)=>{
      if(old===next)return;
      if(changes.length>=50000)throw Error("Se superaron 50.000 correcciones. Divide el lote en el sistema de origen.");
      changes.push({path,old,next,reason});
    };
    const result=()=>({pending,changes,total,services:count,users:Array.isArray(data.usuarios)?data.usuarios.length:0});
    if(!identity(data))issue("/numFactura","Verifica número de factura e identificación del obligado. Se esperan dos textos no vacíos.");
    if(!Array.isArray(data.usuarios)||!data.usuarios.length){
      issue("/usuarios","No hay usuarios. Verifica que cargaste el RIPS y no una respuesta CUV.");
      return result();
    }
    let ref=context.reference||null, xml=context.xml||null;
    if(ref&&!validRef(data,ref)){issue("/","La referencia no corresponde a esta factura, obligado y nota.");ref=null;}
    if(xml&&!sameInvoice(data,xml)){issue("/","El XML no identifica la misma factura y el mismo obligado. Revisa el soporte.");xml=null;}
    const c=Number(code(xml?.cover??context.cover,20)),p=Number(code(xml?.pay??context.pay,4));
    const row=matrix[c], types=row?row[1].map(pair):Array.from({length:14},(_,i)=>pair(i+1));
    const xmlProof=xmlEvidence(data,xml);
    const unresolvedXml=xml?.lines?.some(l=>l.kind!=="04"&&l.value!==0&&(!text(l.ref)||!xmlProof.get(l.ref)));
    if(unresolvedXml)issue("/","La referencia o el importe de un recaudo del XML no coincide de manera única con el RIPS.");
    const badConcept=xml?.lines?.some(x=>x.kind&&row&&!row[2].includes(+x.kind));
    const canInfer=!!xml&&!!row&&row[0].includes(p)&&![1,3].includes(c)&&!xml.ambiguous&&!unresolvedXml&&!badConcept;
    const noPayments=!context.xml&&!context.reference&&identity(data)&&!data.numNota&&!data.tipoNota&&
      data.usuarios.every(u=>object(u?.servicios)&&Object.entries(u.servicios).every(([group,rows])=>
        services.has(group)&&Array.isArray(rows)&&rows.every(s=>object(s)&&
          ((!billed.includes(group)&&!Object.hasOwn(s,"valorPagoModerador"))||
           (money(s.valorPagoModerador)===0&&s.numFEVPagoModerador===null)))));
    if(xml?.ambiguous)issue("/","La factura tiene datos de cobertura o modalidad contradictorios.");
    if(xml&&!c)issue("/","No se reconoció una cobertura única en el XML.");
    if(c&&!row)issue("/","Cobertura fuera de la matriz local. Requiere revisión con la tabla vigente.");
    if(c===1||c===3)issue("/","Comprueba la vigencia de la cobertura de la factura.");
    if((xml&&!p)||(p&&row&&!row[0].includes(p)))issue("/","Falta la modalidad del XML o no coincide con la cobertura.");
    if(badConcept)issue("/","El concepto de recaudo del XML requiere revisión frente a la cobertura.");
    const targets=unique(data.usuarios,userKey),refs=unique(ref?.usuarios,userKey);

    function checkIndex(entry,path,used){
      const n=numbered(entry.consecutivo),k=path+"/consecutivo";
      if(!n){issue(k,"Falta un consecutivo entero positivo. Revisa el orden en el origen.");return;}
      if(used.has(n))issue(k,"Consecutivo repetido. No se renumeró automáticamente.");
      used.add(n);
      if(typeof entry.consecutivo==="string")fix(k,entry.consecutivo,+n,"Consecutivo numérico sin cambiar el orden");
    }
    function normalizeAmount(s,key,path,required){
      if(!required&&!Object.hasOwn(s,key))return null;
      const value=money(s[key]);
      if(value===null){issue(path+"/"+key,"Falta un valor entero no negativo o hay separadores ambiguos. Verifica el importe.");return null;}
      if(typeof s[key]==="string")fix(path+"/"+key,s[key],value,"Mismo importe en formato numérico");
      return value;
    }
    const userNumbers=new Set();
    for(const [i,u] of data.usuarios.entries()){
      const base="/usuarios/"+i;
      if(!object(u)){issue(base,"Registro de usuario inválido.");continue;}
      checkIndex(u,base,userNumbers);
      const uk=userKey(u), targetUnique=uk&&targets.get(uk)===u;
      let evidence=targetUnique&&refs.get(uk);
      if(!uk)issue(base,"Falta el tipo o el número de documento como texto.");
      if(ref&&!evidence)issue(base,"No hay una coincidencia única por tipo y número de documento en el soporte.");
      let birth=u.fechaNacimiento;
      if(typeof birth==="string"&&/^\d{8}$/.test(birth)){
        const iso=birth.slice(0,4)+"-"+birth.slice(4,6)+"-"+birth.slice(6);
        if(validDate(iso)){fix(base+"/fechaNacimiento",birth,iso,"Misma fecha en formato AAAA-MM-DD");birth=iso;}
      }
      const validBirth=text(birth)&&validDate(birth)&&birth<=new Date().toISOString().slice(0,10);
      if(!validBirth)issue(base+"/fechaNacimiento","Fecha de nacimiento ausente, imposible o futura.");
      if(evidence&&(!validBirth||evidence.fechaNacimiento!==birth)){
        issue(base+"/fechaNacimiento","La fecha de nacimiento no coincide con la referencia. No se aplicaron sus códigos.");
        evidence=null;
      }
      const up=base+"/tipoUsuario", given=code(u.tipoUsuario,14);
      let desired=given,reason="Código de usuario en dos dígitos";
      if(evidence){
        const v=evidence.tipoUsuario;
        if(!text(v)||!types.includes(v)||context.xml&&!canInfer){
          issue(up,"El tipo de usuario del soporte requiere revisión frente a los datos de la factura.");
        }else {desired=v;reason="Tipo de usuario respaldado por el JSON verificado de la misma factura y persona";}
      }else if(!context.reference&&canInfer&&types.length===1&&targetUnique&&validBirth&&[5,8,10,15].includes(c)&&!types.includes(given)){
        desired=types[0];reason="Único tipo compatible con la cobertura "+pair(c)+" de la FEV coincidente";
      }
      if(!desired||!types.includes(desired)){
        issue(up,"Tipo de usuario inválido o incompatible. Adjunta un JSON verificado de la misma factura para confirmar la afiliación.",types);
      }else fix(up,u.tipoUsuario,desired,reason);

      if(!object(u.servicios)){issue(base+"/servicios","Estructura de servicios inválida.");continue;}
      let userServices=0;
      for(const [group,list] of Object.entries(u.servicios)){
        const section=base+"/servicios/"+group;
        if(!services.has(group)){issue(base+"/servicios","El grupo de servicios no se reconoce. Revisa el esquema.");continue;}
        if(!Array.isArray(list)){issue(section,"Se esperaba una lista de servicios.");continue;}
        const seen=new Set(),idx=unique(list,serviceKey),other=unique(evidence?.servicios?.[group],serviceKey);
        for(const [j,s] of list.entries()){
          const path=section+"/"+j;
          if(!object(s)){issue(path,"Servicio sin estructura válida.");continue;}
          userServices++;count++;checkIndex(s,path,seen);
          const bill=billed.includes(group);
          normalizeAmount(s,"vrServicio",path,bill);
          if(!bill&&!Object.hasOwn(s,"conceptoRecaudo"))continue;
          if(group==="consultas"&&!text(s.codConsulta))issue(path+"/codConsulta","Falta el código de consulta.");
          if(group==="procedimientos"&&!text(s.codProcedimiento))issue(path+"/codProcedimiento","Falta el código del procedimiento.");
          const amount=normalizeAmount(s,"valorPagoModerador",path,true);
          const recPath=path+"/conceptoRecaudo",receipt=s.numFEVPagoModerador;
          const standard=code(s.conceptoRecaudo,5);
          const groupException=c===16&&/^(8902|8903)/.test(String(s.codConsulta||s.codProcedimiento||""));
          const possible=supported.filter(x=>(!row||row[2].includes(+x))&&!(groupException&&x==="02")&&!(c===17&&x==="02"));
          const sk=serviceKey(s),rs=sk&&idx.get(sk)===s&&other.get(sk);
          const fromRef=rs&&matchesService(s,rs)?rs.conceptoRecaudo:undefined;
          const fromXml=amount>0&&text(receipt)?xmlProof.get(receipt):undefined;
          const proof=fromRef??fromXml;
          let rec=standard,why="Concepto de recaudo en dos dígitos",conflict=false;
          if(evidence&&(!rs||!matchesService(s,rs)||!possible.includes(fromRef)))conflict=true;
          if(fromXml===null||(fromRef&&fromXml&&fromXml!==fromRef))conflict=true;
          if(proof&&((context.xml&&!canInfer)||(context.reference&&!evidence)))conflict=true;
          if(proof&&(!possible.includes(proof)||(proof==="05"?amount!==0||!!receipt:!(amount>0))))conflict=true;
          if(conflict){
            issue(recPath,"El soporte no identifica un único servicio, importe y concepto compatibles. Comprueba el recaudo.");
          }else if(proof && !xml?.ambiguous){
            rec=proof;
            why=fromRef?"Mismo usuario, servicio, fecha, consecutivo, importe y factura de recaudo en la referencia":"La FEV coincide en obligado, factura, referencia e importe de recaudo";
          }else if(noPayments&&amount===0&&receipt===null&&possible.includes("05")&&
                   (!standard||standard==="04")&&group!=="medicamentos"&&bill){
            rec="05";why="Sin recaudo en el registro: valor cero y referencia de pago nula";
          }
          if(!rec||!possible.includes(rec)){
            issue(recPath,standard==="04"?"RVC092 · El 04 corresponde a anticipos en la FEV. Verifica el recaudo con el XML o el JSON de referencia.":"Recaudo ausente, inválido o incompatible. Adjunta la FEV o el JSON de referencia.",possible);
          }else {
            if(!conflict)fix(recPath,s.conceptoRecaudo,rec,why);
            if(rec==="05"){
              if(amount!==null&&amount!==0)issue(path+"/valorPagoModerador","El código 05 no concuerda con el importe. Se conserva el valor hasta comprobar el soporte.");
              if(receipt!==null){
                if(!conflict&&amount===0&&(receipt===undefined||receipt===""))fix(path+"/numFEVPagoModerador",receipt,null,"Sin recaudo ni referencia de pago");
                else issue(path+"/numFEVPagoModerador","Se indicó una referencia de pago con código 05. Revisa el soporte.");
              }
            }else {
              if(amount===0)issue(path+"/valorPagoModerador","Recaudo con importe cero. Comprueba el soporte y si corresponde a una orden con varios ítems.");
              if(receipt!==null&&!text(receipt))issue(path+"/numFEVPagoModerador","Revisa el formato de la factura del pago moderador.");
              if(c===16&&rec==="01")issue(recPath,"Verifica la excepción de cobertura 16 y recaudo 01 con la matriz vigente.");
              if(c===16&&rec==="02"&&!s.codConsulta&&!s.codProcedimiento)issue(recPath,"Verifica el grupo de tecnología para esta cuota moderadora.");
            }
          }
        }
      }
      if(!userServices)issue(base+"/servicios","No hay servicios válidos para este usuario.");
    }
    return result();
  }

  function correct(data,context={}){
    const before=inspect(data,context);
    const next=structuredClone(data);
    for(const change of before.changes){
      const keys=change.path.slice(1).split("/"),key=keys.pop();
      let parent=next;
      for(const k of keys){
        if(forbidden.has(k)||!Object.hasOwn(parent,k))throw Error("No se pudo comprobar el campo a corregir.");
        parent=parent[k];
      }
      if(!same(parent[key],change.old))throw Error("La copia cambió durante la verificación.");
      parent[key]=change.next;
    }
    const result=inspect(next,context);
    return {data:next,result,applied:before.changes};
  }

  function invoice(raw,level=0){
    if(level>1||typeof raw!=="string"||raw.length>25*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error("XML no admitido.");
    const x=new DOMParser().parseFromString(raw,"application/xml");
    const all=(el,key)=>[...el.getElementsByTagNameNS("*",key)];
    const direct=(el,key)=>[...el.children].filter(t=>t.localName===key);
    const sole=(el,key)=>{const l=direct(el,key);return l.length===1?l[0].textContent.trim():null;};
    const root=x.documentElement;
    if(!root||all(x,"parsererror").length)throw Error("XML inválido.");
    if(root.localName==="AttachedDocument"){
      const docs=all(root,"Description").filter(e=>e.parentNode?.localName==="ExternalReference"&&e.parentNode?.parentNode?.localName==="Attachment")
        .map(e=>e.textContent.trim()).filter(s=>/^(?:<\?xml[^>]*>\s*)?<(?:[\w.-]+:)?Invoice\b/.test(s));
      if(docs.length!==1)throw Error("Se necesita una única factura XML dentro de AttachedDocument.");
      return invoice(docs[0],level+1);
    }
    if(!["Invoice","CreditNote","DebitNote"].includes(root.localName))throw Error("No se reconoce una factura XML.");
    let ambiguous=false;
    const values=all(root,"Value");
    const field=(scheme,max)=>{
      const codes=[...new Set(values.filter(el=>el.getAttribute("schemeName")===scheme)
        .map(el=>code(el.getAttribute("schemeID"),max)))];
      if(codes.length>1||codes.includes(null))ambiguous=true;
      return codes.length===1&&codes[0]?+codes[0]:null;
    };
    const issuers=[...new Set(direct(root,"AccountingSupplierParty").flatMap(s=>all(s,"CompanyID"))
      .filter(e=>["PartyTaxScheme","PartyLegalEntity"].includes(e.parentNode.localName)).map(e=>e.textContent.trim()).filter(Boolean))];
    const lines=[];
    for(const billing of direct(root,"BillingReference")){
      const refs=direct(billing,"InvoiceDocumentReference");
      const ref=refs.length===1?sole(refs[0],"ID"):null;
      for(const line of direct(billing,"BillingReferenceLine")){
        const amounts=direct(line,"Amount");
        for(const item of amounts){
          const unit=item.getAttribute("currencyID"),amount=item.textContent.trim();
          const kind=code(item.getAttribute("currencyCodeListVersionID"),5);
          const value=unit==="COP"&&/^\d+(?:\.0{1,2})?$/.test(amount)?Number(amount):null;
          lines.push({ref,value,kind});
        }
      }
    }
    const cover=field("salud_cobertura.gc",20),pay=field("salud_modalidad_pago.gc",4);
    return {kind:root.localName,id:sole(root,"ID"),issuer:issuers.length===1?issuers[0]:null,cover,pay,
      ambiguous,lines,revenues:lines.map(l=>l.kind).filter(Boolean).map(Number)};
  }
  function state(report,applied=0){
    if(!report)return {tone:"error",title:"No se pudo validar"};
    if(report.total)return {tone:"warning",title:applied?"Corrección parcial":"Requiere revisión"};
    if(report.changes.length)return {tone:"ready",title:"Hay errores corregibles"};
    return {tone:"success",title:applied?"Corrección exitosa":"Carga exitosa"};
  }
  return Object.freeze({matrix,parse,invoice,sameInvoice,validRef,inspect,correct,state});
})();
if(typeof module!=="undefined"&&module.exports)module.exports=RipsLocal;
