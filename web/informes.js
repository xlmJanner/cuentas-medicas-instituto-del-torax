"use strict";
const Informes=(()=>{
 // PDF A4 horizontal. Texto en hexadecimal para separar los datos de los operadores PDF.
 const hex=s=>Array.from(String(s).normalize("NFC").replace(/[\u2010-\u2015]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"'),c=>{
  const n=c.codePointAt(0);
  return (n>=32&&n<=255?n:63).toString(16).padStart(2,"0");
 }).join("");
 function wrap(value,width){
  const lines=[];let line="",used=0;
  for(const c of String(value??"").replace(/\s+/g," ")){
   const w=c==="-"?2.8:/[0-9]/.test(c)?4.5:/[MW@%]/.test(c)?8.5:/[ilI.,:; ']/.test(c)?2.6:/[a-z0-9]/.test(c)?4.95:6.7;
   if(used+w>width-10&&line){
    const split=line.lastIndexOf(" ");
    if(split>0&&c!==" "){lines.push(line.slice(0,split));line=line.slice(split+1);used=line.length*6.7;}
    else{lines.push(line);line="";used=0;}
    if(c===" ")continue;
   }
   line+=c;used+=w;
  }
  return [...lines,line];
 }
 function build(title,headers,widths,rows,summary=""){
  const pages=[],stamp=new Date().toLocaleString("es-CO",{timeZone:"America/Bogota"});
  let body="",y=0;
  const rect=(top,h,color)=>{body+=color+" rg 31 "+(595-top-h)+" 780 "+h+" re f\n";};
  const label=(x,top,s,size=8,bold=false,color=".07 .17 .30")=>{
   body+="BT /"+(bold?"B":"R")+" "+size+" Tf "+color+" rg "+x+" "+(595-top)+" Td <"+hex(s)+"> Tj ET\n";
  };
  function begin(){
   body="";rect(23,4,".02 .39 .77");
   label(31,45,"INSTITUTO DEL TÓRAX    /    CUENTAS MÉDICAS",9,true,".04 .34 .63");
   label(31,69,title,18,true);label(610,45,stamp+"  ·  Colombia",9);
   label(31,88,rows.length+" registros de la vista seleccionada"+(summary?"    |    "+summary:""),9);
   rect(99,32,".05 .23 .44");let x=31;
   headers.forEach((h,i)=>{wrap(h,widths[i]).forEach((s,j)=>label(x+5,112+j*10,s,8,true,"1 1 1"));x+=widths[i];});
   y=131;
  }
  function finish(){
   rect(555,1,".78 .85 .95");label(31,572,"Uso interno    ·    Instituto del Tórax",8);
   label(740,572,"Página "+(pages.length+1),9,true);
   pages.push(body);
  }
  begin();
  rows.forEach((row,n)=>{
   const cells=row.map((v,i)=>wrap(v,widths[i])),height=12+11*Math.max(...cells.map(c=>c.length));
   if(y+height>549){finish();begin();}
   rect(y,height,n%2?".94 .97 1":"1 1 1");
   let x=31;
   cells.forEach((lines,i)=>{lines.forEach((s,j)=>label(x+5,y+15+j*11,s));x+=widths[i];});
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
  if(!Portal.canExport||!rows.length||!await Portal.authorize("exportacion"))return;
  try{
   const blob=new Blob([build(title,headers,widths,rows,summary)],{type:"application/pdf"});
   const url=URL.createObjectURL(blob),a=document.createElement("a");
   a.download=title.replaceAll(" ","_")+".pdf";a.href=url;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);Productivity.record("Exportación",rows.length);
  }catch{notify("No se pudo generar el PDF. Prueba con menos registros.");}
 }
 return {build,save};
})();
