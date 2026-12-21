const moneyOk=x=>Number.isSafeInteger(x)&&x>=0&&x<=999999999999;
const binPrefix="⟦Papelera⟧ ";
function paymentData(d,previous){
 const old=JSON.parse(previous?.details||"{}");
 const due=d.due??old.due??"",review=d.review??old.review??false;
 const entries=d.entries??old.entries??[],note=d.disputeNote??old.disputeNote??"";
 if(typeof review!=="boolean"||typeof due!=="string"||(due&&(!validDay(due)||due<d.date))||typeof note!=="string"||note.length>500)fail(400,"Revisa vencimiento y observaciones.");
 if(!Array.isArray(entries)||entries.length>100||entries.some(x=>!x||!moneyOk(x.amount)||x.amount===0||!validDay(x.date)||x.date<d.date))fail(400,"Cada abono debe tener fecha desde la facturación y valor entero positivo (máximo 100 abonos).");
 const payments=entries.map(({amount,date})=>({amount,date})).sort((a,b)=>a.date.localeCompare(b.date));
 const balance=d.total-d.advance-d.tax-d.energy-d.dispute-payments.reduce((s,e)=>s+e.amount,0);
 const paid=payments.length?(balance<=0?payments.at(-1).date:""):d.paid||"";
 if(payments.length&&d.paid&&d.paid!==paid&&d.entries===undefined)fail(409,"Actualiza la aplicación para editar los abonos.");
 return {paid,details:JSON.stringify({entries:payments,due,review,disputeNote:note})};
}
const paymentsSetup=db=>ensure(db,"payments",async()=>{
 await run(db,`CREATE TABLE IF NOT EXISTS portal_payments_v1 (
   id TEXT PRIMARY KEY, owner TEXT NOT NULL, invoice TEXT NOT NULL, date TEXT NOT NULL,
   description TEXT NOT NULL, total INTEGER NOT NULL, advance INTEGER NOT NULL,
   tax INTEGER NOT NULL, energy INTEGER NOT NULL, dispute INTEGER NOT NULL,
   paid TEXT NOT NULL, version INTEGER NOT NULL, UNIQUE(owner,invoice))`);
 await extend(db,"portal_payments_v1",{details:"TEXT DEFAULT '{}'",editor:"TEXT",modified:"INTEGER"});
 await run(db,"CREATE TABLE IF NOT EXISTS portal_versions (id TEXT, version INTEGER, snapshot TEXT, PRIMARY KEY(id,version))");
});
async function historyApi(env,me,path,m){
 if(me.level>4||m!=="GET")fail(403,"Historial no disponible.");
 const id=path.split("/").pop(),db=env.DB;
 await paymentsSetup(db);
 const row=await one(db,"SELECT * FROM portal_payments_v1 WHERE id=?",id);
 if(!row)fail(404,"Factura no disponible.");
 const versions=[row,...(await db.prepare("SELECT snapshot FROM portal_versions WHERE id=? AND version<? ORDER BY version DESC").bind(id,row.version).all()).results.map(r=>JSON.parse(r.snapshot))];
 const names=new Map((await db.prepare("SELECT id,name FROM portal_users").all()).results.map(u=>[u.id,u.name]));
 return {versions:versions.map(({owner,editor,details,...p})=>({...p,...JSON.parse(details||"{}"),editor:editor?names.get(editor)||"Cuenta eliminada":"Versión anterior"}))};
}
const taskSetup=db=>ensure(db,"tasks",async()=>{
 await run(db,"CREATE TABLE IF NOT EXISTS portal_tasks_v1 (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, due TEXT NOT NULL, priority TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL)");
 await extend(db,"portal_tasks_v1",{steps:"TEXT DEFAULT '[]'",removed:"INTEGER DEFAULT 0",completed:"INTEGER",version:"INTEGER DEFAULT 1",snooze:"TEXT DEFAULT ''"});
});
function stepsOf(list){
 if(!Array.isArray(list)||list.length>30||list.some(s=>!s||typeof s.label!=="string"||!s.label.trim()||s.label.length>100||typeof s.done!=="boolean"))fail(400,"Usa hasta 30 subtareas de 100 caracteres.");
 return JSON.stringify(list.map(({label,done})=>({label:label.trim(),done})));
}
const documentsSetup=db=>ensure(db,"documents",()=>run(db,"CREATE TABLE IF NOT EXISTS portal_documents(id TEXT PRIMARY KEY, kind TEXT, parent TEXT, name TEXT, owner TEXT, bytes INTEGER, removed INTEGER DEFAULT 0)"));
async function documentsApi(req,env,me,path,m){
 const match=path.match(/^\/api\/soportes\/(pagos|pendientes)\/([a-f0-9-]{36})(?:\/([a-f0-9-]{36}))?$/);
 if(!match||!allowed(me,"soporte"))fail(403,"Acceso no disponible.");
 const [,kind,id,doc]=match,db=env.DB,pay=kind==="pagos";
 if(!pay&&m==="POST")fail(403,"La carga de archivos en Pendientes está desactivada.");
 if(pay&&me.level>4)fail(403,"Acceso no disponible.");
 await (pay?paymentsSetup(db):taskSetup(db));
 const row=await one(db,pay?"SELECT owner FROM portal_payments_v1 WHERE id=?":"SELECT owner FROM portal_tasks_v1 WHERE id=? AND removed=0",id);
 if(!row||(!pay&&row.owner!==me.id))fail(404,"Registro no disponible.");
 const edit=!pay||allowed(me,"pago_editar")&&(me.level===1||row.owner===me.id&&me.level<=3);
 await documentsSetup(db);
 // Las versiones anteriores usan 'edit' para ofrecer nuevas cargas.
 if(!doc&&m==="GET")return {edit:pay&&edit,manage:edit,files:(await db.prepare("SELECT id,name,bytes,removed FROM portal_documents WHERE kind=? AND parent=? AND (removed=0 OR ?=1)").bind(kind,id,+edit).all()).results};
 if(!env.CHAT)fail(503,"No hay almacenamiento disponible.");
 if(doc){
  const file=await one(db,"SELECT * FROM portal_documents WHERE kind=? AND parent=? AND id=?",kind,id,doc);
  if(!file||m==="GET"&&file.removed)fail(404,"Documento no disponible.");
  if(m==="GET"&&!file.removed){
   const key="soportes/"+doc,object=await env.CHAT.get(key);
   if(!object)fail(404,"Documento no disponible.");
   const plain=await unseal(env,key,await object.arrayBuffer());
   await auditEvent(db,me.id,"soporte_descarga",1);
   return new Response(plain,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":"attachment","Content-Security-Policy":"default-src 'none'"}});
  }
  if(edit&&["PATCH","DELETE"].includes(m)){
   await run(db,"UPDATE portal_documents SET removed=? WHERE id=?",+(m==="DELETE"),doc);
   await auditEvent(db,me.id,m==="DELETE"?"soporte_eliminado":"soporte_restaurado",1);return {ok:true};
  }
 }
 if(!doc&&edit&&m==="POST"){
  const ct=req.headers.get("Content-Type")||"",bytes=await readUpload(req,10485760+32768);
  const form=await new Response(bytes,{headers:{"Content-Type":ct}}).formData().catch(()=>fail(400,"Archivo no válido."));
  const file=form.get("file");
  if(!file?.size||file.size>10485760||!/^.{1,150}\.(pdf|png|jpe?g|xlsx|csv|txt|docx)$/i.test(file.name))fail(400,"Usa PDF, JPG, PNG, XLSX, CSV, TXT o DOCX de hasta 10 MB.");
  const uuid=crypto.randomUUID(),key="soportes/"+uuid;
  await env.CHAT.put(key,await seal(env,key,await file.arrayBuffer()));
  await run(db,"INSERT INTO portal_documents(id,kind,parent,name,owner,bytes) VALUES (?,?,?,?,?,?)",uuid,kind,id,file.name.replace(/[\\/\x00-\x1f\u202a-\u202e]/g,"_"),me.id,file.size);
  await auditEvent(db,me.id,"soporte_carga",1);return {ok:true};
 }
 fail(403,"Sin permiso para este documento.");
}
