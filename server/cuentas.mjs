const originGH="https://xlmjanner.github.io";
const home="https://xlmjanner.github.io/cuentas-medicas-instituto-del-torax/";
const now=()=>Math.floor(Date.now()/1000);
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("");
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const sha=async s=>hex(await crypto.subtle.digest("SHA-256",encoder.encode(s)));
const one=(db,sql,...args)=>db.prepare(sql).bind(...args).first();
const run=(db,sql,...args)=>db.prepare(sql).bind(...args).run();
function fail(status,message){throw Object.assign(new Error(message),{status});}
function passwordPolicy(s){if(typeof s!=="string"||s.length<12||s.length>128)fail(400,"Usa una contraseña de 12 a 128 caracteres.");}
async function credential(pass,pepper,salt=random()){
  const key=await crypto.subtle.importKey("raw",encoder.encode(pepper),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const protectedPass=await crypto.subtle.sign("HMAC",key,encoder.encode(pass));
  const kdf=await crypto.subtle.importKey("raw",protectedPass,"PBKDF2",false,["deriveBits"]);
  return salt+"."+hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:encoder.encode(salt),iterations:100000,hash:"SHA-256"},kdf,256));
}
function equal(left,right){
  if(typeof left!=="string"||left.length!==right.length)return false;
  let diff=0;for(let i=0;i<right.length;i++)diff|=left.charCodeAt(i)^right.charCodeAt(i);return diff===0;
}
async function rate(db,req,identifier,accountMax=20,ipMax=160){
  const until=(Math.floor(now()/900)+1)*900;
  const ip=req.headers.get("CF-Connecting-IP")||"sin-ip";
  for(const [key,max] of [["cuenta:"+identifier,accountMax],["ip:"+ip,ipMax]]){
    const bucket=await sha(key+"/"+until);
    const row=await one(db,"INSERT INTO portal_limits(bucket,hits,expires) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits",bucket,until);
    if(row.hits>max)fail(429,"Demasiados intentos. Vuelve a intentarlo en 15 minutos.");
  }
  await run(db,"DELETE FROM portal_limits WHERE expires<?",now());
}
async function setup(env){
  if(!env.PORTAL_OWNER_EMAIL||!env.PORTAL_ACTIVACION_HASH||!env.PORTAL_PEPPER)fail(503,"Configuración de acceso pendiente.");
  await run(env.DB,"INSERT INTO portal_users(id,username,email,name,level,alias,activation) SELECT 'admin','admin',?,'Administrador del Instituto',1,'admin',? WHERE NOT EXISTS (SELECT 1 FROM portal_users WHERE id<>'admin' AND level=1 AND active=1 AND credential IS NOT NULL) ON CONFLICT(id) DO UPDATE SET email=excluded.email, alias=COALESCE(portal_users.alias,'admin'),activation=excluded.activation,subject=NULL WHERE portal_users.credential IS NULL",env.PORTAL_OWNER_EMAIL,env.PORTAL_ACTIVACION_HASH);
  await run(env.DB,"UPDATE portal_users SET alias=username WHERE alias IS NULL");
}
function publicUser(u){return {id:u.id,username:u.alias||u.username,email:u.email,name:u.name,level:u.level,active:!!u.active,owner:u.id==="admin",version:u.version,linked:!!u.credential};}
function validProfile(d){
  if(typeof d.name!=="string"||!d.name.trim()||d.name.length>80)fail(400,"Revisa el nombre.");
  const alias=String(d.username||"").trim().toLowerCase(),email=String(d.email||"").trim().toLowerCase();
  if(!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(alias)||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,"Revisa el usuario y el correo.");
  return [alias,email,d.name.trim()];
}
async function body(req,max=4096){
  if(!req.headers.get("Content-Type")?.startsWith("application/json"))fail(415,"Se requiere JSON.");
  if(Number(req.headers.get("Content-Length"))>max)fail(413,"Formulario demasiado largo.");
  const reader=req.body?.getReader();if(!reader)fail(400,"Formulario vacío.");
  const decoder=new TextDecoder();let text="",n=0;
  while(true){const chunk=await reader.read();if(chunk.done)break;n+=chunk.value.byteLength;if(n>max){await reader.cancel();fail(413,"Formulario demasiado largo.");}text+=decoder.decode(chunk.value,{stream:true});}
  try{const d=JSON.parse(text+decoder.decode());if(d&&!Array.isArray(d)&&typeof d==="object")return d;}catch{}
  fail(400,"Formulario no válido.");
}

const filesReady=env=>!!env.FILES&&/^[a-f0-9]{64}$/i.test(env.PORTAL_FILES_KEY||"");
async function fileKey(env){return crypto.subtle.importKey("raw",Uint8Array.from(env.PORTAL_FILES_KEY.match(/../g),s=>parseInt(s,16)),"AES-GCM",false,["encrypt","decrypt"]);}
async function readUpload(req,max){
 if(Number(req.headers.get("Content-Length"))>max)fail(413,"El archivo supera el tamaño permitido.");
 const reader=req.body?.getReader();if(!reader)fail(400,"Archivo vacío.");
 const parts=[];let n=0;
 while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();fail(413,"El archivo supera el tamaño permitido.");}parts.push(value);}
 if(!n)fail(400,"Archivo vacío.");const result=new Uint8Array(n);let pos=0;for(const p of parts){result.set(p,pos);pos+=p.byteLength;}return result;
}
async function archiveApi(req,env,me,path,m){
 if(me.level>4)fail(403,"Tu nivel no permite acceder a archivos compartidos.");
 if(!filesReady(env))fail(503,"El almacenamiento privado de archivos aún no está habilitado.");
 const bucket=env.FILES,prefix="portal/files/",id=path.split("/").pop();
 if(path==="/api/archivos"&&m==="GET"){
  const cursor=new URL(req.url).searchParams.get("cursor");
  const page=await bucket.list({prefix,limit:100,include:["customMetadata"],...(cursor?{cursor}:{})});
  return {files:page.objects.map(o=>({id:o.key.slice(prefix.length),name:o.customMetadata?.name||"Archivo",size:Number(o.customMetadata?.size)||0,created:o.uploaded.toISOString(),uploader:o.customMetadata?.uploader||null})),cursor:page.truncated?page.cursor:null};
 }
 if(path==="/api/archivos"&&m==="POST"){
  let name;try{name=decodeURIComponent(req.headers.get("X-File-Name")||"");}catch{fail(400,"Nombre no válido.");}
  if(!name||name.length>200||/[\x00-\x1f/\\]/.test(name)||!/\.(xlsx|csv|tsv|txt)$/i.test(name))fail(400,"Selecciona un archivo XLSX, CSV, TSV o TXT.");
  const bytes=await readUpload(req,30*1024*1024),digest=hex(await crypto.subtle.digest("SHA-256",bytes));
  const objectId=await sha(name+"\n"+digest),key=prefix+objectId;
  if(await bucket.head(key))return {id:objectId,existing:true};
  const iv=crypto.getRandomValues(new Uint8Array(12)),encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(objectId)},await fileKey(env),bytes);
  await bucket.put(key,encrypted,{customMetadata:{name,size:String(bytes.byteLength),iv:hex(iv),uploader:me.id},httpMetadata:{contentType:"application/octet-stream"}});
  return {id:objectId,existing:false};
 }
 if(!/^[a-f0-9]{64}$/.test(id))fail(404,"Archivo no disponible.");
 const key=prefix+id;
 if(m==="DELETE"){
  if(me.level>2)fail(403,"Solo Administración y Coordinación pueden eliminar archivos guardados.");
  if(!await bucket.head(key))fail(404,"Archivo no disponible.");
  await bucket.delete(key);return {ok:true};
 }
 if(m==="GET"){
  const obj=await bucket.get(key);if(!obj)fail(404,"Archivo no disponible.");
  const iv=Uint8Array.from(obj.customMetadata.iv.match(/../g),s=>parseInt(s,16));
  const data=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:encoder.encode(id)},await fileKey(env),await obj.arrayBuffer());
  return new Response(data,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":"attachment","Cache-Control":"no-store"}});
 }
 fail(405,"Método no disponible.");
}


const eventKinds=new Set(["pago","sesion","carga","cruce","consulta","duplicados","excel","exportacion","auditoria","automatizacion","plantilla","pendiente","archivo_carga","archivo_eliminacion","archivo_lectura","usuario_creacion","usuario_edicion","usuario_eliminacion","perfil","salida"]);
async function auditSetup(db){
 await run(db,"CREATE TABLE IF NOT EXISTS portal_audit_v1 (id TEXT PRIMARY KEY, actor TEXT NOT NULL, kind TEXT NOT NULL, quantity INTEGER NOT NULL, ts INTEGER NOT NULL, source TEXT NOT NULL)");
 await run(db,"CREATE INDEX IF NOT EXISTS portal_audit_v1_ts ON portal_audit_v1(ts DESC)");
}
async function auditEvent(db,actor,kind,quantity=0,source="servidor"){
 await auditSetup(db);
 await run(db,"INSERT INTO portal_audit_v1 VALUES (?,?,?,?,?,?)",crypto.randomUUID(),actor,kind,quantity,now(),source);
}
async function activityApi(req,env,me,path,m){
 const db=env.DB;
 if(path==="/api/actividad"&&m==="POST"){
  const d=await body(req);
  const clientKinds=["sesion","carga","cruce","consulta","duplicados","excel","exportacion","auditoria","automatizacion","plantilla","pendiente"];
  if(!clientKinds.includes(d.kind)||!eventKinds.has(d.kind)||!Number.isInteger(d.quantity)||d.quantity<0||d.quantity>10000000)fail(400,"Actividad no válida.");
  if(me.level>4&&!["sesion","consulta","carga"].includes(d.kind)||me.level>3&&["exportacion","duplicados"].includes(d.kind))fail(403,"Operación no permitida.");
  await rate(db,req,"actividad:"+me.id,400,4000);await auditEvent(db,me.id,d.kind,d.quantity,"cliente");return {ok:true};
 }
 if(path==="/api/actividad"&&m==="GET"){
  if(me.level>4)fail(403,"Historial no disponible para este nivel.");
  await auditSetup(db);
  const {results}=await db.prepare("SELECT a.id,a.kind,a.quantity,a.ts,a.source,COALESCE(u.alias,u.username,'Cuenta eliminada') AS actor FROM portal_audit_v1 a LEFT JOIN portal_users u ON a.actor=u.id WHERE ?=1 OR a.actor=? OR a.kind IN ('carga','cruce','consulta','duplicados','excel','exportacion','auditoria','automatizacion','plantilla','pendiente','pago','archivo_carga','archivo_lectura','archivo_eliminacion') ORDER BY a.ts DESC,a.id DESC LIMIT 500").bind(me.level,me.id).all();
  return {events:results,scope:me.level===1?"equipo":"operativo"};
 }
 fail(405,"Método no disponible.");
}
function validDay(date){
 return typeof date==="string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;
}
async function paymentsApi(req,env,me,path,m){
 if(me.level>(m==="GET"?4:3))fail(403,"Tu nivel no permite esta operación.");
 const db=env.DB,collection=path==="/api/pagos";
 const canManage=own=>allowed(me,"pago_editar")&&(me.level===1||(!!own&&me.level<=3));
 const permissions=own=>({canEdit:canManage(own),canDelete:canManage(own)&&allowed(me,"pago_eliminar")});
 if(m!=="GET"&&!allowed(me,"pago_editar"))fail(403,"Edición no disponible.");
 await paymentsSetup(db);
 if(collection&&m==="GET"){
  const {results}=await db.prepare(`SELECT p.id, p.invoice, p.date, p.description, p.total, p.advance, p.tax, p.energy, p.dispute, p.paid, p.version,p.details, COALESCE(u.name,u.alias,u.username,'Cuenta eliminada') AS ownerName, p.owner=? AS own
    FROM portal_payments_v1 p LEFT JOIN portal_users u ON p.owner=u.id ORDER BY p.date DESC, p.invoice`).bind(me.id).all();
  return {payments:results.map(({own,details,...p})=>({...p,...JSON.parse(details||"{}"),...permissions(own)})),scope:"equipo"};
 }
 if(m!==(collection?"POST":"PATCH"))fail(405,"Método no disponible.");
 const d=await body(req,16000);
 const invoice=typeof d.invoice==="string"?d.invoice.trim().toUpperCase():"";
 const {date,description="",total,advance,tax,energy,dispute}=d;
 let paid=d.paid??"";
 if(!invoice||invoice.length>50||typeof description!=="string"||description.length>(description.startsWith(binPrefix)?312:300)||/[\x00-\x1f]/.test(invoice)||description.includes("\0"))fail(400,"Revisa la factura y la descripción.");
 if(!validDay(date)||(paid!==""&&(!validDay(paid)||paid<date)))fail(400,"Revisa las fechas de factura y pago.");
 if(![total,advance,tax,energy,dispute].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=999999999999)||total===0||advance+tax+energy+dispute>total)fail(400,"Revisa el total y los descuentos.");
 if(!collection&&(!Number.isSafeInteger(d.version)||d.version<1))fail(400,"Versión inválida.");
 const id=collection?crypto.randomUUID():path.split("/").pop();
 const previous=collection?null:await one(db,"SELECT * FROM portal_payments_v1 WHERE id=?",id);
 if(description.startsWith(binPrefix)!==!!previous?.description.startsWith(binPrefix)&&(!allowed(me,"pago_eliminar")||collection))fail(403,"Acción no permitida.");
 const extra=paymentData(d,previous);paid=extra.paid;
 const fields=[invoice,date,description,total,advance,tax,energy,dispute,paid,extra.details,me.id,now()];
 let owner=me.id,ownerName=me.name||me.alias||me.username;
 if(collection){
   const r=await run(db,"INSERT INTO portal_payments_v1(id,owner,invoice,date,description,total,advance,tax,energy,dispute,paid,details,editor,modified,version) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,1 WHERE NOT EXISTS (SELECT 1 FROM portal_payments_v1 WHERE invoice=?) ON CONFLICT(owner,invoice) DO NOTHING",id,me.id,...fields,invoice);
   if(!r.meta.changes)fail(409,"Esta factura ya está registrada en el equipo.");
 }else{
   const original=await one(db,`SELECT p.owner,COALESCE(u.name,u.alias,u.username,'Cuenta eliminada') AS ownerName
     FROM portal_payments_v1 p LEFT JOIN portal_users u ON p.owner=u.id WHERE p.id=?`,id);
   if(!original)fail(409,"Factura no disponible. Actualiza la lista.");
   owner=original.owner;ownerName=original.ownerName;
   if(!canManage(owner===me.id))
     fail(403,"No tienes permiso para realizar esta acción sobre la factura.");
   if(!previous||previous.version!==d.version)fail(409,"La factura cambió. Actualiza la lista.");
   await run(db,"INSERT OR IGNORE INTO portal_versions VALUES (?,?,?)",id,previous.version,JSON.stringify(previous));
   const r=await run(db,`UPDATE OR IGNORE portal_payments_v1 SET invoice=?,date=?,description=?,total=?,advance=?,tax=?,energy=?,dispute=?,paid=?,details=?,editor=?,modified=?,version=version+1
     WHERE id=? AND owner=? AND version=? AND (invoice=? OR NOT EXISTS (SELECT 1 FROM portal_payments_v1 other WHERE other.invoice=? AND other.id<>?))`,...fields,id,owner,d.version,invoice,invoice,id);
   if(!r.meta.changes)fail(409,"Factura duplicada, modificada o no disponible. Actualiza la lista.");
 }
 await auditEvent(db,me.id,collection?"pago":description.startsWith(binPrefix)?"pago_eliminado":previous.description.startsWith(binPrefix)?"pago_restaurado":"pago_editado",1).catch(()=>{});
 return {payment:{id,invoice,date,description,total,advance,tax,energy,dispute,paid,...JSON.parse(extra.details),version:collection?1:d.version+1,ownerName,...permissions(owner===me.id)}};
}
async function productivityApi(req,env,me,path,m){
 if(![1,2,3,4,5].includes(me.level))fail(403,"Tu nivel no permite esta operación.");
 const db=env.DB;
 await taskSetup(db);
 if(path==="/api/pendientes"&&m==="GET"){
  const bin=new URL(req.url).searchParams.get("papelera")==="1";
  await documentsSetup(db);
  const {results}=await db.prepare(`SELECT id,title,due,priority,done,created,steps,completed,version,snooze,
   id IN (SELECT parent FROM portal_documents WHERE kind='pendientes' AND owner=?) AS hasFiles
   FROM portal_tasks_v1 WHERE owner=? AND removed=? ORDER BY done,due,created DESC`).bind(me.id,me.id,+bin).all();
  const showFiles=!bin&&allowed(me,"soporte");
  return {tasks:results.map(t=>({...t,hasFiles:showFiles&&!!t.hasFiles,steps:JSON.parse(t.steps),ownerName:me.name||me.alias||me.username,canEdit:true})),scope:"personal"};
 }
 if(path==="/api/pendientes"&&m==="POST"){
  const d=await body(req,20000),title=String(d.title||"").trim(),due=String(d.due||"");
  if(!title||title.length>100||!["Alta","Media","Baja"].includes(d.priority)||!validDay(due))fail(400,"Revisa el título, fecha y prioridad.");
  const id=crypto.randomUUID();const inserted=await run(db,"INSERT INTO portal_tasks_v1(id,owner,title,due,priority,created,steps) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM portal_tasks_v1 WHERE owner=? AND lower(title)=lower(?) AND due=? AND removed=0)",id,me.id,title,due,d.priority,now(),stepsOf(d.steps??[]),me.id,title,due);
  if(!inserted.meta.changes)fail(409,"La tarea ya existe.");return {id};
 }
 const id=path.split("/").pop();if(!/^[a-f0-9-]{36}$/.test(id))fail(404,"Pendiente no disponible.");
 if(m==="PATCH"){
  const d=await body(req,20000);
  if(d.restore===true||d.snooze!==undefined||d.steps!==undefined&&d.title===undefined){
   const restore=d.restore===true;
   if(!restore&&d.snooze!==undefined&&!validDay(d.snooze))fail(400,"Fecha incorrecta.");
   const field=restore?"removed":d.snooze!==undefined?"snooze":"steps";
   const value=restore?0:d.snooze??stepsOf(d.steps);
   const r=await run(db,"UPDATE portal_tasks_v1 SET "+field+"=?,version=version+1 WHERE id=? AND owner=? AND removed=? AND version=?",value,id,me.id,+restore,d.version??-1);
   if(!r.meta.changes)fail(409,"Actualiza la tarea.");return {ok:true};
  }
  if(d.title!==undefined){
   const title=typeof d.title==="string"?d.title.trim():"";
   if(!title||title.length>100||!["Alta","Media","Baja"].includes(d.priority)||!validDay(d.due)||!d.before)fail(400,"Revisa el título, la fecha y la prioridad.");
   const prev=d.before;
   const r=await run(db,`UPDATE portal_tasks_v1 SET title=?,due=?,priority=?,steps=coalesce(?,steps),snooze='',version=version+1 WHERE id=? AND owner=? AND removed=0 AND version=coalesce(?,version) AND title=? AND due=? AND priority=? AND done=?
    AND NOT EXISTS (SELECT 1 FROM portal_tasks_v1 WHERE owner=? AND removed=0 AND id<>? AND lower(title)=lower(?) AND due=?)`,
    title,d.due,d.priority,d.steps?stepsOf(d.steps):null,id,me.id,prev.version??null,prev.title,prev.due,prev.priority,Number(!!prev.done),me.id,id,title,d.due);
   if(!r.meta.changes)fail(409,"La tarea cambió, ya existe o no está disponible. Actualiza los pendientes.");
   return {ok:true};
  }
  if(typeof d.done!=="boolean")fail(400,"Estado inválido.");const r=await run(db,"UPDATE portal_tasks_v1 SET done=?,completed=?,version=version+1 WHERE id=? AND owner=? AND removed=0 AND version=coalesce(?,version)",Number(d.done),d.done?now():null,id,me.id,d.version??null);if(!r.meta.changes)fail(404,"Pendiente no disponible.");return {ok:true};}
 if(m==="DELETE"){const version=new URL(req.url).searchParams.get("version");const r=await run(db,"UPDATE portal_tasks_v1 SET removed=1,version=version+1 WHERE id=? AND owner=? AND removed=0 AND version=coalesce(?,version)",id,me.id,version===null?null:Number(version));if(!r.meta.changes)fail(404,"Pendiente no disponible.");return {ok:true};}
 fail(405,"Método no disponible.");
}


async function templatesApi(req,env,me,path,m){
 if(me.level>4)fail(403,"Tu nivel no permite usar plantillas.");
 const db=env.DB;
 await run(db,"CREATE TABLE IF NOT EXISTS portal_templates_v1 (id TEXT PRIMARY KEY, owner TEXT NOT NULL, label TEXT NOT NULL, config TEXT NOT NULL, created INTEGER NOT NULL)");
 if(path==="/api/plantillas"&&m==="GET"){
  const {results}=await db.prepare("SELECT t.id,t.label,t.config,t.created,COALESCE(u.name,u.alias,u.username,'Cuenta eliminada') AS ownerName,t.owner=? AS own FROM portal_templates_v1 t LEFT JOIN portal_users u ON t.owner=u.id ORDER BY t.created DESC").bind(me.id).all();return {templates:results.map(({own,...t})=>({...t,config:JSON.parse(t.config),canEdit:!!own})),scope:"equipo"};
 }
 if(path==="/api/plantillas"&&m==="POST"){
  const d=await body(req),label=String(d.label||"").trim(),c=d.config;
  const column=n=>Number.isInteger(n)&&n>=0&&n<512;
  const modes=new Set(["text","exact","cop","decimal","date"]);
  const pair=(p,field)=>p&&column(p.a)&&column(p.b)&&(!field||modes.has(p.mode));
  if(!label||label.length>80||!c||!Array.isArray(c.keys)||!c.keys.length||c.keys.length>20||!c.keys.every(p=>pair(p,false))||!Array.isArray(c.fields)||c.fields.length>50||!c.fields.every(p=>pair(p,true)))fail(400,"Configuración de columnas inválida.");
  // Solo se almacenan índices y modos; nunca encabezados ni filas.
  const config={keys:c.keys.map(p=>({a:p.a,b:p.b})),fields:c.fields.map(p=>({a:p.a,b:p.b,mode:p.mode}))};
  const count=await one(db,"SELECT COUNT(*) AS n FROM portal_templates_v1 WHERE owner=?",me.id);if(count.n>=30)fail(409,"Límite de 30 plantillas.");
  const id=crypto.randomUUID();await run(db,"INSERT INTO portal_templates_v1 VALUES (?,?,?,?,?)",id,me.id,label,JSON.stringify(config),now());return {id};
 }
 if(m==="DELETE"&&path!=="/api/plantillas"){
  const id=path.split("/").pop();const r=await run(db,"DELETE FROM portal_templates_v1 WHERE id=? AND owner=?",id,me.id);if(!r.meta.changes)fail(404,"Plantilla no disponible.");return {ok:true};
 }
 fail(405,"Método no disponible.");
}


async function sendInvite(env,email,code){
 if(!env.PORTAL_MAIL_KEY||!env.PORTAL_MAIL_FROM)return false;
 try{
  const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env.PORTAL_MAIL_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:env.PORTAL_MAIL_FROM,to:[email],subject:"Activa tu acceso | Cuentas Médicas",text:"Se creó o renovó tu acceso a Cuentas Médicas - Instituto del Tórax.\n\nDefine tu contraseña con este enlace de un solo uso, válido por 24 horas:\n"+home+"#activar="+code+"\n\nSi no esperabas esta invitación, contacta a Administración."}),signal:AbortSignal.timeout(10000)});
  return sent.ok;
 }catch{return false;}
}

const chatTypes=new Map(Object.entries({
 jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",gif:"image/gif",webp:"image/webp",
 mp3:"audio/mpeg",wav:"audio/wav",ogg:"audio/ogg",opus:"audio/ogg",m4a:"audio/mp4",aac:"audio/aac",weba:"audio/webm",
 webm:"video/webm",mp4:"video/mp4",mov:"video/quicktime",
 ...Object.fromEntries("pdf xlsx xls doc docx ppt pptx csv txt zip rar 7z xml json heic heif tsv".split(" ").map(k=>[k,"application/octet-stream"]))
}));
async function chatApi(req,env,me,path,m,sid){
 const db=env.DB,uid=me.id,params=new URL(req.url).searchParams;
 const enroll=()=>run(db,"INSERT OR IGNORE INTO portal_group_members(user_id,since_id) SELECT ?,coalesce(max(id),0) FROM portal_messages WHERE recipient='familia'",uid);
 if(path==="/api/chat/push"||path==="/api/chat/push/prueba")fail(410,"Avisos de escritorio en pausa.");
 if(path==="/api/chat/presencia"&&m==="PATCH"){
  const {muted}=await body(req);
  if(typeof muted!=="boolean")fail(400,"Estado inválido.");
  await enroll();await run(db,"UPDATE portal_group_members SET muted=? WHERE user_id=?",Number(muted),uid);
  return {muted};
 }
 if(path==="/api/chat"&&m==="GET"){
  const age=Number(params.get("age"));
  if(params.has("age")&&Number.isInteger(age)&&age>=0&&age<=301)
   await run(db,`INSERT INTO portal_presence VALUES (?,?,?,?) ON CONFLICT(session) DO UPDATE SET ping=excluded.ping,activity=max(activity,excluded.activity)`,sid,uid,now(),now()-age);
  if(params.get("resumen")==="1"){
   return one(db,`SELECT
    (SELECT count(*) FROM portal_messages m JOIN portal_users u ON u.id=m.sender
     WHERE m.recipient=? AND m.seen=0 AND u.active=1) +
    (SELECT count(*) FROM portal_messages WHERE recipient='familia' AND sender<>?
     AND id>(SELECT max(since_id,through_id) FROM portal_group_members WHERE user_id=?)) AS unread`,uid,uid,uid);
  }
  let member=await one(db,"SELECT * FROM portal_group_members WHERE user_id=?",uid);
  if(!member){await enroll();member=await one(db,"SELECT * FROM portal_group_members WHERE user_id=?",uid);}
  const summary=await one(db,"SELECT coalesce(max(id),0) AS last,count(CASE WHEN sender<>? AND id>? THEN 1 END) AS unread FROM portal_messages WHERE recipient='familia' AND id>?",uid,member.through_id,member.since_id);
  const {results}=await db.prepare(`SELECT u.id,u.name,(u.level<=4) AS payments,COALESCE(u.alias,u.username) AS username,
    CASE WHEN g.muted=1 THEN 'muted' WHEN live.activity IS NULL THEN 'offline' WHEN live.activity<=? THEN 'away' ELSE 'online' END AS presence,
    (SELECT count(*) FROM portal_messages WHERE recipient=? AND sender=u.id AND seen=0) AS unread,
    max(COALESCE((SELECT max(id) FROM portal_messages WHERE sender=u.id AND recipient=?),0),
        COALESCE((SELECT max(id) FROM portal_messages WHERE sender=? AND recipient=u.id),0)) AS last
    FROM portal_users u LEFT JOIN portal_group_members g ON g.user_id=u.id LEFT JOIN
    (SELECT p.user_id,max(p.activity) activity FROM portal_presence p JOIN portal_sessions s ON s.digest=p.session WHERE p.ping>? AND s.expires>? GROUP BY p.user_id) live ON live.user_id=u.id
    WHERE u.active=1 AND u.id<>? AND (u.level=1 OR NOT EXISTS(SELECT 1 FROM portal_security c WHERE c.uid=u.id AND instr(c.denied,'"mensajes"')>0)) ORDER BY last DESC,u.name`).bind(now()-300,uid,uid,uid,now()-100,now(),uid).all();
  return {contacts:results,me:uid,muted:!!member.muted,group:{id:"familia",name:"Familia Instituto del Tórax",group:true,username:"Equipo",members:results.length+1,...summary}};
 }
 await chatSetup(db);
 const attachment=path.match(/^\/api\/chat\/archivo\/(\d+)$/);
 if(attachment&&m==="GET"){
  const file=await one(db,"SELECT object_key FROM portal_messages WHERE removed=0 AND id=? AND (sender=? OR recipient=? OR (recipient='familia' AND id>(SELECT since_id FROM portal_group_members WHERE user_id=?)))",Number(attachment[1]),uid,uid,uid);
  if(!file?.object_key)fail(404,"Adjunto no disponible.");
  const object=await env.CHAT.get(file.object_key);
  if(!object)fail(404,"Adjunto no disponible.");
  await auditEvent(db,me.id,"chat_adjunto",1);
  return new Response(object.body,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":"attachment","Content-Security-Policy":"default-src 'none'"}});
 }
 const route=path.match(/^\/api\/chat\/(familia|admin|[a-f0-9-]{36})$/);
 const peer=route?.[1],group=peer==="familia";
 if(!peer||peer===uid||!group&&!await one(db,`SELECT id FROM portal_users WHERE active=1 AND id=? AND (level=1 OR NOT EXISTS(SELECT 1 FROM portal_security c WHERE c.uid=portal_users.id AND instr(c.denied,'"mensajes"')>0))`,peer))fail(404,"Cuenta no disponible.");
 if(m==="GET"){
  const stamp=now();
  if(params.has("buscar")||params.has("fijos")){
   const {where,args}=await conversation(db,me,peer);
   const term=(params.get("buscar")||"").trim().slice(0,120);
   const {results}=await db.prepare("SELECT "+chatFields+" FROM portal_messages WHERE "+where+" AND removed=0 AND (?=0 OR pinned=1) AND (instr(lower(content),lower(?))>0 OR instr(lower(filename),lower(?))>0) ORDER BY id DESC LIMIT 50").bind(...args,+params.has("fijos"),term,term).all();
   return enrichChat(db,me,peer,params,{messages:results,me:uid},stamp);
  }
  const after=Number(params.get("after")||0),before=Number(params.get("before")||0);
  if(![after,before].every(n=>Number.isSafeInteger(n)&&n>=0))fail(400,"Página inválida.");
  if(group){
   const member=await one(db,"SELECT since_id FROM portal_group_members WHERE user_id=?",uid);
   if(!member){await enroll();return {messages:[],more:false,me:uid,readers:[]};}
   const {results}=await db.prepare(`SELECT ${chatFields} FROM portal_messages
   WHERE recipient='familia' AND id>? AND id<? ORDER BY id ${after?"ASC":"DESC"} LIMIT 51`).bind(Math.max(after,member.since_id),before||Number.MAX_SAFE_INTEGER).all();
   const messages=results.slice(0,50);if(!after)messages.reverse();
   const readers=(await db.prepare("SELECT through_id AS upto,since_id AS joined FROM portal_group_members WHERE user_id<>? AND through_id>0").bind(uid).all()).results;
   return enrichChat(db,me,peer,params,{messages,more:results.length>50,me:uid,readers},stamp);
  }
  const {results}=await db.prepare(`SELECT ${chatFields} FROM portal_messages
    WHERE ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) AND id>? AND id<?
    ORDER BY id ${after?"ASC":"DESC"} LIMIT 51`).bind(uid,peer,peer,uid,after,before||Number.MAX_SAFE_INTEGER).all();
  const messages=results.slice(0,50);if(!after)messages.reverse();
  const {readThrough}=await one(db,"SELECT coalesce(max(id),0) AS readThrough FROM portal_messages WHERE sender=? AND recipient=? AND seen=1",uid,peer);
  return enrichChat(db,me,peer,params,{messages,more:results.length>50,readThrough,me:uid},stamp);
 }
 if(m==="PATCH"){
  const d=await body(req,10000);if(d.op)return alterChat(db,me,peer,d);const {through}=d;
  if(!Number.isSafeInteger(through)||through<1)fail(400,"Mensaje inválido.");
  if(group)await run(db,"UPDATE portal_group_members SET through_id=max(through_id,?) WHERE user_id=? AND EXISTS(SELECT 1 FROM portal_messages WHERE id=? AND recipient='familia' AND id>since_id)",through,uid,through);
  else await run(db,"UPDATE portal_messages SET seen=1 WHERE recipient=? AND sender=? AND seen=0 AND id<=?",uid,peer,through);
  return {ok:true};
 }
 if(m!=="POST")fail(405,"Método no disponible.");
 const ct=req.headers.get("Content-Type")||"";
 let content,nonce,file,reply=null,invoice=null;
 if(ct.startsWith("multipart/form-data")){
  const bytes=await readUpload(req,10*1024*1024+32768);
  const form=await new Response(bytes,{headers:{"Content-Type":ct}}).formData().catch(()=>fail(400,"Adjunto inválido."));
  content=form.get("content")||"";nonce=form.get("nonce");file=form.get("file");reply=Number(form.get("reply"))||null;invoice=form.get("invoice")||null;
 }else ({content,nonce,reply=null,invoice=null}=await body(req,12000));
 if(reply!==null){
  const {where,args}=await conversation(db,me,peer);
  if(!Number.isSafeInteger(reply)||!await one(db,"SELECT id FROM portal_messages WHERE id=? AND removed=0 AND "+where,reply,...args))fail(400,"La respuesta no está disponible.");
 }
 if(invoice!==null){
  if(me.level>4||group||typeof invoice!=="string"||!await one(db,"SELECT id FROM portal_users WHERE id=? AND level<=4",peer)||!await one(db,"SELECT id FROM portal_payments_v1 WHERE id=?",invoice))fail(403,"La factura solo se puede compartir con un compañero con acceso a pagos.");
 }
 if(typeof content!=="string"||content.length>2000||(!content.trim()&&!file)||typeof nonce!=="string"||!/^[-a-f0-9]{36}$/.test(nonce))fail(400,"Revisa el mensaje. Se admiten hasta 2.000 caracteres.");
 const previous=await one(db,"SELECT id,recipient FROM portal_messages WHERE sender=? AND nonce=?",uid,nonce);
 if(previous){if(previous.recipient!==peer)fail(409,"Reintenta el envío.");return {id:previous.id};}
 if((await one(db,"SELECT COUNT(*) AS n FROM portal_messages WHERE sender=? AND created>?",uid,now()-60)).n>=60)fail(429,"Espera un minuto para enviar más mensajes.");
 let key=null,name=null,mime=null,size=0;
 if(file){
  if(!file.size||file.size>10*1024*1024)fail(413,"El adjunto debe tener contenido y no superar 10 MB.");
  name=file.name.replace(/[\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,"_").slice(-160);
  const ext=name.split(".").pop().toLowerCase();mime=chatTypes.get(ext);
  if(!mime||!name.includes("."))fail(415,"Formato de archivo no admitido.");
  if(ext==="webm"&&file.type.startsWith("audio/"))mime="audio/webm";
  if(ext==="mp4"&&file.type.startsWith("audio/"))mime="audio/mp4";
  if(!env.CHAT)fail(503,"Adjuntos temporalmente no disponibles.");
  size=file.size;key="private/"+crypto.randomUUID();
  await env.CHAT.put(key,await file.arrayBuffer());
 }
 try{
  if(group)await run(db,"INSERT OR IGNORE INTO portal_group_members(user_id,since_id) SELECT id,(SELECT coalesce(max(id),0) FROM portal_messages WHERE recipient='familia') FROM portal_users WHERE active=1");
  const result=await run(db,`INSERT INTO portal_messages(sender,recipient,nonce,content,object_key,filename,mime,bytes,created,reply,invoice_id)
    SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM portal_users WHERE id=? AND active=1)`,uid,peer,nonce,content.trim(),key,name,mime,size,now(),reply,invoice,group?uid:peer);
  if(!result.meta.changes)fail(404,"Cuenta no disponible.");
 }catch(err){if(key)await env.CHAT.delete(key).catch(()=>{});throw err;}
 return await one(db,"SELECT id FROM portal_messages WHERE sender=? AND nonce=?",uid,nonce);
}

async function api(req,env,ctx){
  const db=env.DB,path=new URL(req.url).pathname,m=req.method;
  if(path==="/api/estado"&&m==="GET"){
    await setup(env);
    requestBackup(env,ctx);
    return {disponible:true,version:"20261220-9",recoveryEnabled:!!(env.PORTAL_MAIL_KEY&&env.PORTAL_MAIL_FROM)};
  }
  if(path==="/api/recuperar"&&m==="POST"){
    await setup(env);
    if(!env.PORTAL_MAIL_KEY||!env.PORTAL_MAIL_FROM)fail(503,"La recuperación por correo aún no está habilitada. Contacta al administrador.");
    const d=await body(req),email=String(d.email||"").trim().toLowerCase();
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,"Escribe el correo registrado.");
    await rate(db,req,"recuperar:"+email,3,30);
    const deliver=async()=>{
      const u=await one(db,"SELECT id,email,version FROM portal_users WHERE email=? AND active=1 AND credential IS NOT NULL",email);
      if(!u)return;
      const code=random(),hash=await sha("reset:"+code),expires=now()+1800;
      const r=await run(db,"UPDATE portal_users SET activation=?,activation_until=?,version=version+1 WHERE id=? AND version=? AND active=1 AND credential IS NOT NULL AND email=?",hash,expires,u.id,u.version,u.email);
      if(r.meta.changes!==1)return;
      const link=home+"#restablecer="+code;
      try{
        const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+env.PORTAL_MAIL_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:env.PORTAL_MAIL_FROM,to:[u.email],subject:"Restablece tu contraseña | Cuentas Médicas",text:"Se solicitó restablecer tu contraseña de Cuentas Médicas - Instituto del Tórax.\n\nAbre este enlace de un solo uso, válido por 30 minutos:\n"+link+"\n\nSi no lo solicitaste, ignora este mensaje. Tu contraseña actual no cambia hasta que utilices el enlace."}),signal:AbortSignal.timeout(10000)});
        if(!sent.ok)throw Error("Error de entrega");
      }catch{await run(db,"UPDATE portal_users SET activation=NULL,activation_until=NULL WHERE id=? AND activation=?",u.id,hash);}
    };
    if(ctx?.waitUntil)ctx.waitUntil(deliver().catch(()=>{}));else await deliver().catch(()=>{});
    return {ok:true,message:"Si el correo está registrado y habilitado, recibirás un enlace de recuperación. Revisa también el correo no deseado."};
  }
  if(path==="/api/restablecer"&&m==="POST"){
    await setup(env);const d=await body(req);passwordPolicy(d.password);
    if(typeof d.code!=="string"||!/^[a-f0-9]{64}$/.test(d.code))fail(400,"Enlace incompleto.");
    const hash=await sha("reset:"+d.code);await rate(db,req,"restablecer:"+hash,10,60);
    const u=await one(db,"SELECT id,version FROM portal_users WHERE activation=? AND active=1 AND credential IS NOT NULL AND activation_until>?",hash,now());
    if(!u)fail(403,"El enlace venció o ya fue utilizado. Solicita otro.");
    const encoded=await credential(d.password,env.PORTAL_PEPPER);
    const r=await run(db,"UPDATE portal_users SET credential=?,activation=NULL,activation_until=NULL,subject=NULL,version=version+1 WHERE id=? AND version=? AND activation=? AND active=1 AND credential IS NOT NULL AND activation_until>?",encoded,u.id,u.version,hash,now());
    if(r.meta.changes!==1)fail(409,"El enlace venció o ya fue utilizado.");
    await run(db,"DELETE FROM portal_sessions WHERE user_id=?",u.id);
    return {ok:true};
  }
  if(path==="/api/activar"&&m==="POST"){
    await setup(env);const d=await body(req);passwordPolicy(d.password);
    if(typeof d.code!=="string"||d.code.length>128)fail(400,"Enlace incompleto.");
    const hash=await sha(d.code);await rate(db,req,hash);
    const u=await one(db,"SELECT id FROM portal_users WHERE activation=? AND active=1 AND credential IS NULL AND (activation_until IS NULL OR activation_until>?)",hash,now());
    if(!u)fail(403,"El enlace de activación ya se utilizó o venció.");
    const encoded=await credential(d.password,env.PORTAL_PEPPER);
    const r=await run(db,"UPDATE portal_users SET credential=?,activation=NULL,activation_until=NULL,subject=NULL,version=version+1 WHERE id=? AND activation=? AND active=1 AND credential IS NULL AND (activation_until IS NULL OR activation_until>?)",encoded,u.id,hash,now());
    if(r.meta.changes!==1)fail(409,"El enlace ya se utilizó.");return {ok:true};
  }
  if(path==="/api/login"&&m==="POST"){
    const d=await body(req),login=String(d.username||"").toLowerCase().trim();
    if(typeof d.password!=="string"||d.password.length>128||login.length>254)fail(400,"Revisa los datos de ingreso.");
    await rate(db,req,login);
    const u=await one(db,"SELECT * FROM portal_users WHERE alias=? OR email=?",login,login);
    let encoded=await credential(d.password,env.PORTAL_PEPPER,u?.credential?.split(".")[0]||"0".repeat(64));
    const temporary=u?.credential?.match(/^([a-f0-9]{64}\.[a-f0-9]{64})\.temp\.(\d+)$/);
    if(!u?.active||!equal(temporary?temporary[1]:u.credential,encoded)){
      if(u?.active)await auditEvent(db,u.id,"ingreso_fallido").catch(()=>{});
      fail(401,"Usuario o contraseña incorrectos.");
    }
    await securitySchema(db);
    const config=await one(db,"SELECT * FROM portal_security WHERE uid=?",u.id);
    let recovered=false;
    if(config?.factor&&(!temporary||d.replacement!==undefined)){
      if(!d.code)return {factorRequired:true};
      recovered=!!await verifyFactor(env,u,config,d.code);
    }
    if(temporary){
      if(Number(temporary[2])<=now())fail(403,"La contraseña temporal venció. Solicita una nueva.");
      if(d.replacement===undefined)return {changeRequired:true};
      passwordPolicy(d.replacement);
      if(d.password===d.replacement)fail(400,"Elige una contraseña distinta de la temporal.");
      encoded=await credential(d.replacement,env.PORTAL_PEPPER);
      const changed=await run(db,"UPDATE portal_users SET credential=?,activation=NULL,activation_until=NULL,version=version+1 WHERE id=? AND active=1 AND version=? AND credential=? AND ?>?",encoded,u.id,u.version,u.credential,Number(temporary[2]),now());
      if(changed.meta.changes!==1)fail(409,"La contraseña temporal ya no está disponible.");
      u.version++;
    }else if(d.replacement!==undefined)fail(409,"Vuelve a iniciar sesión.");

    const token=random();await run(db,"DELETE FROM portal_sessions WHERE expires<=?",now());
    await run(db,"INSERT INTO portal_sessions VALUES (?,?,?,?)",await sha(token),u.id,now()+8*3600,await sha(encoded));
    await run(db,"DELETE FROM portal_activity WHERE NOT EXISTS (SELECT 1 FROM portal_sessions WHERE digest=sid)");
    await run(db,"INSERT INTO portal_activity VALUES (?,?,?)",await sha(token),now(),(req.headers.get("User-Agent")||"Dispositivo").slice(0,180));
    await auditEvent(db,u.id,"sesion").catch(()=>{});return {token,recovered,user:{...publicUser(u),idle:config?.idle||30,denied:JSON.parse(config?.denied||"[]"),filesEnabled:filesReady(env)}};
  }
  const bearer=req.headers.get("Authorization")||"";
  if(!/^Bearer [0-9a-f]{64}$/.test(bearer))fail(401,"Inicia sesión.");
  const sid=await sha(bearer.slice(7));
  await securitySchema(db);
  const me=await one(db,"SELECT u.*,s.credential AS used,coalesce(c.idle,30) AS idle,c.denied,a.last FROM portal_users u JOIN portal_sessions s ON s.user_id=u.id LEFT JOIN portal_security c ON c.uid=u.id LEFT JOIN portal_activity a ON a.sid=s.digest WHERE s.digest=? AND s.expires>? AND u.active=1",sid,now());
  if(!me?.credential||me.used!==await sha(me.credential))fail(401,"La sesión venció.");
  if(!me.last)await run(db,"INSERT OR IGNORE INTO portal_activity VALUES (?,?,?)",sid,now(),"Sesión anterior");
  else if(me.last+me.idle*60<=now()){
    await run(db,"DELETE FROM portal_sessions WHERE digest=?",sid);fail(401,"Sesión cerrada por inactividad.");
  }
  if(path==="/api/seguridad")return securityApi(req,env,me,m,sid);
  if(path==="/api/restricciones"&&me.level===1){
   if(m==="GET")return {rules:(await db.prepare("SELECT uid,denied FROM portal_security").all()).results,actions};
   const d=await body(req);
   if(m!=="PATCH"||!Array.isArray(d.denied)||d.denied.length>actions.length||d.denied.some(x=>!actions.includes(x))||typeof d.uid!=="string"||!await one(db,"SELECT id FROM portal_users WHERE id=? AND level>1",d.uid))fail(400,"Permisos no válidos.");
   await run(db,"INSERT INTO portal_security(uid,denied) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET denied=excluded.denied",d.uid,JSON.stringify(d.denied));
   await run(db,"DELETE FROM portal_sessions WHERE user_id=?",d.uid);
   await auditEvent(db,me.id,"permisos");return {ok:true};
  }
  if(me.level===1)me.denied="[]";
  if((path==="/api/chat"||path.startsWith("/api/chat/"))&&!allowed(me,"mensajes"))fail(403,"Mensajes desactivados para esta cuenta.");
  if(path.startsWith("/api/soportes/"))return documentsApi(req,env,me,path,m);
  if(path.startsWith("/api/versiones/"))return historyApi(env,me,path,m);
  if(path==="/api/respaldo"&&m==="POST"){
   requestBackup(env,ctx);
   return {ok:true};
  }
  if(path==="/api/chat"||path.startsWith("/api/chat/"))return chatApi(req,env,me,path,m,sid);
  if(path==="/api/sesion"&&m==="GET")return {...publicUser(me),idle:me.idle,denied:JSON.parse(me.denied||"[]"),filesEnabled:filesReady(env)};
  if(/^\/api\/pagos(?:\/[a-f0-9-]{36})?$/.test(path))return paymentsApi(req,env,me,path,m);
  if(path==="/api/actividad")return activityApi(req,env,me,path,m);
  if(/^\/api\/plantillas(?:\/[a-f0-9-]{36})?$/.test(path))return templatesApi(req,env,me,path,m);
  if(/^\/api\/pendientes(?:\/[a-f0-9-]{36})?$/.test(path))return productivityApi(req,env,me,path,m);
  if(/^\/api\/archivos(?:\/[a-f0-9]{64})?$/.test(path)){
    const result=await archiveApi(req,env,me,path,m);
    const kind=m==="POST"?"archivo_carga":m==="DELETE"?"archivo_eliminacion":result instanceof Response?"archivo_lectura":null;
    if(kind)await auditEvent(db,me.id,kind,1).catch(()=>{});
    return result;
  }
  if(path==="/api/salir"&&m==="POST"){await run(db,"DELETE FROM portal_sessions WHERE digest=?",sid);await auditEvent(db,me.id,"salida").catch(()=>{});return {ok:true};}
  if(path.startsWith("/api/permiso/")&&m==="GET"){
    const permissions={consulta:5,cruce:4,exportacion:3,usuarios:2},k=path.split("/").pop();
    if(!allowed(me,k)||!Object.hasOwn(permissions,k)||me.level>permissions[k])fail(403,"Tu nivel no permite esta operación.");return {level:me.level};
  }
  if(path==="/api/perfil"&&m==="PATCH"){
    if(me.level>2)fail(403,"Solo Administración y Coordinación pueden editar perfiles.");
    const d=await body(req);const [alias,email,name]=validProfile(d);
    if(typeof d.current!=="string"||d.current.length>128)fail(400,"Indica tu contraseña actual.");
    await rate(db,req,me.id);
    if(!equal(me.credential,await credential(d.current,env.PORTAL_PEPPER,me.credential.split(".")[0])))fail(403,"Comprueba tu contraseña actual.");
    let next=me.credential;if(d.password){passwordPolicy(d.password);next=await credential(d.password,env.PORTAL_PEPPER);}
    const r=await run(db,"UPDATE portal_users SET alias=?,email=?,name=?,credential=?,activation=NULL,activation_until=NULL,version=version+1 WHERE id=? AND version=? AND active=1 AND level<=2",alias,email,name,next,me.id,me.version);
    if(!r.meta.changes)fail(409,"La cuenta cambió. Vuelve a intentarlo.");await auditEvent(db,me.id,"perfil",1).catch(()=>{});return {ok:true};
  }
  if(/^\/api\/usuarios\/[a-z0-9-]+\/contrasena$/.test(path)&&m==="POST"){
    const id=path.split("/")[3];
    if(me.level>2||id===me.id)fail(403,"No puedes restablecer esta cuenta.");
    const d=await body(req);
    if(typeof d.current!=="string"||d.current.length>128||!Number.isInteger(d.version))fail(400,"Revisa los datos.");
    passwordPolicy(d.temporary);
    if(d.temporary===d.current)fail(400,"Usa una contraseña temporal distinta de la tuya.");
    await rate(db,req,"admin-reset:"+me.id,8);
    if(!equal(me.credential,await credential(d.current,env.PORTAL_PEPPER,me.credential.split(".")[0])))fail(403,"Comprueba tu contraseña actual.");
    const next=await credential(d.temporary,env.PORTAL_PEPPER)+".temp."+(now()+86400);
    const changed=await run(db,`UPDATE portal_users SET credential=?,activation=NULL,activation_until=NULL,subject=NULL,version=version+1
     WHERE id=? AND version=? AND active=1 AND (level>=3 OR ?=1)
     AND EXISTS(SELECT 1 FROM portal_users a JOIN portal_sessions s ON s.user_id=a.id
      WHERE a.id=? AND a.active=1 AND a.level=? AND a.credential=? AND s.digest=? AND s.expires>?)`,
      next,id,d.version,me.level,me.id,me.level,me.credential,sid,now());
    if(changed.meta.changes!==1)fail(409,"La cuenta cambió o no tienes permiso. Actualiza la lista.");
    await run(db,"DELETE FROM portal_sessions WHERE user_id=?",id);
    await auditEvent(db,me.id,"usuario_clave",1).catch(()=>{});
    return {ok:true};
  }
  if(/^\/api\/usuarios\/[a-z0-9-]+\/sesiones$/.test(path)&&m==="DELETE"){
    if(me.level>2)fail(403,"Tu nivel no permite administrar cuentas.");
    const id=path.split("/")[3];if(id===me.id)fail(400,"Usa Cerrar sesión para tu propia cuenta.");
    const target=await one(db,"SELECT id FROM portal_users WHERE id=? AND (?=1 OR level>=3)",id,me.level);if(!target)fail(404,"Cuenta no disponible.");
    await run(db,"DELETE FROM portal_sessions WHERE user_id=? AND EXISTS (SELECT 1 FROM portal_users WHERE id=? AND (?=1 OR level>=3))",id,id,me.level);
    return {ok:true};
  }
  if(!/^\/api\/usuarios(?:\/[a-z0-9-]+)?$/.test(path))fail(404,"Recurso no disponible.");
  if(me.level>2)fail(403,"Tu nivel no permite administrar cuentas.");
  if(path==="/api/usuarios"&&m==="GET"){
    const {results}=await db.prepare("SELECT * FROM portal_users WHERE ?=1 OR level>=3 OR id=? ORDER BY level,name").bind(me.level,me.id).all();return {users:results.map(publicUser),identityEditing:true,accountDeletion:true,ownerDeletion:true,sessionRevocation:true,passwordReset:true};
  }
  if(m==="DELETE"&&path!=="/api/usuarios"){
    const id=path.split("/").pop(),d=await body(req);
    if(id===me.id)fail(403,"No puedes eliminar la cuenta con la que has iniciado sesión.");if(id==="admin"&&me.level!==1)fail(403,"Solo otro administrador de nivel 1 puede eliminar la cuenta principal.");
    if(!Number.isInteger(d.version))fail(400,"Versión no válida.");
    const result=await run(db,"DELETE FROM portal_users WHERE id=? AND version=? AND (level>=3 OR ?=1) AND EXISTS (SELECT 1 FROM portal_users actor WHERE actor.id=? AND actor.active=1 AND actor.credential IS NOT NULL AND actor.level=?)",id,d.version,me.level,me.id,me.level);
    if(result.meta.changes!==1)fail(409,"La cuenta cambió o no tienes permiso.");
    await run(db,"DELETE FROM portal_sessions WHERE user_id=?",id);await auditEvent(db,me.id,"usuario_eliminacion",1).catch(()=>{});return {ok:true};
  }
  const d=await body(req),level=d.level;
  if(!Number.isInteger(level)||level<1||level>5||(me.level===2&&level<3))fail(403,"Nivel no permitido.");
  const guard="EXISTS (SELECT 1 FROM portal_users actor WHERE actor.id=? AND actor.active=1 AND actor.level=?)";
  if(path==="/api/usuarios"&&m==="POST"){
    const [alias,email,name]=validProfile(d),id=crypto.randomUUID(),code=random();
    const r=await run(db,"INSERT INTO portal_users(id,username,alias,email,name,level,activation,activation_until) SELECT ?,?,?,?,?,?,?,? WHERE "+guard,id,id,alias,email,name,level,await sha(code),now()+86400,me.id,me.level);
    if(!r.meta.changes)fail(403,"El permiso cambió.");await auditEvent(db,me.id,"usuario_creacion",1).catch(()=>{});const sent=await sendInvite(env,email,code);return sent?{sent:true}:{code,sent:false};
  }
  if(m==="PATCH"&&path!=="/api/usuarios"){
    const id=path.split("/").pop();if(me.id===id)fail(403,"Usa Mi cuenta para editar tu propio perfil.");if(id==="admin"&&(me.level!==1||level!==1||d.active!==true||d.reset))fail(403,"Solo nivel 1 puede editar la identidad de la cuenta principal. Debe permanecer activa en nivel 1.");
    if(typeof d.active!=="boolean"||!Number.isInteger(d.version)||typeof d.name!=="string"||!d.name.trim()||d.name.length>80)fail(400,"Datos no válidos.");
    const target=await one(db,"SELECT * FROM portal_users WHERE id=? AND (level>=3 OR ?=1)",id,me.level);
    if(!target||target.version!==d.version)fail(409,"La cuenta cambió o no tienes permiso para editarla.");
    const [alias,email,name]=validProfile({name:d.name,username:d.username??target.alias??target.username,email:d.email??target.email});
    const identityChanged=alias!==(target.alias||target.username)||email!==target.email;
    const code=(d.reset||(!target.credential&&identityChanged))?random():null;
    const invalidate=!!code||identityChanged||!d.active||target.level!==level;
    const r=await run(db,"UPDATE portal_users SET alias=?,email=?,name=?,level=?,active=?,version=version+1,credential=CASE WHEN ?=1 THEN NULL ELSE credential END,activation=CASE WHEN ?=1 THEN ? WHEN ?=1 THEN NULL ELSE activation END,activation_until=CASE WHEN ?=1 THEN ? WHEN ?=1 THEN NULL ELSE activation_until END WHERE id=? AND version=? AND (level>=3 OR ?=1) AND "+guard,alias,email,name,level,Number(d.active),Number(!!code),Number(!!code),code?await sha(code):null,Number(invalidate),Number(!!code),now()+86400,Number(invalidate),id,d.version,me.level,me.id,me.level);
    if(!r.meta.changes)fail(409,"La cuenta cambió o no tienes permiso para editarla.");
    if(invalidate)await run(db,"DELETE FROM portal_sessions WHERE user_id=?",id);
    await auditEvent(db,me.id,"usuario_edicion",1).catch(()=>{});if(code){const sent=d.active?await sendInvite(env,email,code):false;return sent?{ok:true,sent:true}:{code,sent:false};}return {ok:true};
  }
  fail(405,"Método no disponible.");
}
export default {async fetch(req,env,ctx){
  const origin=req.headers.get("Origin"),headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Type":"application/json; charset=utf-8","Vary":"Origin"};
  if(origin && origin!==originGH && origin!==new URL(req.url).origin)return new Response(null,{status:403,headers});
  if(origin){headers["Access-Control-Allow-Origin"]=origin;headers["Access-Control-Allow-Headers"]="Authorization, Content-Type, X-File-Name";headers["Access-Control-Allow-Methods"]="GET,POST,PATCH,DELETE,OPTIONS";}
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(!new URL(req.url).pathname.startsWith("/api/"))return Response.redirect(home,302);
  try{const data=await api(req,env,ctx);if(data instanceof Response){for(const [k,v] of Object.entries(headers))if(k.toLowerCase()!=="content-type")data.headers.set(k,v);return data;}return new Response(JSON.stringify(data),{headers});}
  catch(e){const duplicate=/unique constraint/i.test(String(e.message)+" "+String(e.cause));return new Response(JSON.stringify({error:duplicate?"Ese usuario o correo ya está registrado.":e.status?e.message:"El servicio de cuentas no está disponible."}),{status:duplicate?409:e.status||503,headers});}
}};
