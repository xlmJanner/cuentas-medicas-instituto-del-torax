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
