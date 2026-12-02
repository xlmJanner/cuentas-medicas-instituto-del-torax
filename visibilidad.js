"use strict";
function prepararContrasenas(container){
  for(const input of container.querySelectorAll('input[type="password"]')){
    if(input.closest(".password-control"))continue;
    const wrap=document.createElement("span"),button=document.createElement("button");
    wrap.className="password-control";input.before(wrap);wrap.append(input);
    button.type="button";button.className="eye-control";
    const label=input.closest("label");
    if(label && !input.id)input.id="clave-"+input.name;
    if(label){label.htmlFor=input.id;label.after(wrap);label.classList.add("password-caption");wrap.hidden=label.hidden;}
    button.setAttribute("aria-controls",input.id);
    const update=()=>{
      const shown=input.type==="text";
      button.setAttribute("aria-label",shown?"Ocultar contraseña":"Mostrar contraseña");
      button.setAttribute("aria-pressed",String(shown));
      button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'+(shown?'<path d="m3 3 18 18"/>':'')+'</svg>';
    };
    button.onclick=()=>{input.type=input.type==="password"?"text":"password";update();};
    wrap.append(button);update();
  }
}
