const assets = /* RECURSOS DEL PORTAL */ {};
const readMethods = ["GET", "HEAD"];
const permissions = { consulta:5, cruce:4, exportacion:3, usuarios:2 };
const assetLevels = {
  "engine.js":5, "files.js":5, "app.js":5, "sesion.js":5,
  "cruce.js":4, "exportar.js":3, "usuarios.js":2,
};
const mime = { html:"text/html", js:"text/javascript", css:"text/css", svg:"image/svg+xml" };
const headers = {
  "Cache-Control":"private, no-store, max-age=0",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer",
  "X-Robots-Tag":"noindex, nofollow, noarchive",
  "Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
};
const cookieName = "__Host-torax-entrada";
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function result(body, type, status=200, extra={}) {
  return new Response(body, {status, headers:{...headers,"Content-Type":type+"; charset=utf-8",...extra}});
}
const json = (body, status=200, extra={}) => result(JSON.stringify(body), "application/json",status,extra);
const html = (body, status=200) => result(body,"text/html",status);
function escapeHTML(text) {
  return String(text).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function notice(title, message, action="", status=200, entrance=false) {
  const values = {TITLE:escapeHTML(title),MESSAGE:escapeHTML(message),ACTION:action,ENTRY:entrance?'<script src="/entrada.js" defer></script>':""};
  return html(assets["ingreso.html"].replace(/\{\{(TITLE|MESSAGE|ACTION|ENTRY)\}\}/g,(_,key)=>values[key]),status);
}
const signIn = '<a class="login-action" target="_top" href="/signin-with-chatgpt?return_to=%2F">Iniciar sesión con ChatGPT</a>';
const signOut = '<a class="login-action" target="_top" href="/signout-with-chatgpt?return_to=%2F">Cambiar de cuenta</a>';
const noLink = () => notice("Abre tu enlace de acceso","Usa el vínculo completo que te compartió el administrador del Instituto del Tórax.", "", 403);
async function correctLink(token, expected) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token || "") || !/^[a-f0-9]{64}$/.test(expected || "")) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)));
  return digest.every((v,i)=>v===Number.parseInt(expected.slice(i*2,i*2+2),16));
}
async function readBody(req) {
  if (req.headers.get("Origin") !== new URL(req.url).origin || req.headers.get("Sec-Fetch-Site")==="cross-site") {
    throw new HttpError(403,"Vuelve a abrir el formulario desde el portal.");
  }
  if ((req.headers.get("Content-Type") || "").split(";")[0].trim() !== "application/json")
    throw new HttpError(415,"El formulario requiere datos JSON.");
  const reader=req.body?.getReader(); if(!reader)throw new HttpError(400,"Faltan los datos del formulario.");
  let len=0; const decoder=new TextDecoder(); let text="";
  while(true){const {value,done}=await reader.read();if(done)break;len+=value.byteLength;
    if(len>4096){await reader.cancel();throw new HttpError(413,"El formulario es demasiado largo.");}
    text+=decoder.decode(value,{stream:true});
  }
  let data;
  try { data=JSON.parse(text+decoder.decode()); } catch { throw new HttpError(400,"El formulario contiene datos no válidos."); }
  if(!data || typeof data!=="object" || Array.isArray(data)) throw new HttpError(400,"Revisa los datos del formulario.");
  return data;
}
async function ensureAdmin(env) {
  const email=String(env.PORTAL_OWNER_EMAIL||"").trim().toLowerCase();
  if(!env.DB || !email)throw new HttpError(503,"El portal aún no tiene disponible su configuración de cuentas.");
  await env.DB.prepare("INSERT INTO portal_users (id,username,email,name,level) VALUES ('admin','admin',?,'Administrador del Instituto',1) ON CONFLICT(id) DO NOTHING").bind(email).run();
}
async function principal(req,env) {
  const subject=req.headers.get("oai-authenticated-user-id");
  const email=req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  if(!subject || !email) return {signed:false,account:null};
  const db=env.DB;
  let row=await db.prepare("SELECT * FROM portal_users WHERE subject=?").bind(subject).first();
  if(!row) {
    await db.prepare("UPDATE portal_users SET subject=? WHERE email=? AND subject IS NULL AND active=1").bind(subject,email).run();
    row=await db.prepare("SELECT * FROM portal_users WHERE subject=?").bind(subject).first();
  }
  return {signed:true,account:row?.active ? row : null};
}
function clientAccount(row,withEmail=false) {
  return {id:row.id,username:row.username,name:row.name,level:row.level,active:!!row.active,
    version:row.version,owner:row.id==="admin",...(withEmail?{email:row.email,linked:!!row.subject}:{})};
}
function validate(body,creating) {
  const name=typeof body.name==="string"?body.name.trim():"";
  if(!name||name.length>80 || /[\u0000-\u001f\u007f]/.test(name)) throw new HttpError(400,"Escribe un nombre de hasta 80 caracteres.");
  if(!Number.isInteger(body.level)||body.level<1||body.level>5)throw new HttpError(400,"Elige un nivel entre 1 y 5.");
  if(creating){
    const username=typeof body.username==="string"?body.username.trim().toLowerCase():"";
    const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
    if(!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) throw new HttpError(400,"Usa de 3 a 32 letras sin tildes, números, puntos, guiones o guiones bajos para el usuario.");
    if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new HttpError(400,"Revisa el correo de inicio de sesión.");
    return {username,email,name,level:body.level};
  }
  if(typeof body.active!=="boolean" || !Number.isSafeInteger(body.version) || body.version<1)throw new HttpError(400,"Vuelve a cargar la cuenta antes de editarla.");
  return {name,level:body.level,active:body.active?1:0,version:body.version};
}
async function manage(req,path,db,me) {
  const canAssign = lvl => me.level===1 || (me.level===2 && lvl>=3);
  if(me.level>2) throw new HttpError(403,"Tu nivel no permite administrar usuarios.");
  const collection=path==="/api/usuarios";
  const id=collection?null:path.slice("/api/usuarios/".length);
  if(collection && req.method==="GET"){
    const {results}=await db.prepare("SELECT * FROM portal_users WHERE ?=1 OR level>=3 ORDER BY level, name COLLATE NOCASE, username").bind(me.level).all();
    return json({users:results.map(row=>clientAccount(row,true))});
  }
  if((collection && req.method!=="POST")||(!collection && req.method!=="PATCH"))
    throw new HttpError(405,"Método no disponible.");
  const data=validate(await readBody(req),collection);
  if(!canAssign(data.level))throw new HttpError(403,"Solo puedes asignar los niveles que administras.");
  const actorGuard = "EXISTS (SELECT 1 FROM portal_users AS actor WHERE actor.id=? AND actor.active=1 AND actor.level=?)";
  if(collection){
    try{
      const insert=await db.prepare("INSERT INTO portal_users (id,username,email,name,level) SELECT ?,?,?,?,? WHERE "+actorGuard)
        .bind(crypto.randomUUID(),data.username,data.email,data.name,data.level,me.id,me.level).run();
      if(!insert.meta.changes)throw new HttpError(403,"Tu permiso de administración cambió.");
    }catch(error){
      if(/unique constraint/i.test(String(error.message)+" "+String(error.cause?.message)))
        throw new HttpError(409,"Ese usuario o correo ya está registrado.");
      throw error;
    }
    return json({ok:true},201);
  }
  if(id==="admin" || id===me.id)throw new HttpError(403,"La cuenta principal y tu propia cuenta están protegidas.");
  const row=await db.prepare("SELECT level FROM portal_users WHERE id=?").bind(id).first();
  if(!row)throw new HttpError(404,"No se encontró el usuario.");
  if(!canAssign(row.level))throw new HttpError(403,"Ese usuario está fuera de los niveles que administras.");
  const updated=await db.prepare("UPDATE portal_users SET name=?, level=?, active=?, version=version+1 WHERE id=? AND version=? AND (level>=3 OR ?=1) AND "+actorGuard)
    .bind(data.name,data.level,data.active,id,data.version,me.level,me.id,me.level).run();
  if(!updated.meta.changes)throw new HttpError(409,"Los permisos o la cuenta cambiaron. Actualiza la lista y vuelve a intentarlo.");
  return json({ok:true});
}
function portal(user){
  const context={LEVEL:String(user.level),USER:escapeHTML(user.username),NAME:escapeHTML(user.name),
    CROSS:user.level<=4?'<script defer src="/cruce.js"></script>':"",
    EXPORT:user.level<=3?'<script defer src="/exportar.js"></script>':"",
    MANAGE:user.level<=2?'<script defer src="/usuarios.js"></script>':""};
  return html(assets["index.html"].replace(/\{\{(LEVEL|USER|NAME|CROSS|EXPORT|MANAGE)\}\}/g,(_,key)=>context[key]));
}
async function route(req,env){
  const path=new URL(req.url).pathname;
  const get=readMethods.includes(req.method);
  if(get && ["/style.css","/marca.svg","/entrada.js"].includes(path)){
    const name=path.slice(1);return result(assets[name],mime[name.split(".").pop()]);
  }
  if(get && path==="/robots.txt")return result("User-agent: *\nDisallow: /\n","text/plain");
  if(get && path==="/entrada")return notice("Abriendo el portal","Estamos comprobando tu vínculo de acceso.", "",200,true);
  if(path==="/api/vinculo" && req.method==="POST"){
    const data=await readBody(req);
    if(!await correctLink(data.token,env.PORTAL_ENTRY_SHA256))throw new HttpError(403,"El vínculo está incompleto o dejó de ser válido.");
    await ensureAdmin(env);
    return json({ok:true},200,{"Set-Cookie":cookieName+"="+data.token+"; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax"});
  }
  const isAPI=path.startsWith("/api/");
  const token=(req.headers.get("Cookie")||"").split(";").map(c=>c.trim()).find(c=>c.startsWith(cookieName+"="))?.slice(cookieName.length+1);
  if(!await correctLink(token,env.PORTAL_ENTRY_SHA256))return isAPI?json({error:"Abre el vínculo de acceso del instituto."},403):noLink();
  if(get && path==="/salir")return result(null,"text/plain",302,{Location:"/signout-with-chatgpt?return_to=%2Fingreso"});
  if(get && path==="/ingreso")return notice("Inicia sesión","Usa la cuenta de ChatGPT vinculada al correo que registró el administrador del instituto.",signIn);
  const {signed,account}=await principal(req,env);
  if(!account){
    const status=signed?403:401;
    const message=signed?"El correo de esta sesión no tiene un usuario activo. Revisa con el administrador qué correo registró.":"Usa la cuenta de ChatGPT vinculada al correo que registró el administrador del instituto.";
    return isAPI?json({error:message},status):notice(signed?"Cuenta sin acceso":"Inicia sesión",message,signed?signOut:signIn,signed?403:200);
  }
  if(get && path==="/")return portal(account);
  if(req.method==="GET" && path==="/api/sesion")return json(clientAccount(account));
  if(req.method==="GET" && path.startsWith("/api/permiso/")){
    const level=permissions[path.slice("/api/permiso/".length)];
    if(typeof level!=="number" || account.level>level)throw new HttpError(403,"Tu nivel no permite esta operación.");
    return json({level:account.level});
  }
  if(path==="/api/usuarios" || /^\/api\/usuarios\/[a-z0-9-]{1,64}$/.test(path))return manage(req,path,env.DB,account);
  const name=path.slice(1);
  if(get && Object.hasOwn(assetLevels,name)){
    if(account.level>assetLevels[name])throw new HttpError(403,"El recurso requiere otro nivel de permiso.");
    return result(assets[name],mime.js);
  }
  throw new HttpError(404,"No se encontró esta página.");
}
export default {
  async fetch(req,env) {
    try {
      const res=await route(req,env);
      return req.method==="HEAD"?new Response(null,{headers:res.headers,status:res.status}):res;
    }catch(error){
      const status=error instanceof HttpError?error.status:503;
      return json({error:status===503?"No se pudo acceder al servicio de cuentas. Inténtalo de nuevo.":error.message},status);
    }
  },
};
