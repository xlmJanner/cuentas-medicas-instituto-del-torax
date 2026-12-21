"use strict";
const Portal = (() => {
  const level = Number(document.body.dataset.level);
  const username = document.body.dataset.user;
  const displayName = document.querySelector("#usuario-menu")?.textContent.trim() || "";
  const name = displayName || username;
  const levels = [
    null,
    ["Administración", "Gestiona los niveles 1 a 5. Puede editar, enviar a la papelera y restaurar facturas de todo el equipo."],
    ["Coordinación", "Gestiona usuarios de los niveles 3 a 5 y modifica únicamente sus propias facturas."],
    ["Análisis", "Cruce de bases y exportación a Excel o CSV. Puede modificar sus propias facturas."],
    ["Operación", "Cruce de bases con revisión de diferencias. Solo lectura en Control de pagos."],
    ["Consulta", "Pendientes personales y avisos del día."]
  ];
  const denied=JSON.parse(document.body.dataset.denied||"[]");
  const canCross = level <= 4;
  const chat=!denied.includes("mensajes"),support=!denied.includes("soporte"),canEditPayments=level<=3&&!denied.includes("pago_editar"),crossAllowed=canCross&&!denied.includes("cruce");
  const canExport = level <= 3&&!denied.includes("exportacion");
  const canManage = level <= 2;
  const start = canCross ? "cruce" : "inicio";
  async function request(path, options = {}) {
    const res = await Access.response(path,options);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { Access.lock(); throw new Error("Vuelve a iniciar sesión."); }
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
      const res = await Access.response("/api/sesion");
      if (res.status === 401 || res.status === 403) { location.reload(); return; }
      if (!res.ok) return;
      const me = await res.json();
      if (me.level !== level || me.username !== username || level!==1&&JSON.stringify(me.denied||[])!==JSON.stringify(denied)) location.reload();
    } catch { /* La próxima operación protegida volverá a comprobar la sesión. */ }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) verify(); });
  window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
  setInterval(() => { if (!document.hidden) verify(); }, 60000);
  return Object.freeze({chat,support,canEditPayments,crossAllowed,level,username,name,displayName,levels,canCross,canExport,canManage,start,authorize,request});
})();

const registroScopes = Object.create(null);
const Registro = {
  ownerName: (row, tipo) => row.ownerName || (registroScopes[tipo] !== "equipo" || row.canEdit === true ? Portal.name : "Nombre no disponible"),
  status: tipo => tipo==="pendientes" ? "Solo tú puedes ver, editar y eliminar tus pendientes." : registroScopes[tipo]==="equipo" ? "Registros compartidos del equipo · Edición según permisos." : "Registros de tu cuenta · El acceso compartido aún no está habilitado en el servidor.",
  async request(path, method = "GET", body) {
    const result = await Portal.request(path, {
      method, ...(body === undefined ? {} : {
        headers: {"Content-Type":"application/json"}, body: JSON.stringify(body)
      })
    });
    const payments = path.startsWith("/api/pagos");
    const valid = method === "GET"
      ? Array.isArray(result?.[payments ? "payments" : "tasks"])
      : payments ? result?.payment?.id && result.payment.version
      : method === "POST" ? result?.id : result?.ok === true;
    if (!valid) throw Error("El servidor no confirmó la operación. Actualiza la lista antes de repetirla.");
    if(method==="GET")registroScopes[payments?"pagos":"pendientes"]=result.scope;
    return result;
  }
};
