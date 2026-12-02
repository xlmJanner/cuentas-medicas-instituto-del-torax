"use strict";
const Dispositivo = (() => {
  const cookie = "__Secure-torax-recordar";
  const path = new URL("./", location.href).pathname;
  const ttl = 8 * 60 * 60;
  const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  const decode = value => Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")), c => c.charCodeAt(0));
  const read = () => document.cookie.split("; ").find(c => c.startsWith(cookie+"="))?.slice(cookie.length+1) || "";
  function set(value,seconds) {
    document.cookie=cookie+"="+value+"; Path="+path+"; Max-Age="+seconds+"; SameSite=Strict; Secure";
  }
  function forget(expected) { if(expected===undefined || read()===expected)set("",0); }
  async function key(create) {
    const candidate=create ? await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]) : null;
    const db=await new Promise((ok,bad)=>{
      const request=indexedDB.open("cuentas-medicas-torax-dispositivo",1);
      request.onupgradeneeded=()=>request.result.createObjectStore("claves");
      request.onsuccess=()=>ok(request.result);
      request.onerror=()=>bad(request.error);
    });
    try {
      return await new Promise((ok,bad)=>{
        const tx=db.transaction("claves",create?"readwrite":"readonly");
        const store=tx.objectStore("claves"),get=store.get("sesion");let result;
        get.onsuccess=()=>{result=get.result;if(!result&&create){result=candidate;store.put(result,"sesion");}};
        tx.oncomplete=()=>ok(result);tx.onabort=()=>bad(tx.error);
      });
    } finally {db.close();}
  }
  async function remember(token){
    const iv=crypto.getRandomValues(new Uint8Array(12)),secret=await key(true);
    const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv},secret,new TextEncoder().encode(token));
    const value=encode(iv)+"."+encode(bytes);set(value,ttl);
    if(read()!==value)throw Error("El navegador no permitió recordar este dispositivo.");
    return value;
  }
  async function recover(value){
    const [iv,ciphertext]=value.split("."),secret=await key(false);
    if(!secret || !ciphertext)throw Error("Sesión no disponible.");
    return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(iv)},secret,decode(ciphertext)));
  }
  return {read,forget,remember,recover};
})();
