/* Exportación local de los niveles 1 a 3. */
(() => {
  "use strict";
  const {str,labels,fieldLabels}=MedEngine;
  const utf8=new TextEncoder();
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
      const raw=typeof content==="string"?utf8.encode(content):null,filename=utf8.encode(name);
      const {data,method,size,checksum}=raw?{data:raw,method:0,size:raw.length,checksum:crc(raw)}:content;
      const local=new Uint8Array(30+filename.length),lv=new DataView(local.buffer);
      lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(12,33,true);
      lv.setUint16(6,2048,true);lv.setUint16(8,method,true);
      lv.setUint32(14,checksum,true);lv.setUint32(18,data.length,true);lv.setUint32(22,size,true);lv.setUint16(26,filename.length,true);local.set(filename,30);
      const c=new Uint8Array(46+filename.length),cv=new DataView(c.buffer);
      cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(14,33,true);
      cv.setUint16(8,2048,true);cv.setUint16(10,method,true);
      cv.setUint32(16,checksum,true);cv.setUint32(20,data.length,true);cv.setUint32(24,size,true);cv.setUint16(28,filename.length,true);cv.setUint32(42,offset,true);c.set(filename,46);
      chunks.push(local,data);central.push(c);offset+=local.length+data.length;
    }
    const length=central.reduce((a,c)=>a+c.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);
    ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);ev.setUint32(12,length,true);ev.setUint32(16,offset,true);
    return new Blob([...chunks,...central,end],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  }
  // Reutilizar las entradas originales del ZIP para conservar hojas y archivos binarios intactos.
  async function replaceParts(zip,changes,added=new Set()){
    for(const path of added){
      if(zip.entries.has(path)||!changes.has(path)||!/^xl\/pivotCache\/(?:pivotCache(?:Definition|Records)\d+\.xml|_rels\/pivotCacheDefinition\d+\.xml\.rels)$/.test(path))
        throw Error("No se pudo crear una copia independiente de la tabla.");
    }
    for(const path of changes.keys())if(!zip.entries.has(path)&&!added.has(path))throw Error("El libro está incompleto.");
    const parts=[];
    for(const path of [...zip.entries.keys(),...added]){
      if(!changes.has(path)){parts.push([path,zip.packed(path)]);continue;}
      const raw=utf8.encode(changes.get(path));
      let data=raw,method=0,stream;
      try{stream=new CompressionStream("deflate-raw");}catch{ /* ZIP también admite entradas sin comprimir. */ }
      if(stream){
        data=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(stream)).arrayBuffer());
        method=8;
      }
      parts.push([path,{data,method,size:raw.length,checksum:crc(raw)}]);
    }
    return storeZip(parts);
  }
  function colName(index){let name="";for(let n=index+1;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+((n-1)%26))+name;return name;}
  function xlsxReport(rows,numeric=false){return xlsxSheets([["Conciliación",rows]],numeric);}
  function dateCell(text,ref){
    const [day,month,year]=text.split("/").map(Number);
    const serial=(Date.UTC(year,month-1,day)-Date.UTC(1899,11,30))/86400000;
    return '<c r="'+ref+'" s="2" t="n"><v>'+serial+'</v></c>';
  }
  function xlsxSheets(tabs,numeric=true) {
    const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rels="http://schemas.openxmlformats.org/package/2006/relationships",docRels="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const files=[],links=[],types=[],namesXML=[];
    const styled=tabs.length>1;
    if(styled){
     types.push('<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>');
     links.push('<Relationship Id="styles" Type="'+docRels+'/styles" Target="styles.xml"/>');
    }
    for(const [title,rows] of tabs){
    const id=files.length+1;
    const sheet=['<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols><col min="1" max="16384" width="23" customWidth="1"/></cols><sheetData>'];
    let n=0,last="A",attendance=false;const names=[];
    for(const row of rows){n++;if(n===1){last=colName(row.length-1);for(let i=0;i<row.length;i++)names.push(colName(i));}
      if(n===1&&styled&&row[13]==="N° CITAS 2026"){
       attendance=true;
       const widths=[14,30,39,12,12,23,43,28,51,18,18,39,52,19,26];
       sheet[0]=sheet[0].replace(/<cols>.*<\/cols>/,'<cols>'+row.map((_,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(widths[i]||19)+'" customWidth="1"/>').join("")+'</cols>');
      }else if(n===1&&styled)sheet[0]=sheet[0].replace('min="1" max="16384"','min="1" max="4" width="31" customWidth="1"/><col min="5" max="16384"');
      const cells=row.map((v,i)=>attendance&&n>1&&(i===9||i===10||i===11||i>=15)&&v?dateCell(v,names[i]+n):numeric&&Number.isFinite(v)?'<c r="'+names[i]+n+'" t="n"><v>'+v+'</v></c>':'<c r="'+names[i]+n+'"'+(styled&&n===1?' s="1"':'')+' t="inlineStr"><is><t xml:space="preserve">'+xmlSafe(v)+'</t></is></c>');
      sheet.push('<row r="'+n+'">'+cells.join("")+'</row>');
    }
    sheet.push('</sheetData><autoFilter ref="A1:'+last+n+'"/></worksheet>');
    files.push(["xl/worksheets/sheet"+id+".xml",sheet.join("")]);
    links.push('<Relationship Id="rId'+id+'" Type="'+docRels+'/worksheet" Target="worksheets/sheet'+id+'.xml"/>');
    types.push('<Override PartName="/xl/worksheets/sheet'+id+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>');
    namesXML.push('<sheet name="'+xmlSafe(title).replace(/"/g,"&quot;")+'" sheetId="'+id+'" r:id="rId'+id+'"/>');
    }
    if(styled)files.push(["xl/styles.xml",'<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF124E98"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']);
    return storeZip([
      ["[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+types.join("")+'</Types>'],
      ["_rels/.rels",'<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+docRels+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ["xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="'+docRels+'"><sheets>'+namesXML.join("")+'</sheets></workbook>'],
      ["xl/_rels/workbook.xml.rels",'<Relationships xmlns="'+rels+'">'+links.join("")+'</Relationships>'],
      ...files]);
  }
  function* reportRows(groups,bases,cfg) {
    const headers=[...cfg.keys.map(p=>"Clave · "+bases[0].headers[p.a]),"Resultado","Presencia","Fila en base 1","Fila en base 2"];
    for(const p of cfg.fields)headers.push("Base 1 · "+bases[0].headers[p.a],"Base 2 · "+bases[1].headers[p.b],"Verificación · "+bases[0].headers[p.a]);
    yield headers;
    for(const g of groups) {
      const [aa,bb]=g.rows, presence=aa.length&&bb.length?"Ambas bases":aa.length?"Base 1":"Base 2";
      const indexes=aa.length<=1&&bb.length<=1?[[aa[0],bb[0]]]:[...aa.map(i=>[i,undefined]),...bb.map(i=>[undefined,i])];
      for(const [ia,ib] of indexes){
        const a=bases[0].rows[ia], b=bases[1].rows[ib];
        const out=[...g.key,labels[g.status],presence,str(a?.n),str(b?.n)];
        cfg.fields.forEach((p,i)=>out.push(str(a?.v[p.a]),str(b?.v[p.b]),fieldLabels[g.checks[i]]||"Sin comparar"));
        yield out;
      }
    }
  }
  Object.assign(MedFiles,{csvReport,xlsxReport,xlsxSheets,colName,replaceParts});
  MedEngine.reportRows=reportRows;
})();
