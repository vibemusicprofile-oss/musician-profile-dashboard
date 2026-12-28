# Referentes y mejoras de producto

Fecha: 30 de noviembre de 2026. Sirven para tomar ideas de organización, no para copiar marca, textos ni pantallas. La información viene de resúmenes de resultados de búsqueda, muchos de terceros. **No se probaron las apps ni se verificaron sus precios actuales.**

## Qué se observó

| Referente | Lo que describe la fuente | Qué aprende Vibe |
|---|---|---|
| SoundBetter | Separa cantantes, productores, beatmakers, mezcla, masterización y músicos de sesión. El perfil reúne servicios, géneros, muestras y créditos. Distingue las reseñas verificadas. | Roles específicos y ofertas claras. Las reseñas sólo tendrían sentido si hay un trabajo comprobable. |
| BandLab | Creator Connect permite explorar perfiles, por ejemplo para encontrar guitarristas. Permite varios colaboradores en un proyecto. | Pasar de "músico" a lo que se busca en concreto. |
| Vampr | Red para que los músicos se encuentren y colaboren. | Descubrir personas, además de canciones. |

Fuentes: [SoundBetter](https://soundbetter.com), [consejos de perfil de SoundBetter](https://soundbetter.com/faq/30-how-do-i-make-my-profile-better), [guía externa de colaboración en BandLab](https://www.audeobox.com/learn/bandlab/bandlab-collaboration-features/) y [herramientas de colaboración](https://twostorymelody.com/best-music-collaboration-platforms/).

## Qué cambió en el producto

**Roles:** de 8 a 23, en cinco familias: Creación, Interpretación, Producción y sonido, Dirección y gestión, y Visual y digital. Los 8 anteriores conservan su identificador y su nombre. Músico incluye cantantes, instrumentistas y DJ; Productor incluye beatmakers. No funciona al revés.

**Servicios:** de 8 a 19. Se agregan letras y toplines, beats a medida, grabación, audio para medios, sonido en vivo, diseño, foto y video, motion y 3D, web, lanzamiento y gestión.

**Productos:** de 8 a 13. Se agregan música en descarga, beats, samples, partituras y cursos. "Digital" queda para otros productos digitales, así que los que ya existen no se mueven.

**Feed:**

- Se filtra en dos pasos: familia y rol. Volver a tocar un rol regresa a su familia.
- Si no hay contenido para un filtro, el mensaje lo dice y sugiere buscar en el directorio.
- Las tarjetas de servicios y productos muestran qué ofrece cada perfil.

**Perfil:** cada pestaña tiene su enlace, por ejemplo `/artista#trayectoria`, y se conserva al recargar.

**Tienda:** si una oferta no tiene enlace, lleva al contacto publicado por el artista o, si no hay uno seguro, a su perfil. Antes terminaba en "Sin enlace de reserva" o "Sin enlace de compra".

**Diseño:** el rojo coincide con el del ícono y los niveles de fondo se distinguen mejor. Una prueba automática comprueba el contraste AA de los pares principales en ocho combinaciones de tema y color. No reemplaza una revisión completa de accesibilidad.

## Antes de publicar estos cambios

Necesitan la migración `0074`, que va después de `0073` y **antes** de la aplicación nueva. En producción, el salto desde `0017` exige un corte completo con las escrituras cerradas: **las dos versiones no pueden convivir** (`docs/ensayo-migracion-2026-11.md` §7). En un entorno que ya esté en `0073`, si alguien guarda su configuración con la app anterior, se pierden los roles nuevos de ese perfil.

## Siguientes mejoras, por validar con artistas

1. Instrumentos y especialidades como dato propio, en lugar de seguir agregando roles.
2. Disponibilidad e idiomas como filtros.
3. Solicitudes con un resumen breve, fecha y presupuesto, sin procesar pagos.
4. Reseñas sólo de trabajos comprobables, con reglas para apelar.
5. Tarjeta de rol con muestras distintas: audio para mezcla, video para motion y galería para diseño.
