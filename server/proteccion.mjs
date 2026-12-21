// Migraciones aditivas. Una instancia solo recuerda esquemas que terminó de preparar.
const schemasReady=new WeakMap();
async function ensure(db,key,setup){
 let tasks=schemasReady.get(db);
 if(!tasks){tasks=new Map();schemasReady.set(db,tasks);}
 if(!tasks.has(key))tasks.set(key,setup().catch(e=>{tasks.delete(key);throw e;}));
 return tasks.get(key);
}
async function extend(db,table,columns){
 const info=(await db.prepare("PRAGMA table_info("+table+")").all()).results;
 for(const [key,type] of Object.entries(columns))if(!info.some(c=>c.name===key)){
  try{await run(db,"ALTER TABLE "+table+" ADD COLUMN "+key+" "+type);}
  catch(e){const check=await db.prepare("PRAGMA table_info("+table+")").all();
    if(!check.results.some(c=>c.name===key))throw e;}
 }
}
const securitySchema=db=>ensure(db,"security",async()=>{
 await run(db,"CREATE TABLE IF NOT EXISTS portal_security(uid TEXT PRIMARY KEY, factor TEXT, recovery TEXT, counter INTEGER DEFAULT -1, idle INTEGER DEFAULT 30, denied TEXT DEFAULT '[]')");
 await run(db,"CREATE TABLE IF NOT EXISTS portal_activity(sid TEXT PRIMARY KEY, last INTEGER, device TEXT)");
 await run(db,"CREATE TABLE IF NOT EXISTS portal_backup(day TEXT PRIMARY KEY, finished INTEGER DEFAULT 0, started INTEGER, records INTEGER DEFAULT 0)");
});
const actions=["pago_editar","pago_eliminar","soporte","mensajes","exportacion","cruce"];
const allowed=(me,key)=>!JSON.parse(me.denied||"[]").includes(key);
async function vaultKey(env,domain){
 const material=await crypto.subtle.importKey("raw",encoder.encode(env.PORTAL_PEPPER),"HKDF",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:encoder.encode("torax-v1"),info:encoder.encode(domain)},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function seal(env,domain,data){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},await vaultKey(env,domain),data);
 const out=new Uint8Array(cipher.byteLength+12);out.set(iv);out.set(new Uint8Array(cipher),12);return out;
}
async function unseal(env,domain,data){
 const v=new Uint8Array(data);
 return crypto.subtle.decrypt({name:"AES-GCM",iv:v.slice(0,12)},await vaultKey(env,domain),v.slice(12));
}
const unhex=s=>Uint8Array.from(s.match(/../g),n=>parseInt(n,16));
function base32(key){
 const bits=Array.from(key,b=>b.toString(2).padStart(8,"0")).join("");
 return bits.match(/.{5}/g).map(x=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[parseInt(x,2)]).join("");
}
async function checkCode(key,code){
 if(typeof code!=="string"||!/^\d{6}$/.test(code))return -1;
 const k=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-1"},false,["sign"]);
 for(const diff of [0,-1,1]){
  const counter=Math.floor(now()/30)+diff,bytes=new DataView(new ArrayBuffer(8));bytes.setBigUint64(0,BigInt(counter));
  const mac=new DataView(await crypto.subtle.sign("HMAC",k,bytes));
  const n=(mac.getUint32(mac.getUint8(19)&15)&0x7fffffff)%1000000;
  if(equal(code,String(n).padStart(6,"0")))return counter;
 }
 return -1;
}
async function verifyFactor(env,u,row,code){
 const key=await unseal(env,"mfa/"+u.id,unhex(row.factor));
 const n=await checkCode(key,code);
 if(n>=0){
  const r=await run(env.DB,"UPDATE portal_security SET counter=? WHERE uid=? AND counter<? AND factor=?",n,u.id,n,row.factor);
  if(r.meta.changes)return;
 }else if(typeof code==="string"&&/^[a-f0-9]{24}$/.test(code)){
  const r=await run(env.DB,"UPDATE portal_security SET recovery=NULL,factor=NULL,counter=-1 WHERE uid=? AND recovery=? AND factor=?",u.id,await sha("rescate/"+code),row.factor);
  if(r.meta.changes){
   await run(env.DB,"DELETE FROM portal_sessions WHERE user_id=?",u.id);
   await auditEvent(env.DB,u.id,"recuperacion_factor");
   return true;
  }
 }
 fail(403,"Código incorrecto o ya usado. Espera al próximo código.");
}
async function securityApi(req,env,me,m,sid){
 const db=env.DB,uid=me.id;
 const config=await one(db,"SELECT * FROM portal_security WHERE uid=?",uid);
 if(m==="GET"){
  const sessions=(await db.prepare("SELECT a.device,a.last,s.expires,s.digest=? AS current FROM portal_sessions s LEFT JOIN portal_activity a ON a.sid=s.digest WHERE s.user_id=? AND s.expires>? ORDER BY current DESC").bind(sid,uid,now()).all()).results;
  const backup=me.level===1?await one(db,"SELECT day,finished,records FROM portal_backup WHERE finished>0 ORDER BY day DESC LIMIT 1"):undefined;
  return {sessions,backup,idle:me.idle,mfa:!!config?.factor};
 }
 if(m!=="POST")fail(405,"Método no disponible.");
 const d=await body(req);
 if(d.action==="activity"){
  await run(db,"UPDATE portal_activity SET last=? WHERE sid=?",now(),sid);return {ok:true};
 }
 if(d.action==="revoke"){
  await run(db,"DELETE FROM portal_sessions WHERE user_id=? AND digest<>?",uid,sid);
 }else if(d.action==="idle"&&[5,15,30,60,120].includes(d.idle)){
  await run(db,"INSERT INTO portal_security(uid,idle) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET idle=excluded.idle",uid,d.idle);
 }else if(d.action==="backup"&&me.level===1){
  await dailyBackup(env);return {ok:true};
 }else{
  await rate(db,req,"mfa:"+uid,10);
  if(typeof d.password!=="string"||!equal(me.credential,await credential(d.password,env.PORTAL_PEPPER,me.credential.split(".")[0])))fail(403,"Comprueba tu contraseña actual.");
  if(d.action==="enroll"&&!config?.factor){
   const key=crypto.getRandomValues(new Uint8Array(20));
   return {secret:base32(key),ticket:hex(await seal(env,"alta/"+uid,encoder.encode(JSON.stringify({key:hex(key),until:now()+600,sid}))))};
  }
  if(d.action==="enable"&&!config?.factor){
   let ticket;
   try{ticket=JSON.parse(new TextDecoder().decode(await unseal(env,"alta/"+uid,unhex(d.ticket))));}catch{fail(400,"Reinicia la activación.");}
   if(ticket.until<now()||ticket.sid!==sid)fail(400,"Reinicia la activación.");
   const key=unhex(ticket.key),counter=await checkCode(key,d.code);
   if(counter<0)fail(400,"Verifica el código y la hora del dispositivo.");
   const recovery=random().slice(0,24);
   const r=await run(db,"INSERT INTO portal_security(uid,factor,recovery,counter) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET factor=excluded.factor,recovery=excluded.recovery,counter=excluded.counter WHERE factor IS NULL",uid,hex(await seal(env,"mfa/"+uid,key)),await sha("rescate/"+recovery),counter);
   if(!r.meta.changes)fail(409,"Actualiza la configuración.");
   await run(db,"DELETE FROM portal_sessions WHERE user_id=? AND digest<>?",uid,sid);
   await auditEvent(db,uid,"seguridad");
   return {recovery};
  }
  if(d.action!=="disable"||!config?.factor)fail(400,"Opción no disponible.");
  await verifyFactor(env,me,config,d.code);
  await run(db,"UPDATE portal_security SET factor=NULL,recovery=NULL,counter=-1 WHERE uid=? AND factor=?",uid,config.factor);
  await run(db,"DELETE FROM portal_sessions WHERE user_id=? AND digest<>?",uid,sid);
 }
 await auditEvent(db,uid,"seguridad");return {ok:true};
}
// Instantánea diaria al primer acceso. No se copian sesiones, contraseñas ni factores.
function requestBackup(env,ctx){
 // Ningún dato, ruta o fecha de la copia procede de la solicitud.
 if(!ctx?.waitUntil)return;
 ctx.waitUntil(securitySchema(env.DB).then(()=>dailyBackup(env)).catch(()=>{
  console.error("No se pudo confirmar la copia diaria de gestión.");
 }));
}
async function dailyBackup(env){
 if(!env.CHAT)fail(503,"Almacenamiento no disponible.");
 const db=env.DB,day=new Date(Date.now()-18000000).toISOString().slice(0,10);
 if((await one(db,"SELECT finished FROM portal_backup WHERE day=?",day))?.finished)return;
 const claim=await run(db,"INSERT INTO portal_backup(day,started) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET started=excluded.started WHERE finished=0 AND started<?",day,now(),now()-300);
 if(!claim.meta.changes)return;
 try{
  let records=0;
  const tables=(await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.map(r=>r.name);
  for(const table of ["portal_payments_v1","portal_tasks_v1","portal_documents","portal_users"]){
   if(!tables.includes(table))continue;
   for(let i=0;;i++){
    const fields=table==="portal_users"?"id,alias,name,level,active":"*";
    const rows=(await db.prepare("SELECT "+fields+" FROM "+table+" ORDER BY id LIMIT 200 OFFSET ?").bind(i*200).all()).results;
    if(!rows.length)break;
    const key="copias/"+day+"/"+table+"/"+i;
    const put=await env.CHAT.put(key,await seal(env,key,encoder.encode(JSON.stringify(rows))));
    if(!put)throw Error("Copia incompleta");
    const copy=await env.CHAT.get(key);
    if(!copy||new TextDecoder().decode(await unseal(env,key,await copy.arrayBuffer()))!==JSON.stringify(rows))throw Error("Copia sin verificar");
    records+=rows.length;if(rows.length<200)break;
   }
  }
  await run(db,"UPDATE portal_backup SET finished=?,records=? WHERE day=?",now(),records,day);
 }catch{fail(503,"No se pudo completar la copia. El servicio volverá a intentarlo después de cinco minutos.");}
}
