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

## Edición y recuperación de acceso

Los administradores de nivel 1 editan cuentas no propietarias en niveles 1–5; nivel 2, cuentas de niveles 3–5. Solo niveles 1 y 2 modifican su perfil propio desde Mi cuenta con contraseña actual. Los niveles 3–5 pueden recuperar la contraseña por correo, pero no editar los datos de su perfil. La cuenta propietaria conserva nivel 1 y estado activo; solo su titular modifica su perfil. El servicio anuncia identityEditing en /api/usuarios para evitar que clientes nuevos muestren cambios de alias/correo como guardados en un backend antiguo.

La recuperación necesita desplegar server/cuentas.mjs al Worker existente (scripts/compilar.mjs) y configurar los secretos PORTAL_MAIL_KEY (clave de envío Resend) y PORTAL_MAIL_FROM (remitente de dominio verificado). No colocar claves en GitHub ni en el navegador. Desactivar seguimiento de clics del proveedor. /api/estado indica recoveryEnabled. /api/recuperar emite un enlace al correo registrado, no devuelve el token ni informa si existe una cuenta; /api/restablecer consume el hash del token en 30 minutos, revoca sesiones y no inicia sesión automáticamente. No requiere migración de D1, reutiliza las columnas activation y activation_until con hash separado por prefijo reset:. No se ha configurado el proveedor ni desplegado el Worker mediante este cambio de repositorio. Probar entrega y caducidad con cuentas ficticias antes de activar en producción.

## Archivo privado compartido (pendiente de despliegue)

Configurar un bucket R2 privado sin URL pública, enlazado al Worker existente como FILES, y un secreto independiente PORTAL_FILES_KEY de 32 bytes aleatorios codificados como 64 caracteres hexadecimales. No guardar la clave en GitHub ni compartirla por chat. El archivo original se cifra AES-GCM antes de guardar. Los metadatos de nombre/tamaño se guardan en el bucket privado. Niveles 1–4 cargan y acceden a originales; solo 1–2 eliminan del archivo compartido; nivel 5 mantiene búsqueda y cargas locales sin acceso al repositorio. El listado permite reutilizar originales entre sesiones y dispositivos. No persiste resultados, selecciones de hojas, configuraciones de cruce ni modificaciones de filas; esos datos de trabajo siguen en memoria. Las cargas de hojas se archivan al abrir el formato; retirar del cruce no elimina el original. Antes de activar, autorizar el tratamiento de datos personales de salud con el responsable institucional, revisar retención, copias de seguridad, acceso al bucket, registro de auditoría, costos y probar con datos ficticios. No hay bucket ni secreto configurado por este commit. La interfaz detecta si el servicio está habilitado y no simula guardado permanente.

Niveles 1–2 eliminan cuentas dentro de su jerarquía; nivel 1 modifica identidad del administrador principal manteniendo nivel 1 y activo. No se elimina la cuenta principal ni la propia cuenta. Facturación queda en pausa.

## Actualización de productividad y seguridad — 9 de diciembre de 2026

La interfaz incorpora auditoría de bases, limpieza por pasos, consulta exacta por lotes en hasta ocho originales privados (hasta 100 valores, vista de 20 y máximo de 2.000 coincidencias exportables por archivo), plantillas personales, pendientes y avisos de vencimiento. Excel añade minúsculas, reemplazo literal y unión de columnas; duplicados añade conservación de la fila más completa y exportación de filas retiradas. El original no se modifica. Los módulos de facturación, radicación, autorizaciones, glosas, devoluciones, pagos e indicadores permanecen pausados.

El Worker actualizado en fuentes/server/cuentas.mjs añade tres tablas D1 (creación idempotente): portal_audit_v1, portal_tasks_v1 y portal_templates_v1. Historial de equipo para nivel 1; niveles 2–4 ven sus eventos. Los eventos de cliente no son evidencia de auditoría inviolable y se distinguen de eventos de servidor; los eventos de servidor son de mejor esfuerzo. No se envían valores de pacientes como eventos. Las plantillas guardan solo índices y modos, con confirmación de encabezados al aplicar. Pendientes y plantillas son personales, no compartidos; los avisos se muestran al consultar la sección. No escribir datos de pacientes en nombres de plantillas ni tareas.

La publicación de GitHub Pages no despliega automáticamente el Worker. Antes de almacenar información real: desplegar la fuente del Worker, comprobar permisos de D1, crear/enlazar R2 privado como FILES, generar PORTAL_FILES_KEY en el entorno seguro, probar recuperación, acceso y aislamiento con cuentas y archivos ficticios. Para Resend, configurar PORTAL_MAIL_KEY y PORTAL_MAIL_FROM (dominio verificado), desactivar seguimiento de enlaces; invitación y recuperación requieren prueba de entrega. Si falla una invitación queda disponible el enlace manual. Nunca subir claves, archivos de pacientes ni exportaciones al repositorio público.

Pruebas realizadas en la revisión: análisis sintáctico de JavaScript y pruebas unitarias de deduplicación con claves vacías y ceros iniciales. Pendiente: suite completa del repositorio, pruebas de navegador autenticado y pruebas de integración del Worker, copias de seguridad y recuperación, permisos personalizados, asignación de tareas de equipo, notificaciones externas, carpetas/papelera y sincronización automática. No se afirma que la infraestructura externa esté desplegada.

## RIPS y SISPRO · revisión local · 14 de diciembre de 2026

En **RIPS y SISPRO → Carga y corrección**, elige o arrastra uno o varios JSON en UTF-8. Se aceptan hasta 50 archivos, con 25 MB por archivo y 60 MB en total. Para esta revisión el XML es opcional.

- **Carga exitosa** indica que los controles locales no detectaron errores. No se genera CUV ni se certifica la aprobación del Ministerio.
- **Corregir errores** aplica las propuestas a una copia, mantiene el original y vuelve a validar. También puedes corregir un lote, consultar el detalle de cada campo y restaurar el original.
- **Descargar JSON corregido** se habilita cuando la revisión de la copia termina sin pendientes. El informe muestra los cambios y los campos por revisar. Descarga lo necesario antes de cambiar de módulo, cerrar o recargar.
- **Requiere revisión** o **Corrección parcial** indica que hace falta verificar datos. Adjunta el XML de la factura o un RIPS ya verificado de la misma factura. En el editor avanzado se pueden documentar cambios manuales y descargar un borrador con pendientes.

Se comprueban estructura básica, consecutivos, identificación, fecha de nacimiento, servicios, importes enteros, tipo de usuario y concepto de recaudo. Se ajustan formatos inequívocos y se revisa la coherencia de los códigos con la información disponible. Si todos los pagos son cero y las referencias son nulas, se puede proponer 05 para un concepto ausente o inválido en un servicio facturable distinto de medicamentos. Una afiliación o un recaudo positivo ambiguos requieren soporte. No se inventan importes ni identificaciones. La matriz local cubre 01 a 17 y tiene excepciones que requieren revisión. Consulta las [tablas y documentos de SISPRO](https://www.sispro.gov.co/central-financiamiento/Pages/facturacion-electronica.aspx).

Los archivos y las correcciones se procesan en la pestaña. No se envían al Ministerio ni se guardan en el servidor. El portal conserva sus comprobaciones de sesión y permisos. Los niveles 1 a 3 pueden corregir y descargar, el 4 puede revisar y el 5 mantiene sus permisos de consulta. Radicación y Autorizaciones permanecen desactivados.

### Cómo comprobarlo con datos ficticios

Ejecuta `node --test tests/rips-local.test.cjs` con Node.js 22 o posterior. En la interfaz, carga un JSON de prueba válido, repite con códigos de un dígito, descarga la copia y vuelve a cargarla. Comprueba que un cobro positivo sin soporte y con código inválido queda pendiente, que una FEV ajena se rechaza y que restaurar recupera el original. Evita incluir datos de pacientes en informes compartidos o en el repositorio.
