"use strict";
const Users = (() => {
  let list = [];
  let currentId = "";
  let requestId = 0, identityEditing = false, accountDeletion=false, ownerDeletion=false,sessionRevocation=false;
  const levels = () => Portal.level === 1 ? [1,2,3,4,5] : [3,4,5];
  const label = level => level + " · " + Portal.levels[level][0];
  const canEdit = u => Portal.canManage && u.username !== Portal.username && levels().includes(u.level) && (!u.owner||(Portal.level===1&&identityEditing));
  const canDelete=u=>accountDeletion&&canEdit(u)&&(!u.owner||(Portal.level===1&&ownerDeletion&&list.some(x=>x.username===Portal.username&&x.level===1&&x.active&&x.linked)));
  const setError = (id, message) => {const el=document.getElementById(id); if(el)el.textContent=message;};
  async function render() {
    if(!Portal.canManage)return;
    const seq=++requestId;
    $("#work").innerHTML = '<section class="section"><div class="section-heading"><h2>Equipo de cuentas médicas</h2>'+btn("user-new","Crear usuario","plus","btn primary")+'</div><div class="panel" id="user-list" aria-live="polite"><p class="empty">Cargando usuarios…</p></div></section>'+
      '<details class="panel role-help"><summary>Funciones de cada nivel</summary><dl>'+[1,2,3,4,5].map(n=>'<dt>'+esc(label(n))+'</dt><dd>'+esc(Portal.levels[n][1])+'</dd>').join("")+'</dl></details>';
    try {
      const data=await Portal.request("/api/usuarios");
      const el=$("#user-list"); if(!el || seq!==requestId)return;
      list=data.users;identityEditing=data.identityEditing===true;accountDeletion=data.accountDeletion===true;ownerDeletion=data.ownerDeletion===true;sessionRevocation=data.sessionRevocation===true;
      if(!list.length){el.innerHTML='<p class="empty">Aún no hay usuarios en los niveles que administras.</p>';return;}
      el.innerHTML='<div class="tbl-wrap"><table class="tbl users-table"><thead><tr><th>Usuario</th><th>Nivel</th><th>Estado</th><th>Acción</th></tr></thead><tbody>'+list.map(u=>
        '<tr><td><strong>'+esc(u.name)+'</strong><small>'+esc(u.username)+' · '+esc(u.email)+'</small></td><td>'+esc(label(u.level))+'</td><td>'+esc(!u.active?"Desactivado":u.linked?"Activo":"Pendiente de primer ingreso")+'</td><td><div class="user-actions">'+(u.username===Portal.username?'<button class="btn" type="button" data-self-profile>Editar mi cuenta</button>':canEdit(u)?btn("user-edit-"+u.id,"Editar","settings","btn")+(data.passwordReset&&u.active?' <button type="button" class="btn" data-set-pass="'+esc(u.id)+'">Restablecer contraseña</button>':"")+(canDelete(u)?btn("user-delete-"+u.id,"Eliminar","trash","btn"):"")+(sessionRevocation?' <button type="button" class="btn" data-revoke="'+esc(u.id)+'">Cerrar sesiones</button>':""):'<span class="dash">Protegida</span>')+'</div></td></tr>').join("")+'</tbody></table></div>';
      if(!identityEditing||!accountDeletion||!ownerDeletion){const note=document.createElement("p");note.className="note";note.style.padding="12px";note.textContent="El servicio de cuentas todavía no tiene la última actualización de permisos. Algunas acciones no están disponibles hasta actualizar el servidor.";el.prepend(note);}
      el.querySelectorAll("[data-set-pass]").forEach(b=>b.onclick=()=>setPass(b.dataset.setPass));
      el.querySelectorAll("[data-revoke]").forEach(b=>b.onclick=async()=>{if(!confirm("¿Cerrar todas las sesiones de esta cuenta?"))return;b.disabled=true;try{await Portal.request("/api/usuarios/"+encodeURIComponent(b.dataset.revoke)+"/sesiones",{method:"DELETE"});notify("Sesiones revocadas.");}catch(e){notify(e.message);}finally{b.disabled=false;}});
      el.querySelector("[data-self-profile]")?.addEventListener("click",()=>document.getElementById("mi-cuenta").click());
    } catch(e) {const el=$("#user-list");if(el && seq===requestId){el.replaceChildren();const p=document.createElement("p");p.className="empty";p.textContent=e.message;el.append(p);const retry=document.createElement("button");retry.type="button";retry.className="btn";retry.textContent="Volver a cargar";retry.onclick=render;el.append(retry);}}
  }
  function setPass(id){
    const u=list.find(row=>row.id===id);
    if(!u?.active||!canEdit(u))return;
    modal("Restablecer contraseña",`<form id="reset-user">
     <p class="body-copy"><strong>${esc(u.name)}</strong> · ${esc(u.username)} · Nivel ${u.level}</p>
     <p class="note">Se cerrarán las sesiones y se invalidarán los enlaces anteriores. Entrega la clave temporal en privado. Vence en 24 horas y deberá cambiarse al ingresar.</p>
     <label class="field">Tu contraseña de administrador<input name="current" class="input" type="password" autocomplete="current-password" maxlength="128" required></label>
     <label class="field">Contraseña temporal de la otra persona<input name="temporary" class="input" type="password" autocomplete="new-password" minlength="12" maxlength="128" placeholder="De 12 a 128 caracteres" required></label>
     <label class="field">Confirmar contraseña temporal<input name="repeat" class="input" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>
     <p role="alert" class="form-error"></p><div class="actions"><button type="button" class="btn" data-do="close">Cancelar</button><button type="submit" class="btn primary">Asignar contraseña temporal</button></div></form>`);
    const f=$("#reset-user"),dialog=$("#modal"),msg=f.querySelector("[role=alert]");
    prepararContrasenas(f);
    dialog.addEventListener("close",()=>f.reset(),{once:true});
    f.onsubmit=async e=>{
     e.preventDefault();
     const b=f.querySelector("[type=submit]"),{current,temporary,repeat}=Object.fromEntries(new FormData(f));
     if(b.disabled)return;
     if(temporary!==repeat){msg.textContent="Las contraseñas temporales no coinciden.";return;}
     b.disabled=true;msg.textContent="";
     try{
      await Portal.request("/api/usuarios/"+encodeURIComponent(id)+"/contrasena",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({current,temporary,version:u.version})});
      f.reset();if(f.isConnected&&dialog.open)dialog.close();
      notify("Contraseña temporal asignada. La persona debe cambiarla al ingresar.");
      if($("#user-list"))await render();
     }catch(err){msg.textContent=err.message;f.elements.current.value="";}
     finally{b.disabled=false;}
    };
  }
  function edit(id) {
    if(!Portal.canManage)return;
    const u=id?list.find(v=>v.id===id):null;
    if(id && (!u || !canEdit(u)))return;
    currentId=id || "";
    const chosen=u?.level || 5;
    const attrs=' class="input" required';
    const form='<form id="user-form"><div class="field"><label for="user-name">Nombre de la persona</label><input id="user-name" name="name" maxlength="80" '+attrs+' value="'+esc(u?.name || "")+'"></div>'+
      (u&&!identityEditing?'<p class="body-copy">'+esc(u.username)+' · '+esc(u.email)+'</p><p class="note">La edición de usuario y correo requiere actualizar el servicio de cuentas.</p>':'<div class="form-grid"><label class="field">Nombre de usuario<input name="username" class="input" minlength="3" maxlength="32" pattern="[a-zA-Z0-9][a-zA-Z0-9._\\-]{2,31}" placeholder="ej. ana.perez" value="'+esc(u?.username||"")+'" autocomplete="off" autocapitalize="none" required></label><label class="field">Correo<input name="email" class="input" type="email" maxlength="254" value="'+esc(u?.email||"")+'" autocomplete="off" autocapitalize="none" required></label></div>'+(!u?'<p class="body-copy">Al crear la cuenta recibirás un enlace para que la persona elija su contraseña.</p>':'<p class="note">Cambiar el correo revoca las sesiones y los enlaces de recuperación anteriores.</p>'))+
      '<label class="field">Nivel de permiso<select id="user-level" name="level">'+options((u?.owner?[1]:levels()).map(n=>[n,label(n)]),chosen)+'</select></label><p id="role-description" class="body-copy">'+esc(Portal.levels[chosen][1])+'</p>'+
      (u?.owner?'<p class="note">La cuenta principal conserva nivel 1 mientras exista. Otro administrador activo de nivel 1 puede eliminarla desde el listado.</p>':u?'<label class="checkrow"><input type="checkbox" name="active" '+(u.active?"checked":"")+'> Usuario activo</label><label class="checkrow"><input type="checkbox" name="reset"> Generar nuevo enlace para definir contraseña</label>':'')+
      '<p id="user-error" class="form-error" role="alert"></p><div class="actions">'+btn("close","Cancelar","close") .replace("<button ","<button type=\"button\" ")+'<button type="submit" class="btn primary">'+(u?"Guardar cambios":"Crear usuario")+'</button></div></form>';
    modal(u?"Editar usuario":"Crear usuario",form);
    $("#user-level").onchange=e=>$("#role-description").textContent=Portal.levels[Number(e.target.value)][1];
    $("#user-form").onsubmit=save;
  }
  async function save(event) {
    event.preventDefault();if(!Portal.canManage)return;
    const form=event.currentTarget,fields=new FormData(form),id=currentId,user=list.find(u=>u.id===id);
    const data={name:String(fields.get("name")).trim(),level:Number(fields.get("level"))};
    if(id){Object.assign(data,{version:user.version,active:user.owner||fields.has("active"),reset:!user.owner&&fields.has("reset")});if(identityEditing)Object.assign(data,{username:fields.get("username"),email:fields.get("email")});}
    else Object.assign(data,{username:fields.get("username"),email:fields.get("email")});
    const submit=form.querySelector('[type="submit"]');submit.disabled=true;setError("user-error","");
    try{
      const outcome=await Portal.request(id?"/api/usuarios/"+encodeURIComponent(id):"/api/usuarios",{method:id?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      $("#modal").close();notify(outcome.sent?"Invitación enviada al correo registrado.":outcome.code?"Cuenta guardada. Comparte el enlace manual de activación.":id?"Datos y permisos del usuario actualizados.":"Usuario creado.");
      if(view()==="usuarios") await render();
      if(outcome.code)Access.showInvite(outcome.code);
    }catch(e){setError("user-error",e.message);submit.disabled=false;}
  }
  async function remove(id){
    const u=list.find(x=>x.id===id);
    if(!u||!canDelete(u)||!confirm("¿Eliminar definitivamente la cuenta de "+u.name+"? Se revocarán sus accesos."))return;
    try{await Portal.request("/api/usuarios/"+encodeURIComponent(id),{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({version:u.version})});notify("Usuario eliminado.");if(view()==="usuarios")await render();}catch(e){notify(e.message);}
  }
  return {render,edit,remove};
})();
