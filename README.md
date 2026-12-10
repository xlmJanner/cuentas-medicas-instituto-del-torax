# Cuentas Médicas - Instituto del Tórax

Portal web del contrato con EPS SURA. El formulario y el panel se sirven en GitHub Pages. Cada persona ingresa con su usuario o correo y una contraseña propia.

Al recargar, la sesión de la pestaña se restaura automáticamente mientras siga vigente (ocho horas). **Recordar este dispositivo** permite restaurarla también al volver a abrir el navegador. **Salir** elimina el acceso local y revoca la sesión en el servicio.

La cuenta principal define su contraseña mediante un enlace privado de activación. En **Mi cuenta** puede cambiar su nombre, nombre de usuario, correo y contraseña. Al crear un compañero en **Usuarios y permisos**, se genera un enlace personal de un solo uso válido durante 24 horas. El administrador puede generar uno nuevo desde **Editar**. Cada consulta de autorización se verifica en el servicio de cuentas.

| Nivel | Funciones |
| --- | --- |
| 1 | Todas las operaciones y administración de niveles 1 a 5 |
| 2 | Todas las operaciones y administración de niveles 3 a 5 |
| 3 | Consultar pacientes, cruzar, revisar y exportar |
| 4 | Consultar, cruzar y revisar |
| 5 | Cargar archivos locales y consultar pacientes por coincidencia exacta |

La comparación y la exportación se realizan en la memoria de la pestaña. El servicio central gestiona las identidades, las sesiones y los permisos. La rama main contiene el sitio publicado y fuentes contiene su código editable. El Worker usa D1 y los secretos PORTAL_OWNER_EMAIL, PORTAL_ACTIVACION_HASH y PORTAL_PEPPER. Las credenciales de producción se configuran por separado.


## Espacio de trabajo

Cruce múltiple: de 2 a 8 bases, clave principal y segunda clave opcional, un campo comparable por base, presencia por archivo, diferencias, claves repetidas y vacías. Exportación a Excel/CSV para niveles 1 a 3. Quitar duplicados está separado de Bases cargadas y permite conservar la primera o última fila, previsualizar y deshacer. Las bases siguen siendo temporales en memoria por privacidad; al recargar se restaura la sesión, no los archivos.

Pruebas: `node --test tests/portal.test.mjs tests/multicruce.test.cjs` (Node compatible con SQLite de los fixtures). Probar también autenticación, expiración, recarga y permisos en producción con cuentas de prueba y datos ficticios.

## Actualización de productividad y seguridad — 9 de diciembre de 2026

La interfaz incorpora auditoría de bases, limpieza por pasos, consulta exacta por lotes en hasta ocho originales privados (hasta 100 valores, vista de 20 y máximo de 2.000 coincidencias exportables por archivo), plantillas personales, pendientes y avisos de vencimiento. Excel añade minúsculas, reemplazo literal y unión de columnas; duplicados añade conservación de la fila más completa y exportación de filas retiradas. El original no se modifica. Los módulos RIPS, facturación, radicación, autorizaciones, glosas, devoluciones, pagos e indicadores permanecen pausados.

El Worker actualizado en fuentes/server/cuentas.mjs añade tres tablas D1 (creación idempotente): portal_audit_v1, portal_tasks_v1 y portal_templates_v1. Historial de equipo para nivel 1; niveles 2–4 ven sus eventos. Los eventos de cliente no son evidencia de auditoría inviolable y se distinguen de eventos de servidor; los eventos de servidor son de mejor esfuerzo. No se envían valores de pacientes como eventos. Las plantillas guardan solo índices y modos, con confirmación de encabezados al aplicar. Pendientes y plantillas son personales, no compartidos; los avisos se muestran al consultar la sección. No escribir datos de pacientes en nombres de plantillas ni tareas.

La publicación de GitHub Pages no despliega automáticamente el Worker. Antes de almacenar información real: desplegar la fuente del Worker, comprobar permisos de D1, crear/enlazar R2 privado como FILES, generar PORTAL_FILES_KEY en el entorno seguro, probar recuperación, acceso y aislamiento con cuentas y archivos ficticios. Para Resend, configurar PORTAL_MAIL_KEY y PORTAL_MAIL_FROM (dominio verificado), desactivar seguimiento de enlaces; invitación y recuperación requieren prueba de entrega. Si falla una invitación queda disponible el enlace manual. Nunca subir claves, archivos de pacientes ni exportaciones al repositorio público.

Pruebas realizadas en la revisión: análisis sintáctico de JavaScript y pruebas unitarias de deduplicación con claves vacías y ceros iniciales. Pendiente: suite completa del repositorio, pruebas de navegador autenticado y pruebas de integración del Worker, copias de seguridad y recuperación, permisos personalizados, asignación de tareas de equipo, notificaciones externas, carpetas/papelera y sincronización automática. No se afirma que la infraestructura externa esté desplegada.
