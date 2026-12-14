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
  function xlsxReport(rows, numeric=false) {
    const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rels="http://schemas.openxmlformats.org/package/2006/relationships",docRels="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const sheet=['<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols><col min="1" max="16384" width="23" customWidth="1"/></cols><sheetData>'];
    let n=0,last="A";const names=[];
    for(const row of rows){n++;if(n===1){last=colName(row.length-1);for(let i=0;i<row.length;i++)names.push(colName(i));}
      const cells=row.map((v,i)=>numeric&&Number.isFinite(v)?'<c r="'+names[i]+n+'" t="n"><v>'+v+'</v></c>':'<c r="'+names[i]+n+'" t="inlineStr"><is><t xml:space="preserve">'+xmlSafe(v)+'</t></is></c>');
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
  Object.assign(MedFiles,{csvReport,xlsxReport});
  MedEngine.reportRows=reportRows;
})();
