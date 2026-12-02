# Cuentas Médicas - Instituto del Tórax

Portal del equipo de cuentas médicas de la IPS para el contrato con EPS SURA. Permite comparar facturación y reportes en archivos de Excel, CSV, TSV o TXT, consultar pacientes y revisar diferencias en los campos que el equipo elija. Los archivos y resultados existen en la memoria de la pestaña. Al recargar se descartan.

## Ingreso y administración

Abre el vínculo completo que recibiste del administrador e inicia sesión con la cuenta de ChatGPT correspondiente al correo registrado. La cuenta inicial `admin` está reservada al propietario del portal. La identidad se vincula en el primer ingreso y se comprueba en el servidor en cada solicitud. El enlace por sí solo no concede acceso a los datos o a la herramienta.

En **Usuarios y permisos**, elige **Crear usuario**, indica el nombre, el identificador, el correo de inicio de sesión y el nivel. Comparte después el vínculo con esa persona. **Editar** permite cambiar el nombre, asignar otro nivel, desactivar o reactivar la cuenta. La cuenta principal se mantiene activa.

| Nivel | Perfil | Funciones |
| --- | --- | --- |
| 1 | Administración | Todas las herramientas y gestión de los niveles 1 a 5. |
| 2 | Coordinación | Todas las herramientas y gestión de los niveles 3 a 5. |
| 3 | Análisis | Consultar, cruzar, revisar archivos y exportar resultados o filas originales. |
| 4 | Operación | Consultar, cruzar y revisar archivos. |
| 5 | Consulta | Cargar archivos en la pestaña y buscar coincidencias exactas. |

## Flujo de cuentas médicas

1. Carga la facturación de la IPS y el reporte de EPS SURA. Los archivos de ejemplo son ficticios.
2. En **Configurar cruce**, relaciona los identificadores y elige los campos que quieres comparar. Puedes combinar documento y factura para distinguir varias cuentas.
3. Ejecuta el cruce. Consulta las claves comunes, ausentes, repetidas y con diferencias. En **Consulta de pacientes** también puedes buscar con una sola base.
4. Los niveles con exportación pueden descargar el resultado filtrado en Excel o CSV y las filas originales en Excel.

## Implementación

GitHub Pages sirve la entrada al portal. El servicio de cuentas usa un Worker con inicio de sesión administrado y una base D1 compartida para los usuarios y sus permisos. La aplicación lee y compara las bases médicas localmente. La rama `fuentes` contiene el código editable. La rama `main` contiene la entrada publicada en GitHub Pages.

Los archivos de `web/` se incorporan al Worker con `node scripts/compilar.mjs`. Las pruebas se ejecutan con `node --test tests/portal.test.mjs` en Node 24. El servicio requiere el enlace D1 `DB`, una migración en `drizzle/` y los secretos de entorno `PORTAL_OWNER_EMAIL` y `PORTAL_ENTRY_SHA256`. Los correos del equipo, las cuentas reales y la invitación se mantienen fuera de GitHub.

