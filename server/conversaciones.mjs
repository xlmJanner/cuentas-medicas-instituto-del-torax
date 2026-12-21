const chatSetup=db=>ensure(db,"chat",async()=>{
 await extend(db,"portal_messages",{reply:"INTEGER",invoice_id:"TEXT",pinned:"INTEGER DEFAULT 0",edited:"INTEGER",removed:"INTEGER DEFAULT 0",changed:"INTEGER DEFAULT 0"});
 await run(db,"CREATE TABLE IF NOT EXISTS portal_reactions(mid INTEGER,uid TEXT,emoji TEXT,PRIMARY KEY(mid,uid))");
 await run(db,"CREATE TABLE IF NOT EXISTS portal_typing(sender TEXT PRIMARY KEY,recipient TEXT,until INTEGER)");
});
const chatFields="id,sender,content,created,filename,mime,bytes,reply,invoice_id,pinned,edited,removed,coalesce((SELECT name FROM portal_users WHERE id=sender),'Cuenta eliminada') AS author";
async function conversation(db,me,peer){
 if(peer==="familia"){
  const member=await one(db,"SELECT since_id FROM portal_group_members WHERE user_id=?",me.id);
  return {where:"recipient='familia' AND id>?",args:[member?.since_id??Number.MAX_SAFE_INTEGER]};
 }
 return {where:"((sender=? AND recipient=?) OR (sender=? AND recipient=?))",args:[me.id,peer,peer,me.id]};
}
async function alterChat(db,me,peer,d){
 if(d.op==="typing"){
  await run(db,"INSERT INTO portal_typing VALUES(?,?,?) ON CONFLICT(sender) DO UPDATE SET recipient=excluded.recipient,until=excluded.until",me.id,peer,now()+4);
  return {ok:true};
 }
 const {where,args}=await conversation(db,me,peer);
 if(!Number.isSafeInteger(d.id))fail(400,"Mensaje no válido.");
 const row=await one(db,"SELECT sender,object_key FROM portal_messages WHERE id=? AND removed=0 AND "+where,d.id,...args);
 if(!row)fail(404,"Mensaje no disponible.");
 if(d.op==="react"){
  if(!["👍","❤️","✅","😂","🙏","👀",""].includes(d.emoji))fail(400,"Reacción no válida.");
  if(d.emoji)await run(db,"INSERT INTO portal_reactions VALUES (?,?,?) ON CONFLICT(mid,uid) DO UPDATE SET emoji=excluded.emoji",d.id,me.id,d.emoji);
  else await run(db,"DELETE FROM portal_reactions WHERE mid=? AND uid=?",d.id,me.id);
  await run(db,"UPDATE portal_messages SET changed=? WHERE id=?",now(),d.id);
 }else if(d.op==="pin"&&typeof d.pin==="boolean"){
  await run(db,"UPDATE portal_messages SET pinned=?,changed=? WHERE id=? AND removed=0",+d.pin,now(),d.id);
 }else if(row.sender===me.id&&d.op==="edit"&&typeof d.text==="string"&&d.text.trim()&&d.text.length<=2000){
  await run(db,"UPDATE portal_messages SET content=?,changed=?,edited=? WHERE id=? AND removed=0",d.text.trim(),now(),now(),d.id);
 }else if(row.sender===me.id&&d.op==="delete"){
  await run(db,"UPDATE portal_messages SET content='',filename=NULL,mime=NULL,bytes=0,invoice_id=NULL,pinned=0,removed=1,seen=1,changed=? WHERE id=?",now(),d.id);
  await auditEvent(db,me.id,"mensaje_eliminado",1);
 }else fail(403,"No puedes modificar este mensaje.");
 return {ok:true};
}
async function enrichChat(db,me,peer,params,page,stamp){
 const {where,args}=await conversation(db,me,peer);
 const since=Number(params.get("since")),first=Number(params.get("first")),last=Number(params.get("after"));
 if(since>0&&first>0&&last>=first){
  page.changes=(await db.prepare("SELECT "+chatFields+" FROM portal_messages WHERE "+where+" AND id BETWEEN ? AND ? AND changed>=? LIMIT 101").bind(...args,first,last,since).all()).results;
  if(page.changes.length>100)page.reset=true;
 }
 const typing=await one(db,"SELECT u.name FROM portal_typing t JOIN portal_users u ON t.sender=u.id WHERE t.recipient=? AND t.until>? AND t.sender<>? AND (t.sender=? OR ?='familia') AND u.active=1 LIMIT 1",peer==="familia"?peer:me.id,now(),me.id,peer,peer);
 if(typing)page.typing=typing.name;
 page.stamp=stamp;
 const messages=[...page.messages,...(page.changes||[])];
 if(messages.length){
  const ids=JSON.stringify(messages.map(m=>m.id)),replies=JSON.stringify(messages.map(m=>m.reply).filter(Boolean));
  const reactions=(await db.prepare("SELECT mid,emoji,count(*) AS n,max(uid=?) AS mine FROM portal_reactions WHERE mid IN(SELECT value FROM json_each(?)) GROUP BY mid,emoji").bind(me.id,ids).all()).results;
  const quotes=replies==="[]"?[]:(await db.prepare("SELECT id,substr(coalesce(nullif(content,''),filename,'Mensaje eliminado'),1,100) AS quote FROM portal_messages WHERE "+where+" AND id IN(SELECT value FROM json_each(?))").bind(...args,replies).all()).results;
  for(const m of messages){
   if(me.level>4)delete m.invoice_id;
   if(m.reply)m.quote=quotes.find(q=>q.id===m.reply)?.quote;
   if(!m.removed)m.reactions=reactions.filter(r=>r.mid===m.id);
  }
 }
 return page;
}
