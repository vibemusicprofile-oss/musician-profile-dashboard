# Política de Privacidad de [[MARCA]]

> **BORRADOR — requiere revisión legal.** No afirma cumplimiento de la Ley 29733 ni de su Reglamento (D.S. 016-2024-JUS). Los `[[...]]` y los comentarios `<!-- ABOGADO -->` deben resolverse antes de publicar.

- Titular del banco de datos y responsable del tratamiento: [[TITULAR_RAZON_SOCIAL]], RUC [[RUC]], domicilio [[DOMICILIO]].
- Contacto de privacidad y para derechos ARCO: [[CORREO_LEGAL]].
- Vigencia: [[FECHA_VIGENCIA]]. Versión: [[VERSION_PRIVACIDAD]].

## 1. Datos que tratamos

| Categoría | Datos | Origen |
|---|---|---|
| Cuenta | Correo, contraseña (gestionada por Supabase Auth), identificador interno | Tú, al registrarte |
| Constancia legal | Versión de Términos y Privacidad aceptadas, declaración de mayoría de edad y fecha | Tú, al registrarte |
| Perfil público | Nombre artístico, usuario, biografía, roles, fotos, música, video, créditos, ubicación y canal de contacto que decidas publicar | Tú |
| Borrador y datos privados | Borradores del editor; datos legales opcionales (nombre legal y DNI) para generar borradores de licencia | Tú |
| Actividad | Comentarios en pistas y publicaciones, preguntas enviadas a un perfil, solicitudes de crédito, bloqueos de perfiles | Tú |
| Licencias y constancias | Datos de licencias que generes (nombre del organizador, fechas, canciones) y huellas SHA-256 de archivos con título declarado | Tú |
| Reportes | Motivo, detalle, correo opcional del denunciante, declaración jurada en reportes de derechos de autor | Quien reporta |
| Moderación | Notas internas, decisiones, solicitudes de revisión y respuestas | Personal autorizado y usuarios |
| Archivos | Audio, imágenes y video que subes, con su inventario de propiedad | Tú |
| Técnicos | Registros de servidor sin datos personales directos; identificador de red convertido en huella cifrada para límites de uso en rutas sin sesión | Automático |
| Navegador | Preferencias y copias temporales (ver Política de Cookies) | Automático |

Tu perfil público es visible para cualquier persona. No publiques datos que no quieras hacer públicos. Si guardas tu DNI en datos legales, queda en un espacio privado, pero es un dato personal que te recomendamos no ingresar si no lo necesitas.
<!-- ABOGADO: ¿el DNI es necesario para el fin? principio de proporcionalidad. ¿Hay datos sensibles (art. 2 Ley 29733) en los contenidos? -->

## 2. Finalidades

1. Crear y gestionar tu cuenta y mostrar tu perfil.
2. Alojar y mostrar tu contenido en perfiles, feed y descubrimiento.
3. Permitir comentarios, preguntas y contacto que tú decidas publicar.
4. Seguridad, prevención de abuso y límites de uso.
5. Atender reportes, derechos de autor y decisiones de moderación.
6. Acreditar la aceptación de Términos y la declaración de mayoría de edad.
7. Métricas de uso agregadas, **solo si las aceptas**.
8. Cumplir obligaciones legales.

No vendemos datos personales ni los usamos para publicidad de terceros. <!-- ABOGADO: confirmar con el titular que no habrá publicidad ni perfilamiento. -->

## 3. Base legal y consentimiento

[[BASE_LEGAL_POR_FINALIDAD]]. <!-- ABOGADO: definir la base de cada finalidad (consentimiento, ejecución de la relación contractual, interés legítimo/obligación legal según Ley 29733 y Reglamento). El código solo recoge consentimiento expreso para Términos/Privacidad/edad y para analítica. -->

## 4. Encargados y proveedores

| Proveedor | Para qué | Datos | Ubicación |
|---|---|---|---|
| Supabase | Autenticación, base de datos | Cuenta, perfil, actividad, reportes, moderación | [[REGION_SUPABASE]] |
| Cloudflare (R2) | Almacenamiento de archivos | Audio, imágenes, video | [[JURISDICCION_R2]] |
| Cloudflare (Workers, caché) | Ejecución de la aplicación y caché | Tráfico de la aplicación, direcciones IP | [[UBICACION_WORKERS]] |
| Cloudflare Web Analytics | Métricas agregadas, solo con tu aceptación | Señales de visita sin cuenta | Según Cloudflare |
| Together AI | Generación de imágenes, solo si el titular la activa y tú la usas | Texto del prompt | [[UBICACION_TOGETHER]] |
| YouTube, Spotify, SoundCloud, Facebook, Instagram (y miniaturas de TikTok) | Reproductores y metadatos de enlaces que tú insertas | Tu navegador se conecta al tercero al cargar | Según cada proveedor |

No usamos la clave de servicio de Supabase en la aplicación. Cuando pegas un enlace, nuestro servidor consulta públicamente al proveedor del enlace para leer título y miniatura.
<!-- ABOGADO: contratos de encargo y subencargados, países y garantías para cada proveedor; confirmar si queda algún dato en Vercel (era el origen histórico). -->

## 5. Transferencia internacional (flujo transfronterizo)

Los proveedores anteriores pueden tratar datos fuera del Perú. Antes del lanzamiento deben identificarse los países, verificar el nivel de protección adecuado o garantías, y [[COMUNICACION_FLUJO_TRANSFRONTERIZO]] ante la Autoridad Nacional de Protección de Datos Personales (ANPD) cuando corresponda.

## 6. Banco de datos personales

[[ESTADO_INSCRIPCION_BANCO_DE_DATOS]]. <!-- ABOGADO: determinar qué bancos de datos existen (usuarios, moderación, reportes) y su inscripción en el Registro Nacional de Protección de Datos Personales. -->

## 7. Cuánto tiempo conservamos los datos

| Dato | Conservación según el diseño actual |
|---|---|
| Perfil, bloques, borradores y datos legales | Mientras exista la cuenta; se eliminan al cerrarla |
| Archivos | Se retiran al cerrar la cuenta; objetos sin dueño se limpian tras una ventana de gracia |
| Constancia de aceptación y edad | Pensada para sobrevivir al cierre como prueba del consentimiento; guarda identificador, versiones y fecha. **Plazo por decidir** |
| Reportes y registros de moderación | Meta de 12 meses tras la resolución; **la poda automática aún no existe** |
| Registro de auditoría | Meta de 12 meses; **sin poda automática todavía** |
| Inventario mínimo de archivos | La identidad mínima del inventario sobrevive al borrado de la cuenta para no dejar objetos sin dueño. **Plazo por decidir** |
| Registros de servidor | Según la configuración del proveedor de registros; objetivo 30 días, **no confirmado** |
| Copias de respaldo | **No confirmadas**: no hay versionado de archivos garantizado ni retención de respaldos acordada |
| Decisión de analítica | En tu navegador hasta que la borres |

Cerrar la cuenta **no significa** que todo desaparezca de forma inmediata: pueden persistir copias de respaldo y registros mínimos hasta que venzan sus plazos.
<!-- ABOGADO: fijar plazos definitivos; ¿cuánto se conservan reportes de derechos de autor y correos de denunciantes? Las tablas con FK a la cuenta borrada quedan con identificador de usuario nulo en reportes. -->

## 8. Tus derechos (ARCO) y cómo ejercerlos

Puedes pedir **acceso, rectificación, cancelación y oposición** (y revocar consentimientos), y solicitar información sobre el tratamiento.

- **Desde tu panel:** puedes editar tu perfil, **descargar una copia (JSON)** de tus datos y **solicitar la eliminación de tu cuenta**. La copia incluye perfiles, datos privados, bloques, inventario de archivos, constancias y otros registros; **no incluye todavía** los archivos binarios ni todas tus interacciones, ni datos de autenticación de proveedor, y puede contener información sensible.
- **Por correo:** escribe a [[CORREO_LEGAL]] indicando tu solicitud y cómo acreditar tu identidad. Responderemos en [[PLAZO_RESPUESTA_ARCO]].
- Si no estás conforme puedes acudir ante la ANPD.
<!-- ABOGADO: plazos legales de respuesta (Reglamento), formulario, verificación de identidad, y gratuidad. No hay canal automatizado para ejercer ARCO por correo; es un procedimiento manual del titular. -->

## 9. Seguridad

Usamos HTTPS, control de acceso por fila en la base de datos, URL de subida firmadas de corta duración, validación de contenido de archivos, límites de uso y registros que evitan datos personales. En tu navegador guardamos hasta 100 referencias temporales de subidas interrumpidas durante 24 horas (sin el archivo ni su nombre). Ningún sistema es infalible. [[PROTOCOLO_NOTIFICACION_INCIDENTES]]. <!-- ABOGADO: obligaciones de seguridad y notificación de incidentes del Reglamento y plazos. -->

## 10. Menores de edad

El servicio está pensado para mayores de 18 años y el registro exige declararlo; esa declaración no verifica la edad. Si crees que un menor tiene una cuenta, escribe a [[CORREO_LEGAL]].

## 11. Cambios

Si cambiamos esta política de forma sustancial lo anunciaremos antes de que entre en vigor.
