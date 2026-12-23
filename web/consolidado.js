/* Tablas dinámicas de especialistas. Procesamiento local del libro en memoria. */
"use strict";
const Consolidado=(()=>{
  const {zipDirectory,xmlFrom,resolvePath,textContent,formatStyle}=MedFiles.ooxml;
  const {colName}=MedFiles;
  const months="ENERO FEBRERO MARZO ABRIL MAYO JUNIO JULIO AGOSTO SEPTIEMBRE OCTUBRE NOVIEMBRE DICIEMBRE".split(" ");
  const plans=["PARTICULAR","POLIZA","PAC","UNISALUD"];
  const labels=["Particular","Póliza","Plan Complementario (PAC)","Unisalud"];
  const specialties=["DERMATOLOGICA","MEDICINA INTERNA","PSICOLOGICA","GINECOLOGO","NUTRICION Y DIETET",
    "PEDIATRA","MEDICO GENERAL","OBSTETRA","NEUMOLOGO"].map(x=>"CONSULTA "+x);
  const norm=v=>MedEngine.fold(v).toUpperCase();
  const blank=x=>x==null||String(x).trim()==="";
  const planOf=name=>{
    const key=norm(name).replace(/ 2026$/,"");
    return key==="PLAN COMPLEMENTARIO"?"PAC":key;
  };
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const templateError="Conserva las cuatro tablas dinámicas del libro original en CONSOLIDADO 2026.";
  function monthIndex(value){
    const s=norm(value).replace(/\.$/,"");
    if(/^0?[1-9]$|^1[0-2]$/.test(s))return Number(s)-1;
    if(s==="NOVIEMRE")return 10;
    if(s==="SETIEMBRE"||s==="SEPT")return 8;
    return months.findIndex(m=>s===m||s===m.slice(0,3));
  }
  // Una orden vacía no aumenta la cantidad. El importe sí participa en la suma.
  const series=()=>Array.from({length:13},()=>({count:null,cents:null}));
  function summarize(plan,rows){
    const details=new Map(),total=series();
    let last=-1,withoutOrder=0,amountsMissing=0;
    for(const {month,key,order,amount,where,hidden} of rows){
      assert(month>=0&&month<12,where+"Revisa la columna MES.");
      last=Math.max(month,last);
      if(!key){
        assert(blank(order)&&amount==null,where+"Falta la descripción del servicio.");
        continue; // Mes sin movimiento en Unisalud.
      }
      if(plan==="PARTICULAR"?!specialties.includes(key):hidden)continue;
      if(!details.has(key))details.set(key,series());
      if(blank(order))withoutOrder++;
      if(amount==null)amountsMissing++;
      const cents=amount==null?null:Math.round(amount*100);
      assert(cents==null||(Number.isSafeInteger(cents)&&Math.abs(amount*100-cents)<0.001),
        where+"Revisa VALOR BRUTO. Usa un número con máximo dos decimales.");
      for(const group of [details.get(key),total])for(const i of [month,12]){
        const item=group[i];
        if(!blank(order))item.count=(item.count??0)+1;
        if(cents!=null){
          item.cents=(item.cents??0)+cents;
          assert(Number.isSafeInteger(item.cents),where+"El total supera la precisión admitida.");
        }
      }
    }
    return {details,total,last,withoutOrder,amountsMissing};
  }

  const all=(el,tag)=>Array.from(el.getElementsByTagNameNS("*",tag));
  const child=(el,tag)=>Array.from(el?.children||[]).find(e=>e.localName===tag);
  const children=(el,tag)=>Array.from(el?.children||[]).filter(e=>e.localName===tag);
  const attr=(el,k)=>el?.getAttribute(k);
  const on=(el,k)=>["1","true"].includes(attr(el,k));
  const relId=el=>Array.from(el?.attributes||[]).find(x=>x.localName==="id")?.value;
  const escapeAttr=v=>String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/\n/g,"&#10;").replace(/\r/g,"&#13;").replace(/\t/g,"&#9;");
  function set(el,attrs){
    for(const [name,value] of Object.entries(attrs)){
      if(value==null)el.removeAttribute(name);else el.setAttribute(name,String(value));
    }
    return el;
  }
  function add(parent,tag,attrs={}){
    const node=parent.ownerDocument.createElementNS(parent.namespaceURI,tag);
    parent.appendChild(node);
    return set(node,attrs);
  }
  function list(node){
    assert(node,templateError);node.replaceChildren();return node;
  }
  const counted=node=>set(node,{count:node.childElementCount});
  function serialize(root){
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'+new XMLSerializer().serializeToString(root);
  }
  const colIndex=ref=>Array.from(ref.match(/^[A-Z]+/i)?.[0]?.toUpperCase()||"").reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1;
  function rect(ref){
    const m=String(ref).replace(/\$/g,"").match(/^A(\d+):([A-Z]+)(\d+)$/);
    assert(m,templateError);
    return {first:+m[1],width:colIndex(m[2])+1,end:+m[3]};
  }
  function xmlValue(cell,strings){
    const value=child(cell,"v")?.textContent,type=attr(cell,"t")||"n";
    if(type==="inlineStr")return textContent(child(cell,"is"));
    if(!value)return null;
    if(type==="s"){
      assert(strings[+value]!=null,"Una celda tiene una referencia de texto inválida.");
      return strings[+value];
    }
    if(type==="n")return Number(value);
    if(type==="b")return value==="1";
    return value;
  }

  async function openBook(file){
    assert(file?.size&&/\.xlsx$/i.test(file.name),"Selecciona el libro de especialistas en formato .xlsx.");
    assert(file.size<=30*1024*1024,"El libro supera los 30 MB que admite el portal.");
    const zip=zipDirectory(await file.arrayBuffer());
    let bytes=0;
    for(const [name,e] of zip.entries){
      assert(!/^(?:\/|[a-z]:)|\\|(?:^|\/)\.\.(?:\/|$)|^_xmlsignatures\/|vbaProject\.bin$/i.test(name)&&!(e.flags&1)&&[0,8].includes(e.method),
        "Usa un libro XLSX sin protección, firmas ni macros.");
      bytes+=e.size;
    }
    assert(bytes<=160*1024*1024,"El libro descomprimido es demasiado grande.");
    const get=async path=>{
      assert(path&&zip.entries.has(path),"El archivo está incompleto. Usa el libro de especialistas con sus tablas dinámicas.");
      return xmlFrom(await zip.read(path)).documentElement;
    };
    const relations=async path=>{
      const relPath=path.replace(/([^/]+)$/,"_rels/$1.rels");
      if(!zip.entries.has(relPath))return [];
      return children(await get(relPath),"Relationship").filter(n=>attr(n,"TargetMode")!=="External").map(n=>({
        id:attr(n,"Id"),kind:attr(n,"Type").split("/").pop(),path:resolvePath(path,attr(n,"Target"))
      }));
    };
    const workbook=await get("xl/workbook.xml"),rels=await relations("xl/workbook.xml");
    const part=(kind,el)=>rels.find(r=>r.kind===kind&&(!el||r.id===relId(el)))?.path;
    const sheets=all(workbook,"sheet").map(s=>({name:attr(s,"name"),path:part("worksheet",s)}));
    const target=sheets.find(s=>norm(s.name)==="CONSOLIDADO 2026");
    assert(target?.path,"No se encontró la hoja CONSOLIDADO 2026. Selecciona el libro completo de especialistas.");
    const pivots=(await relations(target.path)).filter(r=>r.kind==="pivotTable");
    assert(pivots.length===4,templateError);
    const paths=new Set(pivots.map(p=>p.path)),owners=new Set(),recordsUsed=new Set(),tables=[];
    for(const {path} of pivots){
      const pt=await get(path);
      const cachePath=(await relations(path)).find(r=>r.kind==="pivotCacheDefinition")?.path;
      const id=attr(pt,"cacheId"),entry=all(workbook,"pivotCache").find(n=>attr(n,"cacheId")===id);
      assert(entry&&cachePath&&part("pivotCacheDefinition",entry)===cachePath&&!owners.has(cachePath),templateError);
      const cache=await get(cachePath),source=child(child(cache,"cacheSource"),"worksheetSource");
      const recordPath=(await relations(cachePath)).find(r=>r.kind==="pivotCacheRecords")?.path;
      assert(recordPath&&zip.entries.has(recordPath)&&!recordsUsed.has(recordPath)&&source,templateError);
      owners.add(cachePath);recordsUsed.add(recordPath);
      const name=attr(source,"sheet"),plan=planOf(name),sheet=sheets.find(s=>norm(s.name)===norm(name));
      assert(sheet?.path&&plans.includes(plan)&&!tables.some(t=>t.plan===plan),
        "Revisa las hojas de origen de 2026. Se necesitan Particular, Póliza, PAC y Unisalud.");
      const loc=rect(attr(child(pt,"location"),"ref"));
      assert(loc.first>=2&&loc.end>=loc.first+3&&loc.width>=5&&loc.width<=27&&loc.width%2===1&&
        +attr(child(pt,"location"),"firstDataRow")===3,templateError);
      tables.push({plan,name,pt,path,cache,source,cachePath,recordPath,sheet,loc,id});
    }
    for(const name of zip.entries.keys()){
      if(!/^xl\/pivotTables\/[^/]+\.xml$/i.test(name)||paths.has(name))continue;
      const other=await get(name);
      assert(!tables.some(t=>t.id===attr(other,"cacheId")),"Otra tabla comparte los datos de este informe. Usa el libro con las tablas independientes.");
    }
    const sstPath=part("sharedStrings"),sharedBytes=sstPath?await zip.read(sstPath):null;
    const sst=sharedBytes?xmlFrom(sharedBytes).documentElement:null;
    const strings=children(sst,"si").map(textContent),index=new Map(strings.map((s,i)=>[s,i]));
    const styles=part("styles")?await get(part("styles")):null;
    const masks=new Map(children(child(styles,"numFmts"),"numFmt").map(n=>[+attr(n,"numFmtId"),attr(n,"formatCode")]));
    const dates=children(child(styles,"cellXfs"),"xf").map(n=>{
      const id=+attr(n,"numFmtId");return formatStyle(id,masks.get(id)).isDate;
    });
    return {zip,get,output:await get(target.path),target:target.path,strings,index,sstPath,sst,sharedBytes,dates,
      epoch1904:on(child(workbook,"workbookPr"),"date1904"),tables:tables.sort((a,b)=>a.loc.first-b.loc.first)};
  }

  // Leer los campos reales de la tabla aunque su rango termine en un mes anterior.
  function axes(table){
    const {pt,cache,source,plan}=table;
    const fields=children(child(cache,"cacheFields"),"cacheField");
    const pfields=children(child(pt,"pivotFields"),"pivotField");
    const row=children(child(pt,"rowFields"),"field"),col=children(child(pt,"colFields"),"field");
    const data=children(child(pt,"dataFields"),"dataField"),range=rect(attr(source,"ref"));
    // En el libro anterior a noviembre quedó un campo de Póliza fuera del rango A:Q.
    if(plan==="POLIZA"&&range.width===17&&fields.length===18&&pfields.length===18&&
       norm(attr(fields[17],"name"))==="OBSERVACION"&&!attr(pfields[17],"axis")&&!on(pfields[17],"dataField")&&
       !all(pt,"reference").some(ref=>attr(ref,"field")==="17")){
      fields.pop().remove();pfields.pop().remove();
      counted(child(cache,"cacheFields"));counted(child(pt,"pivotFields"));
    }
    assert(fields.length===pfields.length&&range.width===fields.length&&range.width<=512&&
      row.length===1&&col.length===2&&attr(col[1],"x")==="-2"&&data.length===2&&
      attr(data[0],"subtotal")==="count"&&[null,"sum"].includes(attr(data[1],"subtotal"))&&
      !child(pt,"pageFields")&&!child(pt,"filters"),templateError);
    const d=+attr(row[0],"x"),m=+attr(col[0],"x"),q=+attr(data[0],"fld"),v=+attr(data[1],"fld");
    const names=fields.map(f=>norm(attr(f,"name")));
    assert(names[d]==="DESCRIPCION"&&names[m]==="MES"&&names[v]==="VALOR BRUTO"&&
      names[q]===(["PAC","POLIZA"].includes(plan)?"ORDEN CLINICA":"NUMERO ORDEN"),
      "Revisa los campos de "+table.name+". La tabla debe contar órdenes y sumar el valor bruto por mes y descripción.");
    function existing(n){
      const old=child(fields[n],"sharedItems");
      return children(child(pfields[n],"items"),"item").filter(i=>i.hasAttribute("x")).map(i=>{
        const value=attr(old?.children[+attr(i,"x")],"v");
        return {key:n===m?monthIndex(value):norm(value),hidden:on(i,"h")};
      });
    }
    return {fields,pfields,names,range,d,m,q,v,previous:existing(d),oldMonths:existing(m)};
  }
  function dateText(serial,epoch1904){
    const offset=epoch1904?24107:serial<60?25568:25569;
    return new Date(Math.round((serial-offset)*86400000)).toISOString().slice(0,19);
  }
  function readTable(book,table,sheet){
    const shape=axes(table),{range,fields,names,d,m,q,v,previous}=shape;
    const hidden=new Set(previous.filter(r=>r.hidden).map(r=>r.key));
    const rows=[],rawMonths=new Map(),rawDescriptions=new Map();
    let checked=false,last=range.first,hasBlank=false;
    for(const line of child(sheet,"sheetData").children){
      const n=+attr(line,"r");
      if(n<range.first)continue;
      const where=table.name+", fila "+n+". ";
      const values=Array(fields.length).fill(null),dates=new Set();
      for(const cell of line.children){
        if(cell.localName!=="c")continue;
        const c=colIndex(attr(cell,"r")||"");
        if(c<0||c>=fields.length)continue;
        let value=xmlValue(cell,book.strings);
        assert(attr(cell,"t")!=="e"&&(!child(cell,"f")||value!=null),where+"Revisa la celda "+colName(c)+n+" y guarda el Excel con las fórmulas calculadas.");
        if(typeof value==="number"){
          assert(Number.isFinite(value),where+"Revisa la columna "+colName(c)+".");
          if(book.dates[+attr(cell,"s")]&&c!==v&&c!==q&&c!==m&&value>=0&&value<=2958465){
            value=dateText(value,book.epoch1904);dates.add(c);
          }
        }else if(attr(cell,"t")==="d")dates.add(c);
        values[c]=value;
      }
      if(n===range.first){
        const mismatch=names.findIndex((name,i)=>name!==norm(values[i]));
        assert(mismatch<0,where+"Se esperaba el encabezado "+names[mismatch]+" en "+colName(mismatch)+". Conserva las columnas originales.");
        checked=true;continue;
      }
      if(values.every(blank))continue;
      assert(n>last&&n-range.first<=MedEngine.MAX_ROWS&&(n-range.first)*fields.length<=MedEngine.MAX_CELLS,
        table.name+" supera el límite de filas o contiene números de fila inválidos.");
      const month=monthIndex(values[m]),key=norm(values[d]),order=values[q];
      const amount=blank(values[v])?null:values[v];
      assert(typeof amount==="number"||amount===null,where+"Convierte VALOR BRUTO a un número de Excel.");
      if(n!==last+1)hasBlank=true;
      if(!rawMonths.has(month))rawMonths.set(month,values[m]);
      if(!rawDescriptions.has(key))rawDescriptions.set(key,key?String(values[d]):null);
      rows.push({n,month,key,order,amount,where,values,dates,hidden:hidden.has(key)});
      last=n;
    }
    assert(checked&&rows.length,"No hay registros en "+table.name+". Conserva la base acumulada con sus encabezados.");
    const stats=summarize(table.plan,rows);
    const order=table.plan==="PARTICULAR"?specialties:previous.map(r=>r.key);
    const keys=Array.from(new Set([...order,...rawDescriptions.keys()])).filter(k=>rawDescriptions.has(k));
    const visible=keys.filter(k=>stats.details.has(k)||(!k&&table.plan==="UNISALUD"));
    assert(visible.length,"No hay servicios que correspondan a la tabla de "+table.name+". Revisa las descripciones.");
    assert(visible.length<=2000,"Hay demasiadas descripciones distintas en "+table.name+". Revisa la columna DESCRIPCION.");
    Object.assign(table,shape,{rows,rawMonths,rawDescriptions,keys,visible,last,hasBlank,stats});
  }

  function fieldStats(){
    return {types:new Set(),integer:true,min:Infinity,max:-Infinity,start:null,end:null};
  }
  function typedValue(value,date,stat){
    const type=value==null?"m":date?"d":typeof value==="number"?"n":typeof value==="boolean"?"b":"s";
    stat.types.add(type);
    if(type==="m")return "<m/>";
    if(type==="n"){
      stat.min=Math.min(stat.min,value);stat.max=Math.max(stat.max,value);
      stat.integer=stat.integer&&Number.isInteger(value);
    }
    if(type==="d"){
      if(!stat.start||value<stat.start)stat.start=value;
      if(!stat.end||value>stat.end)stat.end=value;
    }
    return "<"+type+' v="'+(type==="b"?Number(value):escapeAttr(value))+'"/>';
  }
  function writeStats(node,{types,integer,min,max,start,end}){
    const number=types.has("n"),date=types.has("d"),missing=types.has("m"),string=types.has("s")||types.has("b");
    set(node,{containsSemiMixedTypes:missing||string?null:0,containsBlank:missing?1:null,
      containsNonDate:date&&!number&&!string?0:null,containsDate:date?1:null,
      containsString:string?null:0,containsMixedTypes:types.size-Number(missing)>1?1:null,
      containsNumber:number?1:null,containsInteger:number&&integer?1:null,
      minValue:number?min:null,maxValue:number?max:null,minDate:start,maxDate:end});
  }
  function cacheData(table,lastMonth){
    const {range,last,cache,source,fields,rows,m,d,keys,rawMonths,rawDescriptions,hasBlank}=table;
    const size=last-range.first;
    set(source,{ref:"A"+range.first+":"+colName(fields.length-1)+last});
    set(cache,{recordCount:size,refreshOnLoad:"0",invalid:"0",saveData:"1"});
    const axes=new Map(),stats=fields.map(fieldStats);
    const monthKeys=Array.from({length:lastMonth+1},(_,i)=>i);
    if(hasBlank)monthKeys.push(-1);
    const descKeys=keys.slice();
    if(hasBlank&&!descKeys.includes(""))descKeys.push("");
    for(let i=0;i<fields.length;i++){
      const field=fields[i],items=child(field,"sharedItems")||add(field,"sharedItems");
      list(items);items.removeAttribute("count");
      if(i!==m&&i!==d)continue;
      const dict=new Map();
      axes.set(i,dict);
      for(const key of i===m?monthKeys:descKeys){
        const value=i===m?(key===-1?null:rawMonths.get(key)??months[key]):rawDescriptions.get(key)??null;
        const included=i===m?rawMonths.has(key):rawDescriptions.has(key);
        const tag=value==null?"m":typeof value==="number"?"n":"s";
        typedValue(value,false,stats[i]);
        add(items,tag,{v:value,u:included?null:1});
        dict.set(key,dict.size);
      }
      counted(items);
    }
    const records=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<pivotCacheRecords xmlns="'+
      cache.namespaceURI+'" count="'+size+'">'];
    let pos=0;
    for(let n=range.first+1;n<=last;n++){
      const row=rows[pos]?.n===n?rows[pos++]:null;
      const parts=["<r>"];
      for(let j=0;j<fields.length;j++){
        if(axes.has(j)){
          const key=j===m?(row?.month??-1):(row?.key??"");
          const index=axes.get(j).get(key);
          assert(index!=null,templateError);
          parts.push('<x v="'+index+'"/>');
        }else parts.push(typedValue(row?.values[j]??null,row?.dates.has(j),stats[j]));
      }
      records.push(parts.join("")+"</r>");
    }
    records.push("</pivotCacheRecords>");
    fields.forEach((field,i)=>writeStats(child(field,"sharedItems"),stats[i]));
    return {axes,records:records.join("")};
  }

  function pivotFields(table,axes,lastMonth){
    const {pt,pfields,m,visible,rawMonths,previous,oldMonths}=table;
    const maps=new Map();
    for(const [index,dict] of axes){
      const isMonth=index===m;
      const field=pfields[index],items=list(child(field,"items"));
      const show=isMonth?Array.from({length:lastMonth+1},(_,i)=>i):visible;
      const positions=new Map(show.map((k,i)=>[k,i]));
      for(const key of dict.keys())if(!positions.has(key))positions.set(key,positions.size);
      const before=isMonth?oldMonths:previous;
      maps.set(index,before.map(x=>positions.get(x.key)));
      for(const [key,i] of positions){
        const alias=isMonth&&key>=0&&rawMonths.has(key)&&String(rawMonths.get(key))!==months[key]?months[key]:null;
        add(items,"item",{x:dict.get(key),h:i>=show.length?1:null,n:alias,m:isMonth&&key>=0&&!rawMonths.has(key)?1:null});
      }
      add(items,"item",{t:"default"});counted(items);
      set(field,{showAll:isMonth&&show.some(k=>!rawMonths.has(k))?1:0,sortType:null});
    }
    // Al cambiar el orden, conservar la referencia de cada formato a su elemento.
    const formats=child(pt,"formats");
    for(const format of children(formats,"format")){
      let keep=true;
      for(const ref of all(format,"reference")){
        const map=maps.get(+attr(ref,"field"));
        if(!map)continue;
        for(const x of children(ref,"x")){
          const next=map[+attr(x,"v")];
          if(next===undefined)keep=false;
          else set(x,{v:next});
        }
      }
      if(!keep)format.remove();
    }
    if(formats)counted(formats);
    const rows=list(child(pt,"rowItems")),cols=list(child(pt,"colItems"));
    visible.forEach((_,i)=>add(add(rows,"i"),"x",{v:i||null}));
    add(add(rows,"i",{t:"grand"}),"x");
    for(let i=0;i<=lastMonth;i++){
      const a=add(cols,"i");
      add(a,"x",{v:i||null});add(a,"x");
      add(add(cols,"i",{r:1,i:1}),"x",{v:1});
    }
    for(let i=0;i<2;i++)add(add(cols,"i",{t:"grand",i:i||null}),"x");
    counted(rows);counted(cols);
  }

  function fillCell(book,line,c,n,style,value){
    const cell=add(line,"c",{r:colName(c)+n,s:style});
    if(value==null)return;
    if(typeof value==="number"){
      assert(Number.isFinite(value),"Hay un total que Excel no puede representar.");
      add(cell,"v").textContent=String(value);
    }else if(book.index.has(value)){
      set(cell,{t:"s"});add(cell,"v").textContent=String(book.index.get(value));
    }else{
      set(cell,{t:"inlineStr"});
      const text=add(add(cell,"is"),"t");
      text.setAttributeNS("http://www.w3.org/XML/1998/namespace","xml:space","preserve");
      text.textContent=value;
    }
  }
  const cellsOf=line=>new Map(children(line,"c").map(c=>[colIndex(attr(c,"r")),c]));
  function writeSheet(book,lastMonth,changes){
    const {output,tables,strings}=book,sheetData=child(output,"sheetData");
    const original=children(sheetData,"row");
    assert(original.length<=10000&&!all(sheetData,"f").length,"Conserva las tablas de CONSOLIDADO 2026 sin fórmulas añadidas.");
    const rows=new Map(original.map(line=>[+attr(line,"r"),line]));
    const sharedCount=()=>all(sheetData,"c").filter(c=>attr(c,"t")==="s").length;
    const initial=sharedCount(),width=1+2*(lastMonth+2),lastCol=colName(width-1);
    const widths=child(output,"cols");
    if(widths&&width>tables[0].loc.width){
      const max=Math.max(0,...children(widths,"col").map(c=>+attr(c,"max")));
      for(let i=max+1;i<=width;i++)add(widths,"col",{min:i,max:i,width:17.5,customWidth:1});
    }
    let next=1,delta=0,highest=0,widest=width;
    const lineNumbers=new Map();
    const emit=(row,n)=>{
      set(row,{r:n});
      for(const c of row.children){
        if(c.localName!=="c")continue;
        const idx=colIndex(attr(c,"r"));
        set(c,{r:colName(idx)+n});widest=Math.max(widest,idx+1);
      }
      sheetData.appendChild(row);highest=Math.max(highest,n);
    };
    function copyUntil(stop){
      for(;next<stop;next++){
        const r=rows.get(next);
        if(r)emit(r.cloneNode(true),next+delta);
      }
    }
    list(sheetData);
    for(const table of tables){
      const {loc,visible,stats,pt,rawDescriptions}=table;
      const oldStart=loc.first,oldWidth=loc.width;
      assert(oldStart>=next&&loc.end<=10000&&rows.has(oldStart-1)&&rows.has(loc.end),templateError);
      copyUntil(oldStart-1);
      const start=oldStart+delta,end=start+3+visible.length;
      set(child(pt,"location"),{ref:"A"+start+":"+lastCol+end});
      const title=rows.get(oldStart-1).cloneNode(true);
      const titleCells=cellsOf(title),oldEdge=titleCells.get(oldWidth-3);
      if(oldEdge&&width!==oldWidth){
        for(const [c,cell] of titleCells)if(c>=width-2&&c<=oldWidth-3){
          assert(xmlValue(cell,strings)==null,templateError);cell.remove();
        }
        for(let c=1;c<=width-3;c++){
          let cell=titleCells.get(c);
          if(!cell)cell=add(title,"c",{r:colName(c)+(start-1)});
          else if(c>oldWidth-3)assert(xmlValue(cell,strings)==null,templateError);
          if(c>1)set(cell,{s:attr(c===width-3?oldEdge:titleCells.get(2),"s")});
        }
        set(title,{spans:"1:"+width});
      }
      lineNumbers.set(oldStart-1,start-1);emit(title,start-1);
      const templates=new Map();
      for(let i=oldStart;i<=loc.end;i++){
        const ref=rows.get(i);
        assert(ref,templateError);
        const cols=cellsOf(ref);
        for(const [c,cell] of cols){
          if(c>=oldWidth)assert(xmlValue(cell,strings)==null,"Deja libre el espacio a la derecha de las tablas dinámicas.");
        }
        if(i>=oldStart+3&&i<loc.end){
          const label=xmlValue(cols.get(0),strings);
          templates.set(label==="(en blanco)"?"":norm(label),ref);
        }
      }
      const regular=Array.from(templates.values()).find(r=>!on(r,"hidden"));
      const long=original.find(r=>Number(attr(r,"ht"))>=30&&!on(r,"hidden"));
      function writeRow(template,n,values,isDetail=false,hide=false,autoHeight=false){
        assert(template&&values.length===width,templateError);
        const row=template.cloneNode(false),cols=cellsOf(template);
        set(row,{r:n,spans:"1:"+width});
        if(isDetail){
          set(row,{hidden:hide?1:null});
          if(autoHeight)set(row,{ht:Math.min(405,17*Math.ceil(values[0].length/32)),customHeight:1});
        }
        for(let c=0;c<width;c++){
          let origin=c;
          if(c>=width-2)origin=oldWidth-(width-c);
          else if(c>=oldWidth-2){
            const pairs=(oldWidth-3)/2;
            origin=1+2*(pairs<2?0:(Math.floor((c-1)/2)%2))+(c-1)%2;
          }
          const src=autoHeight&&c===0&&long?cellsOf(long).get(0):cols.get(origin);
          fillCell(book,row,c,n,attr(src,"s"),values[c]);
        }
        emit(row,n);
      }
      for(let j=0;j<3;j++){
        const ref=rows.get(oldStart+j),cols=cellsOf(ref);
        const read=c=>cols.has(c)?xmlValue(cols.get(c),strings):null;
        const header=[read(0)];
        for(let i=0;i<=lastMonth;i++){
          if(j===0)header.push(i===0?read(1):null,null);
          if(j===1)header.push(months[i],null);
          if(j===2)header.push(read(1)||"Cantidad",read(2)||"Total");
        }
        header.push(read(oldWidth-2),read(oldWidth-1));
        writeRow(ref,start+j,header);
      }
      function values(label,group){
        const out=[label];
        for(const x of [...group.slice(0,lastMonth+1),group[12]])out.push(x.count,x.cents==null?null:x.cents/100);
        return out;
      }
      visible.forEach((key,i)=>{
        const label=rawDescriptions.get(key)??"(en blanco)";
        const template=templates.get(key);
        writeRow(template||regular||rows.get(oldStart+3),start+3+i,
          values(label,stats.details.get(key)||series()),true,!key,!template&&label.length>34);
      });
      writeRow(rows.get(loc.end),end,values("Total general",stats.total));
      next=loc.end+1;delta=end-loc.end;
      changes.set(table.path,serialize(pt));
    }
    const maxRow=Math.max(...rows.keys());
    assert(maxRow<=10000,templateError);
    copyUntil(maxRow+1);
    for(const merge of children(child(output,"mergeCells"),"mergeCell")){
      const range=attr(merge,"ref").match(/^B(\d+):([A-Z]+)(\d+)$/);
      assert(range&&range[1]===range[3]&&lineNumbers.has(+range[1]),templateError);
      const n=lineNumbers.get(+range[1]);
      set(merge,{ref:"B"+n+":"+colName(width-3)+n});
    }
    const dimension=child(output,"dimension");
    if(dimension)set(dimension,{ref:"A1:"+colName(widest-1)+highest});
    changes.set(book.target,serialize(output));
    const diff=sharedCount()-initial;
    if(diff&&book.sst?.hasAttribute("count")){
      const count=Number(attr(book.sst,"count"))+diff;
      assert(count>=0,templateError);
      const originalXml=MedFiles.decode(book.sharedBytes);
      changes.set(book.sstPath,originalXml.replace(/(<(?:\w+:)?sst\b[^>]*?\bcount\s*=\s*["'])\d+/,(_,prefix)=>prefix+count));
    }
  }

  async function update(file,progress=()=>{}){
    progress("Revisando la estructura del libro…");
    const book=await openBook(file),changes=new Map();
    for(const t of book.tables){
      progress("Revisando "+labels[plans.indexOf(t.plan)]+"…");
      readTable(book,t,await book.get(t.sheet.path));
    }
    const last=Math.max(...book.tables.map(t=>t.stats.last));
    assert(last>=0&&last<12,"No se encontraron meses de 2026.");
    for(const t of book.tables){
      progress("Actualizando "+labels[plans.indexOf(t.plan)]+"…");
      const {axes,records}=cacheData(t,last);
      pivotFields(t,axes,last);
      changes.set(t.recordPath,records);
      changes.set(t.cachePath,serialize(t.cache));
    }
    writeSheet(book,last,changes);
    progress("Preparando el Excel actualizado…");
    const blob=await MedFiles.replaceParts(book.zip,changes);
    const tables=plans.map((plan,i)=>{
      const {total,withoutOrder,amountsMissing}=book.tables.find(t=>t.plan===plan).stats;
      return {plan,label:labels[i],total,withoutOrder,amountsMissing};
    });
    return {blob,tables,last};
  }
  return {update,months,specialties,monthIndex,summarize};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=Consolidado;
