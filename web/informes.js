"use strict";
const Informes=(()=>{
 // PDF A4 horizontal. Texto en hexadecimal para separar los datos de los operadores PDF.
 const hex=s=>Array.from(String(s).normalize("NFC").replace(/[\u2010-\u2015]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"'),c=>{
  const n=c.codePointAt(0);
  return (n>=32&&n<=255?n:63).toString(16).padStart(2,"0");
 }).join("");
 // Anchos de Helvetica y Helvetica Bold (unidades de 1/1000 em) para alinear los importes.
 const widthsByFont=[[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
  [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]];
 function measure(text,size,bold){
  const widths=widthsByFont[bold?1:0];
  let sum=0;
  for(const c of String(text).normalize("NFD").replace(/[\u0300-\u036f]/g,""))sum+=widths[c.charCodeAt(0)-32]??(c==="·"?278:556);
  return sum*size/1000;
 }
 function wrap(value,width,bold=false){
  const lines=[];let line="",used=0;
  for(const c of String(value??"").replace(/\s+/g," ").trim()){
   const w=measure(c,8,bold);
   if(used+w>width-10&&line){
    const split=line.lastIndexOf(" ");
    if(split>0&&c!==" "){lines.push(line.slice(0,split));line=line.slice(split+1);used=measure(line,8,bold);}
    else{lines.push(line);line="";used=0;}
    if(c===" ")continue;
   }
   line+=c;used+=w;
  }
  return [...lines,line];
 }
 const paymentsTitle="Control de pagos";
 function build(title,headers,widths,rows,summary="",author="",city="",now=new Date()){
  const pages=[],payments=title===paymentsTitle;
  const monetary=i=>payments&&i>=3&&i<=8;
  const boldColumn=i=>i===1||headers[i]==="Valor a pagar";
  const day=now.toLocaleDateString("es-CO",{day:"numeric",month:"long",year:"numeric"});
  const hour=now.toLocaleTimeString("es-CO",{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const stamp=payments?[city,day,hour].filter(Boolean).join("  ·  "):now.toLocaleString("es-CO",{timeZone:"America/Bogota"});
  let body="",y=0;
  const rect=(top,h,color)=>{body+=color+" rg 31 "+(595-top-h)+" 780 "+h+" re f\n";};
  const label=(x,top,s,size=8,bold=false,color=".07 .17 .30")=>{
   body+="BT /"+(bold?"B":"R")+" "+size+" Tf "+color+" rg "+x+" "+(595-top)+" Td <"+hex(s)+"> Tj ET\n";
  };
  const right=(x,top,text,size,bold,color)=>label(+(x-measure(text,size,bold)).toFixed(2),top,text,size,bold,color);
  function begin(){
   body="";rect(20,63,".035 .16 .32");rect(83,3,".04 .72 .70");
   body+="1 1 1 rg 48 531 9 29 re f 38 541 29 9 re f .58 .88 1 rg 61 556 6 6 re f\n";
   label(79,41,"INSTITUTO DEL TÓRAX S.A.S.    /    CUENTAS MÉDICAS",9,true,".58 .88 1");
   label(79,69,title,20,true,"1 1 1");
   rect(92,28,".90 .95 .99");
   if(payments){
    right(797,41,"FECHA DE EXPORTACIÓN",8,true,".58 .88 1");
    right(797,63,stamp,Math.min(10,Math.floor(3950/measure(stamp,1,false))/10),false,"1 1 1");
    right(797,110,summary,10,true,".02 .34 .34");
   }else{
    label(600,41,"FECHA DE EXPORTACIÓN",8,true,".58 .88 1");
    label(600,63,stamp+"  ·  Colombia",10,false,"1 1 1");
    label(44,110,rows.length+" registros",10,true,".035 .26 .52");
    label(164,110,summary,10,true,".02 .34 .34");
   }
   const col=headers.indexOf("Estado"),counts=new Map();
   if(col>=0){
    for(const row of rows){const status=String(row[col]).split(/\s+\d{4}-/)[0];counts.set(status,(counts.get(status)||0)+1);}
    let left=31;
    for(const [status,count] of counts){
     const color=({"Pagada":".03 .55 .4","Completada":".03 .55 .4","Vencida":".5 .25 .72"}[status]||".81 .22 .29");
     const width=780*count/rows.length;body+=color+" rg "+left+" 469 "+width+" 4 re f\n";left+=width;
    }
   }
   rect(128,32,".05 .28 .52");let x=31;
   headers.forEach((h,i)=>{
    const lines=wrap(h,widths[i],true);
    lines.forEach((s,j)=>(monetary(i)?right:label)(monetary(i)?x+widths[i]-5:x+5,147-(lines.length-1)*5+j*10,s,8,true,"1 1 1"));
    x+=widths[i];
   });
   y=160;
  }
  function finish(){
   rect(551,1,".65 .79 .91");
   label(31,569,payments?author:"Exportado por "+author,9,true,".04 .26 .47");
   if(!payments)label(630,569,"Uso interno",8);
   right(811,569,"Página "+(pages.length+1),9,true);
   pages.push(body);
  }
  begin();
  rows.forEach((row,n)=>{
   const cells=row.map((v,i)=>wrap(v,widths[i],boldColumn(i))),height=12+11*Math.max(...cells.map(c=>c.length));
   if(y+height>549){finish();begin();}
   rect(y,height,n%2?".94 .97 1":"1 1 1");
   let x=31;
   cells.forEach((lines,i)=>{
    const position=monetary(i)?x+widths[i]-5:x+5;
    const color=headers[i]==="Fecha de Pago"?(row[i]==="Pendiente"?".68 .12 .18":".02 .39 .29"):".07 .17 .30";
    lines.forEach((s,j)=>(monetary(i)?right:label)(position,y+15+j*11,s,8,boldColumn(i),color));
    x+=widths[i];
   });
   y+=height;
  });
  finish();
  const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Count "+pages.length+" /Kids ["+pages.map((_,i)=>(5+2*i)+" 0 R").join(" ")+"] >>",
   ...["Helvetica","Helvetica-Bold"].map(f=>"<< /Type /Font /Subtype /Type1 /BaseFont /"+f+" /Encoding /WinAnsiEncoding >>")];
  pages.forEach((content,i)=>objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents "+(6+2*i)+" 0 R >>","<< /Length "+content.length+" >>\nstream\n"+content+"endstream"));
  let pdf="%PDF-1.4\n",xref="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
  objects.forEach((s,i)=>{xref+=String(pdf.length).padStart(10,"0")+" 00000 n \n";pdf+=(i+1)+" 0 obj\n"+s+"\nendobj\n";});
  return pdf+xref+"trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+pdf.length+"\n%%EOF\n";
 }
 async function save(title,headers,widths,rows,summary){
  if(!Portal.canExport||!rows.length)return;
  try{
   const payments=title===paymentsTitle;
   const city=payments?await CiudadInforme.choose():"";
   if(payments&&!city)return;
   if(!await Portal.authorize("exportacion"))return;
   const author=payments?Portal.displayName:Portal.name;
   const blob=new Blob([build(title,headers,widths,rows,summary,author,city)],{type:"application/pdf"});
   const url=URL.createObjectURL(blob),a=document.createElement("a");
   a.download=title.replaceAll(" ","_")+".pdf";a.href=url;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);Productivity.record("Exportación",rows.length);
  }catch{notify("No se pudo generar el PDF. Prueba con menos registros.");}
 }
 return {build,save};
})();
