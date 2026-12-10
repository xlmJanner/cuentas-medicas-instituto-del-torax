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
