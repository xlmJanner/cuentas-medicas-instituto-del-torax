# Cuentas Médicas - Instituto del Tórax

Aplicación en español para conciliar dos bases de cuentas médicas, consultar pacientes y exportar el detalle de una revisión. Abre `index.html` en un navegador actualizado o sirve esta carpeta con un servidor de archivos estáticos.

## Flujo de trabajo

1. Reemplaza los archivos de ejemplo por bases XLSX, CSV, TSV o TXT. Para Excel, elige la hoja y la fila de encabezados.
2. En **Configurar cruce**, relaciona los identificadores de ambas bases. Usa una clave compuesta, como documento y factura, cuando el mismo paciente tenga varias cuentas.
3. Elige qué campos comparar y cómo interpretar texto, cifras o fechas. Ejecuta el cruce para distinguir registros comunes, ausentes y con diferencias.
4. Abre **Ver** en una fila para consultar ambos valores. **Exportar** descarga los resultados que pasan el filtro actual en Excel o CSV.

**Consulta de pacientes** funciona con una o dos bases y permite búsquedas exactas o parciales. La herramienta marca las claves vacías y repetidas para revisión. En la demostración, `DEMO-0002` aparece en ambos archivos con importes distintos.

## Archivos y sesión

La aplicación procesa los datos en la memoria de la pestaña. Recargarla o cerrarla termina la sesión. El repositorio contiene el código y datos ficticios de ejemplo. Los libros protegidos con contraseña requieren una copia sin protección. Cada base admite hasta 30 MB por archivo, 100.000 registros, 512 columnas y cuatro millones de celdas.

## Auditar y exportar

En **Bases cargadas** puedes elegir una columna, ver sus valores repetidos o vacíos y exportar las filas originales del filtro. La búsqueda de pacientes también permite descargar las filas encontradas en cada base.

## Publicación en GitHub Pages

La rama `fuentes` contiene la aplicación editable. `edicion-anterior/` conserva los archivos que ya estaban en el repositorio. La rama `main` contiene el HTML publicado. El vínculo completo de invitación abre la aplicación en el navegador. Cualquier persona que reciba ese vínculo puede reenviarlo. El código público permite ejecutar una copia propia.

Con Node 20 o posterior, ejecuta `node --test publicacion/pruebas.mjs` y después `node compilar.mjs`. Publica el archivo `salida/index.html` en la raíz de `main`. El constructor usa la clave pública de `publicacion/clave-publica.json`, de modo que las actualizaciones siguen abriendo con el mismo vínculo sin tener que introducir la invitación privada.

La invitación queda en el fragmento del vínculo. La entrada usa Web Crypto con ECDH P-256, HKDF-SHA-256 y AES-GCM para abrir el paquete en el dispositivo. La invitación privada se comparte por separado. Para rotarla, genera un nuevo par P-256, sustituye solo la clave pública, vuelve a compilar y distribuye el nuevo vínculo por un canal privado.
