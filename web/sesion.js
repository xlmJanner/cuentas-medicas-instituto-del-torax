"use strict";
const Portal = (() => {
  const level = Number(document.body.dataset.level);
  const username = document.body.dataset.user;
  const levels = [
    null,
    ["Administración", "Todas las funciones y gestión de usuarios de los niveles 1 a 5."],
    ["Coordinación", "Todas las funciones de cuentas médicas y gestión de usuarios de los niveles 3 a 5."],
    ["Análisis", "Consulta de pacientes, cruce de bases y exportación a Excel o CSV."],
    ["Operación", "Consulta de pacientes y cruce de bases con revisión de diferencias."],
    ["Consulta", "Carga de archivos locales y búsqueda exacta de pacientes."]
  ];
  const canCross = level <= 4;
  const canExport = level <= 3;
  const canManage = level <= 2;
  const start = canCross ? "cruce" : "consulta";
  async function request(path, options = {}) {
    const res = await fetch(path, {cache:"no-store", ...options});
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { location.replace("/"); throw new Error("Vuelve a iniciar sesión."); }
    if (!res.ok) throw new Error(data.error || "No se pudo completar la operación.");
    return data;
  }
  async function authorize(task) {
    try {
      const data = await request("/api/permiso/" + task);
      if (data.level !== level) { location.reload(); return false; }
      return true;
    } catch (error) {
      notify(error.message);
      await verify();
      return false;
    }
  }
  async function verify() {
    try {
      const res = await fetch("/api/sesion", {cache:"no-store"});
      if (res.status === 401 || res.status === 403) { location.replace("/"); return; }
      if (!res.ok) return;
      const me = await res.json();
      if (me.level !== level || me.username !== username) location.reload();
    } catch { /* La próxima operación protegida volverá a comprobar la sesión. */ }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) verify(); });
  window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
  setInterval(() => { if (!document.hidden) verify(); }, 60000);
  return Object.freeze({level,username,levels,canCross,canExport,canManage,start,authorize,request});
})();
