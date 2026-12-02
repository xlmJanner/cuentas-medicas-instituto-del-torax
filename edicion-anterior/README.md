# Cuentas Médicas – Instituto del Tórax

Aplicación web estática. El archivo `index.html` contiene todo el código; no necesita instalación, servidor ni dependencias externas.

## Publicar en GitHub Pages
1. En tu repositorio público, abre **Code → Add file → Upload files**.
2. Sube `index.html` (no el ZIP, ni una carpeta que lo contenga). Opcional: sube este README.
3. Pulsa **Commit changes**.
4. Ve a **Settings → Pages → Build and deployment**, selecciona **Deploy from a branch**, rama `main` y carpeta `/ (root)`. Pulsa **Save**.
5. Cuando finalice la publicación, abre **Visit site**. Si la rama tiene otro nombre, selecciona la rama donde subiste el archivo.

## Uso
- Carga un archivo XLSX, CSV o TSV por base y selecciona hoja y fila de encabezados.
- Para cruzar bases, elige la columna identificadora de cada una y opcionalmente los campos a comparar. Puedes elegir texto exacto, texto sin distinguir mayúsculas, o números con coma/punto decimal.
- Filtra coincidencias, diferencias, presencia exclusiva, duplicados y registros sin identificador. Los duplicados se marcan para revisión, no se emparejan automáticamente.
- En la pestaña de búsqueda, consulta registros de una base o detecta duplicados y valores vacíos.
- Exporta resultados y registros originales filtrados en XLSX. El ejemplo ficticio permite probar el flujo sin información real.

## Seguridad y límites
- No hay servidor, cuentas de usuario, almacenamiento persistente ni servicios externos. Los archivos se procesan en memoria local. Los archivos de exportación quedan en las descargas del dispositivo.
- GitHub Pages público permite que cualquiera acceda al sitio y a su código. No subas datos de pacientes al repositorio ni a su historial. La aplicación no proporciona autenticación ni certificación de cumplimiento. Usa datos reales únicamente tras revisión y autorización institucional.
- XLSX sin cifrado; no se admite XLS antiguo ni se recalculan fórmulas. Se leen valores subyacentes, no todos los formatos visuales de Excel: fechas pueden aparecer como números de serie y ceros de formato pueden perderse. Guarda identificadores como texto. Límite de 50 MB por archivo, 2 millones de celdas, 250.000 filas por hoja XLSX; el rendimiento depende del equipo. Los CSV con separadores ambiguos pueden requerir guardarlos como XLSX.
- Utiliza un navegador moderno con soporte de DecompressionStream para XLSX. No se garantiza funcionamiento en todos los equipos ni con todos los archivos. Verifica las cifras con tus archivos de prueba antes de usar resultados operativos.
