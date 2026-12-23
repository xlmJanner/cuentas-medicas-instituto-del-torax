"use strict";
const Access=(()=>{
  const service="https://conciliamed-janner.xlmjanner.chatgpt.site";
  const address=new URL("./",location.href);
  let token="",me=null;
  let reset=new URLSearchParams(location.hash.slice(1)).get("restablecer");
  let activation=reset||new URLSearchParams(location.hash.slice(1)).get("activar");
  const form=document.querySelector("#ingreso");
  const sessionKey="torax-session-v3", version="20261223-3";
  const tabRead=()=>{try{return sessionStorage.getItem(sessionKey)||"";}catch{return "";}};
  const tabWrite=value=>{try{value?sessionStorage.setItem(sessionKey,value):sessionStorage.removeItem(sessionKey);}catch{}};
  let saved=activation?"":Dispositivo.read(),activeCookie="", tabToken=activation?"":tabRead();
  let restoring=!!(saved||tabToken)&&!activation;
  const submit=form.querySelector("#continuar"),other=form.querySelector("#otra-cuenta");
  const pass=form.elements.password,confirm=form.elements.confirm;
  prepararContrasenas(form);
  function loginMode(){
    const quick=restoring;
    document.querySelector("#identidad").hidden=!!activation||quick;
    form.elements.username.required=!activation&&!quick;
    pass.closest(".password-control").hidden=quick;
    document.querySelector("#etiqueta").closest("label").hidden=quick;
    pass.required=!quick;
    confirm.closest(".password-control").hidden=!activation;
    document.querySelector("#confirmacion").hidden=!activation;
    confirm.required=!!activation;
    document.querySelector("#recordar").hidden=!!activation||quick;
    other.hidden=true;
    submit.hidden=quick;
    if(!activation){document.querySelector("#title").textContent=quick?"Restaurando sesión…":"Iniciar sesión";submit.textContent="Ingresar";}
  }
  function forgetSaved(){Dispositivo.forget(saved);saved="";tabToken="";tabWrite("");token="";restoring=false;loginMode();}
  other.onclick=()=>{forgetSaved();form.elements.username.focus();};
  loginMode();
  window.addEventListener("hashchange",()=>{
    const params=new URLSearchParams(location.hash.slice(1));if(params.get("activar")||params.get("restablecer"))location.reload();
  });
  if(activation){
    document.querySelector("#title").textContent=reset?"Restablecer contraseña":"Crea tu contraseña";
    document.querySelector("#identidad").hidden=true;form.elements.username.required=false;
    form.elements.password.minLength=12;form.elements.password.autocomplete="new-password";
    document.querySelector("#etiqueta").textContent="Nueva contraseña · mínimo 12 caracteres";
    document.querySelector("#confirmacion").hidden=false;form.elements.confirm.required=true;
    document.querySelector("#continuar").textContent=reset?"Guardar nueva contraseña":"Activar mi acceso";
  }
  async function response(path,opts={}){
    return fetch(service+path,{...opts,cache:"no-store",credentials:"omit",headers:{...opts.headers,...(token?{Authorization:"Bearer "+token}:{})}});
  }
  async function call(path,data,method="POST"){
    const res=await response(path,{method,body:JSON.stringify(data),headers:{"Content-Type":"application/json"}});
    const payload=await res.json().catch(()=>({error:"El servicio de cuentas no respondió. Inténtalo de nuevo."}));
    if(!res.ok || payload.error)throw Error(payload.error||"No se pudo completar la operación.");return payload;
  }
  async function start(user){
    const page=await fetch(new URL("panel.html?v="+version,address),{cache:"no-cache"});if(!page.ok)throw Error("No se pudo cargar el panel.");
    const parsed=new DOMParser().parseFromString(await page.text(),"text/html");
    const body=document.body;
    body.replaceChildren(...Array.from(parsed.body.childNodes,node=>document.importNode(node,true)));
    body.className="";body.dataset.uid=user.id;body.dataset.denied=JSON.stringify(user.level===1?[]:user.denied||[]);body.dataset.user=user.username;body.dataset.level=user.level;body.dataset.archive=String(user.filesEnabled===true);
    body.querySelector("#usuario-menu").textContent=user.name;
    body.querySelector(".account-chip")?.remove();
    for(const file of ["engine.js","files.js","sesion.js","archivo.js",...(user.level<=4?["cruce.js","multicruce.js","asistencia.js"]:[]),...(user.level<=3?["exportar.js","consolidado.js","tabla-dinamica.js"]:[]),...(user.level<=2?["usuarios.js"]:[]),"gestion.js","portal.js","datos.js","informes.js","pagos.js","productividad.js","workspace.js","mensajes.js","guia-facturacion.js","app.js"]){
      await new Promise((ok,bad)=>{const s=document.createElement("script");s.src=new URL(file+"?v="+version,address);s.onload=ok;s.onerror=()=>bad(Error("No se pudo cargar "+file));document.head.append(s);});
    }
    document.querySelector("#cerrar-sesion").onclick=async e=>{e.preventDefault();try{await call("/api/salir",{});}finally{Dispositivo.forget();tabWrite("");try{for(const k of ["pago","tarea"])sessionStorage.removeItem("cm.form."+k);}catch{}token="";location.replace(address.href);}};
    const own=document.querySelector("#mi-cuenta");own.hidden=user.level>2;if(user.level<=2)own.onclick=profile;
    Mejoras.mount(user);if(Portal.chat)Mensajes.start();Productivity.mountTasks();Workspace.record("Inicio de sesión");Workspace.startUpdates(version);
  }
  function profile(){
    if(!me||me.level>2)return;
    modal("Mi cuenta",'<form id="perfil"><label class="field">Nombre<input class="input" name="name" required maxlength="80"></label><label class="field">Nombre de usuario<input class="input" name="username" required minlength="3" maxlength="32"></label><label class="field">Correo<input class="input" name="email" type="email" required></label><label class="field">Contraseña actual<input class="input" name="current" type="password" autocomplete="current-password" required></label><label class="field">Nueva contraseña (opcional)<input class="input" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128"></label><button class="btn primary">Guardar cambios</button><span role="alert"></span></form>');
    const f=document.querySelector("#perfil");prepararContrasenas(f);for(const k of ["name","username","email"])f.elements[k].value=me[k];
    f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector("button.btn.primary");b.disabled=true;try{await call("/api/perfil",Object.fromEntries(new FormData(f)),"PATCH");await call("/api/salir",{}).catch(()=>{});Dispositivo.forget();tabWrite("");location.replace(address.href);}catch(err){f.querySelector('[role=alert]').textContent=err.message;b.disabled=false;}};
  }
  function showInvite(code){
    const url=new URL(address);url.hash=new URLSearchParams({activar:code});
    modal("Enlace de activación",'<p>Comparte este enlace con la persona que recibirá la cuenta. Puede usarlo una vez durante las próximas 24 horas para elegir su contraseña.</p><label class="field">Enlace personal<input class="input" id="link-equipo" readonly></label><a class="btn primary" id="abrir-activacion" target="_blank" rel="noopener noreferrer">Abrir para crear contraseña</a> <button type="button" class="btn" id="copiar">Copiar enlace</button>');
    const input=document.getElementById("link-equipo");input.value=url.href;document.getElementById("abrir-activacion").href=url.href;
    document.getElementById("copiar").onclick=async()=>{input.select();try{await navigator.clipboard.writeText(url.href);notify("Enlace copiado.");}catch{notify("Selecciona y copia el enlace.");}};
  }

  const recovery=form.querySelector(".login-recovery"),recoveryButton=document.querySelector("#enviar-recuperacion"),recoveryEmail=document.querySelector("#correo-recuperacion"),recoveryStatus=document.querySelector("#estado-recuperacion");
  recovery.addEventListener("toggle",()=>{if(recovery.open){const login=form.elements.username.value.trim();if(login.includes("@")&&!recoveryEmail.value)recoveryEmail.value=login;recoveryEmail.focus();}});
  recoveryEmail.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();recoveryButton.click();}});
  recoveryButton.onclick=async()=>{
    const email=recoveryEmail.value.trim();recoveryStatus.textContent="";
    if(!email||email.length>254||!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))){recoveryStatus.textContent="Escribe un correo válido.";return;}
    recoveryButton.disabled=true;
    try{const state=await response("/api/estado").then(r=>r.json());if(state.recoveryEnabled!==true)throw Error("La recuperación por correo aún no está habilitada. Contacta al administrador.");
      const result=await call("/api/recuperar",{email});recoveryStatus.textContent=result.message||"Si el correo está registrado, recibirás un enlace.";
    }catch(err){recoveryStatus.textContent=err.message||"No se pudo solicitar el enlace.";}finally{recoveryButton.disabled=false;}
  };
  if(!restoring)response("/api/estado",{headers:{"Content-Type":"application/json"}})
    .then(async res=>{if(!res.ok || !(await res.json()).disponible)throw Error();})
    .catch(()=>{form.querySelector("#mensaje").textContent="No se pudo contactar con el servicio de cuentas. Comprueba tu conexión y vuelve a intentar.";});
  let temporaryLogin=null;
  form.onsubmit=async e=>{
    e.preventDefault();if(submit.disabled||!form.isConnected)return;const button=submit,feedback=form.querySelector("#mensaje");feedback.textContent="";button.disabled=true;
    try{
      if(restoring && !activation){
        try{token=tabToken||await Dispositivo.recover(saved);}catch{forgetSaved();throw Error("Ingresa tu contraseña para continuar.");}
        const res=await response("/api/sesion");
        if(res.status===401||res.status===403){forgetSaved();throw Error("Tu sesión venció. Ingresa tu contraseña.");}
        if(!res.ok)throw Error("No se pudo verificar la sesión. Vuelve a intentarlo.");
        me=await res.json();activeCookie=saved;tabWrite(token);await start(me);
      }else if(activation){
        if(form.elements.password.value!==form.elements.confirm.value)throw Error("Las contraseñas no coinciden.");
        await call(reset?"/api/restablecer":"/api/activar",{code:activation,password:form.elements.password.value});if(reset){Dispositivo.forget();tabWrite("");}reset=null;activation=null;history.replaceState(null,"",location.pathname+location.search);loginMode();
        for(const toggle of form.querySelectorAll('.eye-control[aria-pressed="true"]'))toggle.click();
        form.reset();document.querySelector("#title").textContent="Iniciar sesión";document.querySelector("#identidad").hidden=false;form.elements.username.required=true;
        document.querySelector("#confirmacion").hidden=true;form.elements.confirm.required=false;form.elements.password.minLength=0;form.elements.password.autocomplete="current-password";document.querySelector("#etiqueta").textContent="Contraseña";button.textContent="Ingresar";feedback.textContent="Contraseña guardada. Ya puedes entrar.";form.elements.username.focus();
      }else{
        if(temporaryLogin&&pass.value!==confirm.value)throw Error("Las contraseñas no coinciden.");
        const credentials=temporaryLogin?{...temporaryLogin,replacement:pass.value}:{username:form.elements.username.value,password:pass.value};
        if(!document.querySelector("#otp").hidden)credentials.code=form.elements.code.value.trim();
        const d=await call("/api/login",credentials);
        if(d.factorRequired){document.querySelector("#otp").hidden=false;form.elements.code.required=true;form.elements.code.focus();feedback.textContent="Escribe el código de tu aplicación de autenticación.";return;}
        if(d.changeRequired){
          temporaryLogin=credentials;
          for(const toggle of form.querySelectorAll('.eye-control[aria-pressed="true"]'))toggle.click();
          pass.value=confirm.value="";
          pass.minLength=confirm.minLength=12;pass.autocomplete="new-password";
          pass.placeholder="Elige una contraseña personal";
          form.elements.username.readOnly=true;
          document.querySelector("#confirmacion").hidden=false;
          confirm.closest(".password-control").hidden=false;confirm.required=true;
          document.querySelector("#title").textContent="Cambia tu contraseña";
          document.querySelector("#etiqueta").textContent="Nueva contraseña · mínimo 12 caracteres";
          recovery.hidden=true;button.textContent="Guardar e ingresar";
          other.hidden=false;other.onclick=()=>{temporaryLogin=null;form.reset();location.reload();};
          pass.focus();return;
        }
        temporaryLogin=null;token=d.token;me=d.user;tabWrite(token);
        let warning=d.recovered?"Usaste tu código de recuperación. Configura nuevamente la verificación en Seguridad.":"";
        if(form.elements.recordar.checked){try{activeCookie=await Dispositivo.remember(token);}catch{warning="Ingresaste, pero este navegador no permitió recordar la sesión.";}}
        if(!form.elements.recordar.checked)Dispositivo.forget();
        form.reset();await start(me);if(warning)notify(warning);}
    }catch(error){if(!form.isConnected){document.body.replaceChildren();const txt=document.createElement("p"),retry=document.createElement("button");txt.textContent="Se interrumpió la carga del panel.";retry.className="btn";retry.textContent="Reintentar";retry.onclick=()=>location.reload();document.body.append(txt,retry);return;}feedback.textContent=error.message==="Failed to fetch"?"No se pudo conectar con el servicio de cuentas.":error.message;if(restoring){button.hidden=false;button.textContent="Reintentar conexión";}}finally{button.disabled=false;}
  };
  if(restoring)form.onsubmit({preventDefault(){}});
  let locking=false;
  function lock(){
   if(locking)return;locking=true;
   const old=token;tabWrite("");Dispositivo.forget(activeCookie);token="";
   try{for(const k of ["pago","tarea"])sessionStorage.removeItem("cm.form."+k);}catch{}
   document.body.replaceChildren();
   fetch(service+"/api/salir",{method:"POST",headers:{Authorization:"Bearer "+old},credentials:"omit",keepalive:true}).catch(()=>{});
   location.replace(address.href);
  }
  async function draftKey(){
   const raw=await crypto.subtle.importKey("raw",new TextEncoder().encode(token),"HKDF",false,["deriveKey"]);
   return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:new TextEncoder().encode("drafts"),info:new TextEncoder().encode(me.id)},raw,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  }
  return {response,showInvite,lock,draftKey};
})();
