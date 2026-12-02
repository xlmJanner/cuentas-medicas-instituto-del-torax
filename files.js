/* Lectura y escritura local de tablas. No realiza peticiones de red. */
(() => {
  "use strict";
  const {MAX_ROWS,MAX_COLS,str} = globalThis.MedEngine;
  const utf8 = new TextEncoder();
  const MAX_FILE=30*1024*1024, MAX_XML=96*1024*1024;
  function decode(buffer) {
    const bytes=new Uint8Array(buffer);
    if(bytes[0]===255 && bytes[1]===254)return new TextDecoder("utf-16le").decode(bytes);
    if(bytes[0]===254 && bytes[1]===255)return new TextDecoder("utf-16be").decode(bytes);
    try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
    catch{return new TextDecoder("windows-1252").decode(bytes);}
  }
  function delimiter(text) {
    const candidates=[";",",","\t","|"], counts=[], row=()=>candidates.map(()=>0);
    let counters=row(),quoted=false;
    for(let i=0;i<text.length && counts.length<16;i++){
      const c=text[i];
      if(c==='"'){if(quoted && text[i+1]==='"')i++;else quoted=!quoted;continue;}
      if(quoted)continue;
      if(c==="\n"||c==="\r"){if(counters.some(Boolean))counts.push(counters);counters=row();if(c==="\r" && text[i+1]==="\n")i++;continue;}
      const j=candidates.indexOf(c); if(j>=0)counters[j]++;
    }
    if(counters.some(Boolean))counts.push(counters);
    if(!counts.length)return ";";
    const scores=candidates.map((_,i)=>{
      const freq=new Map(); for(const c of counts)if(c[i])freq.set(c[i],(freq.get(c[i])||0)+1);
      let score=0;for(const [n,k] of freq)score=Math.max(score,k*1000+Math.min(n,50));
      return score+(counts[0][i]?100:0);
    });
    return candidates[scores.indexOf(Math.max(...scores))];
  }
  function parseCSV(input, sep) {
    let text=input.replace(/^\uFEFF/,"");
    const directive=text.match(/^sep=(.)\r?\n/i);
    if(directive){sep=sep||directive[1];text=text.slice(directive[0].length);}
    sep=sep||delimiter(text);
    let value="",cells=[],quoted=false,after=false;
    const rows=[];
    function pushCell(){if(cells.length>=MAX_COLS)throw Error("El archivo supera las 512 columnas. Revisa el separador.");cells.push(value);value="";after=false;}
    function pushRow(){pushCell();rows.push(cells);cells=[];if(rows.length>MAX_ROWS+200)throw Error("El archivo supera el límite de filas. Divide la base e inténtalo de nuevo.");}
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;after=true;}}else value+=c;continue;}
      if(c===sep){pushCell();continue;}
      if(c==="\r"||c==="\n"){if(c==="\r" && text[i+1]==="\n")i++;pushRow();continue;}
      if(after){if(c===" "||c==="\t")continue;throw Error("Hay texto después del cierre de comillas en la fila "+(rows.length+1)+". Verifica el separador y las comillas.");}
      if(c==='"' && !value.length){quoted=true;continue;}
      value+=c;
    }
    if(quoted)throw Error("El archivo contiene un campo con comillas sin cerrar. Revisa la fila "+(rows.length+1)+".");
    if(value!==""||cells.length||after)pushRow();
    return rows;
  }
  function zipDirectory(buffer) {
    const bytes=new Uint8Array(buffer),v=new DataView(buffer),min=Math.max(0,bytes.length-65557);
    let end=bytes.length-22;
    for(;end>=min;end--)if(v.getUint32(end,true)===0x06054b50 && end+22+v.getUint16(end+20,true)===bytes.length)break;
    if(end<min)throw Error("El archivo no es un libro XLSX válido o está protegido con contraseña.");
    const count=v.getUint16(end+10,true);let offset=v.getUint32(end+16,true);
    if(count>10000 || offset>=end)throw Error("No se pudo leer el directorio del libro de Excel.");
    const entries=new Map();
    for(let i=0;i<count;i++){
      if(offset+46>bytes.length || v.getUint32(offset,true)!==0x02014b50)throw Error("La estructura del libro está incompleta.");
      const len=v.getUint16(offset+28,true),extra=v.getUint16(offset+30,true),comment=v.getUint16(offset+32,true);
      const path=new TextDecoder().decode(bytes.subarray(offset+46,offset+46+len));
      entries.set(path,{flags:v.getUint16(offset+8,true),method:v.getUint16(offset+10,true),packed:v.getUint32(offset+20,true),size:v.getUint32(offset+24,true),offset:v.getUint32(offset+42,true)});
      offset+=46+len+extra+comment;
    }
    async function read(path) {
      const e=entries.get(path);if(!e)throw Error("Falta un componente del libro de Excel.");
      if(e.flags&1)throw Error("Guarda una copia del libro sin contraseña para importarlo.");
      if(e.size>MAX_XML)throw Error("La hoja descomprimida es muy grande. Divide el archivo o guárdalo como CSV.");
      const p=e.offset;
      if(p+30>bytes.length||v.getUint32(p,true)!==0x04034b50)throw Error("El archivo XLSX está dañado.");
      const start=p+30+v.getUint16(p+26,true)+v.getUint16(p+28,true);
      if(start+e.packed>bytes.length)throw Error("El libro de Excel está incompleto.");
      const data=bytes.subarray(start,start+e.packed);
      if(e.method===0){if(data.length!==e.size)throw Error("El libro de Excel está incompleto.");return data;}
      if(e.method!==8||typeof DecompressionStream==="undefined")throw Error("Este navegador no puede descomprimir el libro. Usa un navegador actualizado o carga un CSV.");
      const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const out=new Uint8Array(e.size);let total=0;
      for(;;){const chunk=await reader.read();if(chunk.done)break;if(total+chunk.value.length>e.size){await reader.cancel();throw Error("El tamaño de la hoja es incoherente.");}out.set(chunk.value,total);total+=chunk.value.length;}
      if(total!==e.size)throw Error("No se pudo descomprimir toda la hoja.");return out;
    }
    return {entries,read};
  }
  const all=(node,name)=>Array.from(node.getElementsByTagNameNS("*",name));
  const one=(node,name)=>node.getElementsByTagNameNS("*",name)[0];
  function xmlFrom(bytes) {
    const text=decode(bytes);
    if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error("El libro contiene una declaración XML incompatible.");
    const doc=new DOMParser().parseFromString(text,"application/xml");
    if(one(doc,"parsererror"))throw Error("No se pudo interpretar una de las hojas. Guarda el libro de nuevo como XLSX.");
    return doc;
  }
  function resolvePath(parent,target) {
    const parts=(target.startsWith("/") ? [] : parent.split("/").slice(0,-1));
    for(const p of target.split("/")){if(p==="..")parts.pop();else if(p && p!==".")parts.push(p);}
    return parts.join("/");
  }
  function plainNumber(v) {
    const m=v.match(/^(-?)(\d+)(?:\.(\d*))?[eE]([+-]?\d+)$/);if(!m)return v;
    const digits=m[2]+(m[3]||""),pos=m[2].length+Number(m[4]);
    if(Math.abs(pos)>325)return v;
    if(pos<=0)return m[1]+"0."+"0".repeat(-pos)+digits;
    return m[1]+(pos>=digits.length ? digits.padEnd(pos,"0") : digits.slice(0,pos)+"."+digits.slice(pos));
  }
  const dateIds=new Set([14,15,16,17,18,19,20,21,22,27,28,29,30,31,32,33,34,35,36,45,46,47,50,51,52,53,54,55,56,57,58]);
  function formatStyle(id,code="") {
    const mask=code.split(";")[0].replace(/"[^"]*"|\\.|\[[^\]]*\]/g,"");
    const isDate=dateIds.has(id)||/[yd]/i.test(mask)||/[hs]/i.test(mask);
    const hasTime=/[hs]/i.test(mask)||[18,19,20,21,22,32,33,45,46,47,55,56].includes(id);
    const onlyTime=hasTime && !/[yd]/i.test(mask) && (id!==22);
    return {isDate,hasTime,onlyTime,zeros:/^0{2,}$/.test(mask)?mask.length:0};
  }
  function serialDate(value,date1904,style) {
    const n=Number(value);if(!Number.isFinite(n))return value;
    const day=Math.floor(n),seconds=Math.min(86399,Math.round((n-day)*86400));
    const time=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(v=>String(v).padStart(2,"0")).join(":");
    if(style.onlyTime)return time;
    const d=new Date((date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,day<60?31:30))+day*86400000);
    if(!Number.isFinite(d.getTime()))return value;
    const date=!date1904&&day===60?"1900-02-29":d.toISOString().slice(0,10);
    return date+(style.hasTime?" "+time:"");
  }
  function textContent(node) {
    if(!node)return "";
    return all(node,"t").filter(t=>t.parentNode?.localName!=="rPh").map(t=>t.textContent).join("");
  }
  async function readWorkbook(buffer) {
    const zip=zipDirectory(buffer), xml=async path=>xmlFrom(await zip.read(path));
    let book="xl/workbook.xml";
    if(zip.entries.has("_rels/.rels")){
      const primary=all(await xml("_rels/.rels"),"Relationship").find(r=>r.getAttribute("Type")?.endsWith("/officeDocument") && r.getAttribute("TargetMode")!=="External");
      if(primary)book=resolvePath("",primary.getAttribute("Target"));
    }
    const doc=await xml(book),dir=book.split("/").slice(0,-1);
    const rels=all(await xml([...dir,"_rels",book.split("/").pop()+".rels"].join("/")),"Relationship").filter(r=>r.getAttribute("TargetMode")!=="External");
    const part=r=>resolvePath(book,r.getAttribute("Target")),byKind=k=>rels.find(r=>r.getAttribute("Type")?.endsWith("/"+k));
    const sheets=all(doc,"sheet").map(s=>{
      const id=Array.from(s.attributes).find(a=>a.localName==="id")?.value;
      const r=rels.find(rel=>rel.getAttribute("Id")===id && rel.getAttribute("Type")?.endsWith("/worksheet"));
      return r?{name:s.getAttribute("name"),path:part(r)}:null;
    }).filter(Boolean);
    if(!sheets.length)throw Error("El libro no tiene hojas de cálculo disponibles.");
    const ss=byKind("sharedStrings"),st=byKind("styles");
    const shared=ss?all(await xml(part(ss)),"si").map(textContent):[];
    let styles=[];
    if(st){
      const sd=await xml(part(st)),formats=new Map(all(sd,"numFmt").map(x=>[+x.getAttribute("numFmtId"),x.getAttribute("formatCode")||""]));
      const cell=one(sd,"cellXfs");
      if(cell)styles=all(cell,"xf").map(x=>{const id=+x.getAttribute("numFmtId");return formatStyle(id,formats.get(id));});
    }
    const uses1904=/^(1|true)$/i.test(one(doc,"workbookPr")?.getAttribute("date1904")||"");
    async function sheet(index) {
      const sx=await xml(sheets[index].path), rows=[];
      const data=one(sx,"sheetData");if(!data)return rows;
      let previous=0, formulas=0,total=0;
      for(const r of all(data,"row")){
        const n=+(r.getAttribute("r")||previous+1);previous=n;
        const values=[];let last=-1;
        for(const c of Array.from(r.children)){
          if(c.localName!=="c")continue;
          const raw=one(c,"v")?.textContent||"",t=c.getAttribute("t"),style=styles[+c.getAttribute("s")||0]||{};
          const col=c.getAttribute("r")?.match(/^([A-Z]+)\d+$/i)?.[1];
          const i=col?Array.from(col.toUpperCase()).reduce((a,l)=>26*a+l.charCodeAt(0)-64,0)-1:last+1;last=i;
          let v=raw;
          if(t==="s")v=shared[+raw]||"";
          else if(t==="inlineStr")v=textContent(one(c,"is"));
          else if(t==="b")v=raw==="1"?"VERDADERO":"FALSO";
          else if(!t||t==="n"){
            if(raw!=="" && style.isDate)v=serialDate(raw,uses1904,style);
            else if(raw!=="" && style.zeros && /^\d+$/.test(raw))v=raw.padStart(style.zeros,"0");
            else if(raw!==""){const canonical=plainNumber(raw);v=canonical.replace(".",",");(values.numeric??={})[i]=canonical;}
          }
          if(one(c,"f") && !raw)formulas++;
          if(v==="")continue;
          if(i<0 || i>=MAX_COLS || n<1||n>MAX_ROWS+200||++total>4000000)throw Error("La hoja supera el límite de filas, columnas o celdas. Divide la base antes de cargarla.");
          values[i]=v;
        }
        if(values.length)rows[n-1]=values;
      }
      rows.formulas=formulas;return rows;
    }
    return {sheets:sheets.map(s=>s.name),sheet};
  }
  async function openFile(file) {
    if(!file?.size)throw Error("El archivo está vacío.");
    if(file.size>MAX_FILE)throw Error("El archivo supera los 30 MB. Divide la base en archivos más pequeños.");
    const ext=file.name.split(".").pop().toLowerCase();
    if(!["xlsx","csv","tsv","txt"].includes(ext))throw Error("Selecciona un archivo XLSX, CSV, TSV o TXT. Para un libro XLS, guárdalo primero como XLSX.");
    const buffer=await file.arrayBuffer();
    if(ext==="xlsx")return {...await readWorkbook(buffer),type:"xlsx"};
    const text=decode(buffer);
    if(text.includes("\u0000"))throw Error("El archivo de texto tiene una codificación incompatible. Guárdalo como CSV UTF-8.");
    return {type:"csv",sheets:[],sheet:async (_i,sep)=>parseCSV(text,sep||(ext==="tsv"?"\t":undefined))};
  }
  function csvValue(val) {
    let v=str(val);
    if(/^[\s\uFEFF]*[=+\-@]/.test(v)||/^[\t\r\n]/.test(v))v="'"+v;
    return '"'+v.replace(/"/g,'""')+'"';
  }
  function csvReport(rows) {
    const chunks=["\uFEFF"];let buffer="";
    for(const row of rows){buffer+=row.map(csvValue).join(";")+"\r\n";if(buffer.length>262144){chunks.push(buffer);buffer="";}}
    chunks.push(buffer);return new Blob(chunks,{type:"text/csv;charset=utf-8"});
  }
  const xmlSafe=v=>str(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
  function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
  function storeZip(files){
    const chunks=[],central=[];let offset=0;
    for(const [name,content] of files){
      const data=utf8.encode(content),filename=utf8.encode(name),checksum=crc(data);
      const local=new Uint8Array(30+filename.length),lv=new DataView(local.buffer);
      lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(12,33,true);
      lv.setUint32(14,checksum,true);lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,filename.length,true);local.set(filename,30);
      const c=new Uint8Array(46+filename.length),cv=new DataView(c.buffer);
      cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(14,33,true);
      cv.setUint32(16,checksum,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,filename.length,true);cv.setUint32(42,offset,true);c.set(filename,46);
      chunks.push(local,data);central.push(c);offset+=local.length+data.length;
    }
    const length=central.reduce((a,c)=>a+c.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);
    ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);ev.setUint32(12,length,true);ev.setUint32(16,offset,true);
    return new Blob([...chunks,...central,end],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  }
  function colName(index){let name="";for(let n=index+1;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+((n-1)%26))+name;return name;}
  function xlsxReport(rows) {
    const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rels="http://schemas.openxmlformats.org/package/2006/relationships",docRels="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const sheet=['<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols><col min="1" max="16384" width="23" customWidth="1"/></cols><sheetData>'];
    let n=0,last="A";const names=[];
    for(const row of rows){n++;if(n===1){last=colName(row.length-1);for(let i=0;i<row.length;i++)names.push(colName(i));}
      const cells=row.map((v,i)=>'<c r="'+names[i]+n+'" t="inlineStr"><is><t xml:space="preserve">'+xmlSafe(v)+'</t></is></c>');
      sheet.push('<row r="'+n+'">'+cells.join("")+'</row>');
    }
    sheet.push('</sheetData><autoFilter ref="A1:'+last+n+'"/></worksheet>');
    return storeZip([
      ["[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
      ["_rels/.rels",'<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+docRels+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ["xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="'+docRels+'"><sheets><sheet name="Conciliación" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ["xl/_rels/workbook.xml.rels",'<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+docRels+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      ["xl/worksheets/sheet1.xml",sheet.join("")]]);
  }
  const api={openFile,parseCSV,delimiter,decode,csvReport,xlsxReport,readWorkbook};
  globalThis.MedFiles=api;if(typeof module!=="undefined" && module.exports)module.exports=api;
})();
