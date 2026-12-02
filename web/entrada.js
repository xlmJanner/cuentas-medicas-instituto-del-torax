"use strict";
(async () => {
  const token = new URLSearchParams(location.hash.slice(1)).get("acceso");
  history.replaceState(null, "", "/entrada");
  const title = document.getElementById("titulo");
  const message = document.getElementById("mensaje");
  try {
    if (!token) { location.replace("/"); return; }
    const response = await fetch("/api/vinculo", {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({token})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    location.replace("/");
  } catch (error) {
    title.textContent = "No se pudo abrir el portal";
    message.textContent = (error.message || "No se completó la conexión.") + " Vuelve a abrir el vínculo completo que te compartieron.";
  }
})();
