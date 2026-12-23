# Cuentas Médicas - Instituto del Tórax

Portal web del contrato con EPS SURA. El formulario y el panel se sirven en GitHub Pages. Cada persona ingresa con su usuario o correo y una contraseña propia.

Al recargar, la sesión de la pestaña se restaura automáticamente mientras siga vigente (ocho horas). **Recordar este dispositivo** permite restaurarla también al volver a abrir el navegador. **Salir** elimina el acceso local y revoca la sesión en el servicio.

La cuenta principal define su contraseña mediante un enlace privado de activación. En **Mi cuenta** puede cambiar su nombre, nombre de usuario, correo y contraseña. Al crear un compañero en **Usuarios y permisos**, se genera un enlace personal de un solo uso válido durante 24 horas. El administrador puede generar uno nuevo desde **Editar**. Cada consulta de autorización se verifica en el servicio de cuentas.

## Versión 20261223-3 · Retención en Control de pagos

El formulario y la importación calculan el 2 % del valor a pagar antes de la retención. La base es el valor total menos anticipos o copagos, energía y glosa. El resultado se redondea al peso y se descuenta una sola vez. Por ejemplo, con un total de $1.000.000 y $200.000 en deducciones, la base es $800.000, la retención es $16.000 y el valor final es $784.000.

Al importar, deja la celda de retención vacía para calcularla. Se respetan los importes explícitos, incluido cero. Las facturas guardadas conservan sus valores. Para recalcular una factura anterior, elige **Editar**, pulsa **Aplicar 2 %**, revisa los importes y pulsa **Guardar cambios**.

## Versión 20261223-2 · Tabla dinámica por consolidado

En **Espacio de trabajo → Tabla dinámica**, selecciona el Excel completo de especialistas. Si tiene varios consolidados, elige el año. Marca una o varias tablas y revisa las hojas sugeridas. Puedes seleccionar otra hoja con los mismos encabezados y los datos acumulados. PAC equivale a Plan Complementario. Para combinar años distintos se pide una confirmación.

**Actualizar tablas** recalcula únicamente la selección y cambia su rango de origen. Se respeta el tipo de tabla de cada año. Las de cantidades cuentan órdenes no vacías. Las que incluyen valor suman también VALOR BRUTO, incluso en filas sin número de orden. En Particular se incluyen las nueve consultas indicadas en pantalla. Cuando otra tabla comparte la misma caché de Excel se crea una copia independiente para la tabla elegida.

Revisa un mes o el acumulado y pulsa **Descargar Excel actualizado**. La copia contiene todas las hojas del archivo. **Cambiar selección** permite recalcular desde el archivo original. Para encadenar cambios en varios años, vuelve a cargar la última copia descargada.

El libro se procesa en la pestaña sin enviarlo al servidor. Se requieren los permisos de cruce y exportación. Al salir del módulo se descarta el resultado.

## Versión 20261221-4 · Gestión del equipo

La interfaz se publica en GitHub Pages desde main. La rama fuentes contiene el Worker, sus pruebas y una copia editable de la interfaz. Para verificar los dos componentes usa Node 24 y ejecuta `node --test tests/*.cjs` en main y `node scripts/compilar.mjs && node --test tests/*.mjs` en fuentes. El servicio y el sitio se publican por separado, primero el servicio. Usa únicamente datos ficticios en pruebas y nunca subas secretos, exportaciones reales o soportes a Git.

* Inicio muestra las tareas de hoy, los pendientes vencidos, los mensajes sin leer y los accesos favoritos. En Pendientes puedes seguir filtrando por fecha y programando recordatorios semanales o mensuales.
* En Control de pagos, indica la fecha de pago para registrar el valor a pagar completo tras las deducciones. Deja esa fecha vacía si la factura sigue pendiente. Total pagado suma los importes pagados de las facturas filtradas y excluye la papelera. En registros con pagos anteriores se suma el detalle una sola vez. La glosa y su observación siguen en cada factura. Pulsa el número de la factura para consultar el historial o recuperar una versión en el formulario.
* En las facturas se ignora el vencimiento antiguo. El PDF conserva los filtros, usa pesos colombianos y muestra el nombre de quien exporta al pie. La columna Usuario queda en pantalla y en Excel.
* Los PDF de Control de pagos y Pendientes se descargan directamente. El encabezado muestra **Fecha de Impresión** y la fecha del dispositivo en formato DD/MM/AAAA. La aplicación no solicita la ubicación.
* Importar Excel revisa la primera hoja antes de confirmar. El guardado es por fila. Si se interrumpe, comprueba las ya guardadas y exclúyelas al reintentar. Si una exportación incluye pagos anteriores, conserva la columna Pagos registrados para poder importarlos. Las tareas son privadas. Pendientes ya no permite cargar soportes. Si una tarea tiene archivos anteriores, su titular puede consultarlos con el permiso correspondiente.
* Solo la Guía de facturación permite ampliar tablas. Puedes descargar el PDF desde el extremo derecho del encabezado.
* Los cruces se procesan en el dispositivo. Las configuraciones se guardan por usuario, navegador y firma de encabezados. Verifica la clave sugerida antes de cruzar. La normalización es opcional y puede unir identificadores distintos. La separación de nombres requiere revisar los apellidos compuestos. La primera infancia abarca edades enteras de 0 a 5 años. Verifica el esquema de tu reporte antes de exportar.
* En Mensajes, elige En línea o No molestar bajo el título. Los mensajes usan consultas periódicas, con menor frecuencia cuando la página está oculta. Las vistas previas incluyen imágenes, audio, video, texto, XLSX y PDF cuando el visor del navegador lo permita. No se habilitan notificaciones externas.
* En Configuración puedes elegir el modo oscuro para el navegador actual. Entra en Seguridad, configura el autenticador por clave manual y guarda el código de recuperación en un lugar privado. Usar ese código desactiva el factor y requiere configurarlo otra vez. La inactividad inicial es de 30 minutos por usuario. El límite de la sesión es de ocho horas. Las restricciones adicionales de nivel 1 solo quitan permisos. Los archivos que el usuario ya tenga en su dispositivo permanecen bajo su control.
* El primer acceso al panel por día de Bogotá solicita una instantánea cifrada por bloques en almacenamiento de objetos. El nivel 1 puede consultar la última copia confirmada en Seguridad. Incluye facturas, tareas, directorio básico y referencias de soportes. No incluye mensajes, credenciales, archivos de trabajo ni los binarios adjuntos. No es una réplica integral ni una copia independiente del proveedor. Mantén la clave del servidor en el gestor de secretos. La recuperación ordinaria se realiza por la papelera o el historial, la recuperación ante desastre requiere intervención técnica.
* La aplicación instalable usa el mismo inicio de sesión. Solo se conserva en caché una página de aviso sin conexión. Los borradores de facturas y tareas se cifran para la pestaña actual y se descartan al cerrar sesión. Los archivos de trabajo, chats sin enviar y cambios en otras pantallas no se recuperan al recargar. Instala desde el menú o desde el navegador.


## Registro histórico de las versiones anteriores

Las siguientes notas reflejan entregas anteriores. Para la operación actual se aplica la sección 20261220-8.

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

## Control de pagos SURA y recordatorios · 14 de diciembre de 2026

En Espacio de trabajo → Control de pagos SURA, registra facturas por cuenta en pesos enteros. La retención sugerida se calcula después de deducir anticipos o copagos, energía y glosa. El valor a pagar descuenta también la retención. Una fecha de pago indica que la factura se pagó. Los niveles 1 a 3 registran, editan y exportan. El 4 solo consulta sus registros. El servidor valida versiones y evita duplicados por cuenta. Este registro es independiente de la conciliación pausada.

En Productividad → Mis pendientes, los niveles 1 a 4 pueden filtrar sus tareas por fecha y estado. El aviso en el portal permanece desde el día indicado en Bogotá hasta completar la tarea. Se actualiza cada minuto mientras la pestaña está visible y al volver a ella. Los pagos y las tareas se guardan en D1. Evita datos de pacientes en estos campos. Las bases temporales y los RIPS conservan su tratamiento anterior.

En la rama fuentes ejecuta `node scripts/compilar.mjs && node --test tests/*`. El inicio de sesión web/login.html se publica como index.html y el panel web/index.html como panel.html.

## Versión 20261214-3 · Espacio limpio y colaboración

El espacio de trabajo comienza sin bases de demostración. El Centro de ayuda reúne instrucciones por nivel sin importar archivos. Se conservan los originales reales guardados en el archivo privado y no se restauran automáticamente en las ranuras de trabajo.

La fuente del Worker en `fuentes/server/cuentas.mjs` amplía las consultas de pagos, pendientes y plantillas a los niveles 1–4. La edición sigue restringida al propietario y al nivel autorizado; los recordatorios son personales. Los niveles 2–4 consultan el historial operativo compartido y el nivel 1 conserva el historial administrativo completo. No se modifican ni eliminan los registros existentes. Las nuevas facturas no pueden duplicar una ya registrada por otro usuario. Si el Worker anterior sigue desplegado, las consultas siguen siendo individuales; es necesario actualizar el Worker por separado y verificar con cuentas ficticias de distintos niveles antes de trabajar con datos reales.


## Guía de facturación · Resolución 948 de 2026

En Espacio de trabajo → Guía de facturación se pueden consultar los 17 códigos
de cobertura, las modalidades de pago, los tipos de usuario, los conceptos de
recaudo y la matriz de cruces, filtrando por cobertura o tipo de usuario. Está
disponible para todos los usuarios autenticados y permite descargar el PDF de
referencia. La guía es de solo lectura; no modifica archivos, facturas, permisos
ni módulos en pausa. Se señalan las marcas ambiguas de recaudo de las filas 16 y
17 del documento técnico suministrado, sin convertirlas en reglas automáticas.

Pruebas: `node --test tests/guia-facturacion.test.cjs`.
