# Traspaso a Codex · 29 de noviembre de 2026

Para Codex con **Astra 6.2, esfuerzo alto**. Reúne lo que la auditoría del 27 de
noviembre dejó abierto después de desarrollar el producto: tareas en segundo
plano, medición, operación y todo lo que necesita una cuenta o una decisión.

## Instrucción para pegar en Codex

> Trabaja en el repositorio de Vibe. Lee completos `AGENTS.md` y
> `docs/traspaso-codex-2026-11-29.md`, y respeta su orden. Empieza por la sección 3 y
> haz un solo bloque por rama y por PR. No repitas lo que la sección 2 da por hecho:
> verifica sólo lo que tu cambio afecte. No apliques migraciones remotas, no
> despliegues, no cambies cuentas, gastos ni secretos, y no toques Canodent, Bancary
> ni gnomos. Detente y pregunta en lo que la sección 5 marca como decisión del
> titular. Al cerrar cada bloque entrega el reporte que pide `AGENTS.md`, con los
> comandos ejecutados y su resultado real.

## 1. Urgente, y sólo lo puede hacer el titular: producción no tiene base de datos

Comprobado desde fuera el 29 de noviembre, sin credenciales:

- `/` responde **500** y `/api/health` **503**, con `supabase: error` y `r2: ok`.
- La CSP del despliegue apunta a un único proyecto, `yiexwdqgaqoqlfqihsfr`: el que
  los documentos registran como producción, en plan gratuito.
- Ese dominio **no existe en DNS** (NXDOMAIN) según el proveedor local, Cloudflare y
  Google. El dominio general `supabase.co` sí resuelve.

Es compatible con un proyecto pausado o eliminado. Desde fuera no se distingue cuál.
**Ningún cambio de código ni despliegue recupera la portada mientras ese dominio no
exista.** Pasos del titular:

1. Entrar a Supabase con la cuenta empresarial y ver el estado del proyecto.
2. Si está pausado, revisar el plazo de recuperación que muestre la consola y
   restaurarlo. Si no aparece, **no crear otro encima**: escribir a soporte y
   localizar los respaldos (`docs/backups.md`).
3. Antes de migrar nada: sacar un respaldo y confirmar la última migración aplicada
   (el último dato documentado es `0017`).
4. Comprobar desde fuera `/`, `/api/health` y un perfil autorizado.
5. Decidir cómo evitar otra pausa por inactividad. Cambiar de plan es un gasto y
   requiere aprobación.

## 2. Hecho en esta entrega

Rama `claude/vibe-music-audit-e0a811`, sobre `71ec3dd`. El resumen de pruebas está al
inicio de `NEXT_TASK.md`.

| Hallazgo de la auditoría | Qué se hizo |
|---|---|
| P1 · Republicar perdía los comentarios | `0072`: clave y fecha permanentes por publicación (`profile_posts`). Se conservan al editar, reordenar, cambiar de bloque, retirar y restaurar. Cada publicación vigente adopta la clave que ya usaba, así que no se reescribe ningún comentario. |
| Nuevo · El cierre de cuenta dejaba comentarios | El cierre los buscaba por un id de bloque que ya no existía. Ahora usa la clave permanente, también en publicaciones retiradas, y la congelación bloquea comentarios nuevos en ellas. |
| P1 · Un fallo ocultaba todo el feed | Canciones y publicaciones avanzan y se reintentan por separado, con aviso de cuál falta. |
| P1 · El sitemap perdía perfiles | Origen normalizado, error de consulta registrado y recorrido por páginas. Había otra causa: PostgREST corta en 1000 filas aunque se pidan 5000. |
| P1 · Modelo de imágenes retirado | `TOGETHER_IMAGE_MODEL` obligatorio y sin valor por defecto. Los modelos retirados responden 503 sin gastar cupo. |
| P2 · Filtros sobre lo ya cargado | `0073`: se filtra en Postgres antes de paginar. Servicios y Productos ya no ordenan por cantidad de ofertas. |
| P2 · Política de cookies | Nombra a Cloudflare y permite retirar el permiso desde la página. |
| Inicio con dos recorridos | `/explorar`: texto con tolerancia a errores, ciudad, rol, género, servicio y modalidad. |
| Perfil orientado a una acción | Escuchar, consultar disponibilidad o solicitar clase. Sólo aparece si tiene destino. |
| Kit de prensa y créditos | `/<usuario>/prensa`: fotos con permiso explícito y créditos aceptados, con descarga en CSV y JSON. |
| Grabaciones y lanzamientos | Id permanente por grabación, ISRC opcional y `/<usuario>/lanzamiento/<id>` con enlaces a plataformas. |
| Camino corto para publicar | Tres plantillas, guía de cuatro pasos, estados separados y recuperación local del texto. |
| Audio móvil | Media Session, y cambio de pista con la pantalla bloqueada. |
| SEO | `ProfilePage`, `MusicGroup`, `MusicRecording` y `MusicAlbum`. Sin `Event`, porque hoy ningún concierto tiene página ni fecha exacta. |

### Orden de despliegue obligatorio

> **Salto de producción de `0017` a `0074`: no sigas la regla de volver al cliente anterior.**
> El ensayo del 30 de noviembre de 2026 encontró que ese cliente puede borrar archivos de
> R2 antes de que la base rechace el cambio. Sigue `docs/ensayo-migracion-2026-11.md` §7.
>
> Lo que sigue sólo vale para una base que ya está en `0071`.

**Primero las migraciones, después el cliente.** El cliente nuevo llama a funciones de
`0072` y `0073`; sin ellas fallan las publicaciones, Servicios, Productos y
`/explorar`. El cliente anterior funciona sobre el esquema nuevo. En una reversión se
vuelve atrás **sólo el código** y las migraciones se quedan: `0072` guarda identidades
que no se pueden reconstruir.

Para el corte completo `0017` → `0074`, suspende las escrituras y cierra las rutas
antiguas de escritura a R2 antes de empezar. Exige una copia de seguridad de base y
R2 con restauración completa ensayada. Genera el SQL offline con
`scripts/preparar-migraciones-produccion.mjs`; revisa el archivo y confirma el destino
por separado antes de ejecutarlo con `psql`. Si una corrida se interrumpe, verifica el
historial y vuelve a generar desde la primera versión ausente con `--desde NNNN`. Cada
operación comprueba continuidad desde `0000` y registra SQL e historial en la misma
transacción.

Después de confirmar una migración, mantén detenidos los escritores incompatibles y
avanza con migraciones nuevas y un cliente compatible. No regreses a un cliente que
escriba en el formato anterior. Restaura sólo ante corrupción o fallo irreversible,
con escritores pausados y una copia íntegra ya restaurada y verificada en ensayo;
base de datos y R2 deben volver al mismo punto. Si no se cumplen esas condiciones,
corrige hacia adelante y no restaures una parte por separado.

Mientras conviven las dos versiones, el cliente anterior puede guardar comentarios con
la clave antigua en publicaciones ya republicadas. Hay que acortar esa ventana y
después ejecutar `supabase/diagnosticos/comentarios_huerfanos.sql`, que sólo lee.

### Decisiones que conviene no deshacer

- **`profile_blocks` no tiene trigger de DELETE para `profile_posts`.** Publicar borra
  y reinserta en la misma transacción; sincronizar tras el borrado perdería las fechas.
- **La búsqueda usa distancia de edición y no trigramas.** Medido: trigramas daba 0,40
  a cunbia/cumbia y 0,57 a violin/violencia. Ningún umbral separa esos casos.
- **Los `MATERIALIZED` de `buscar_directorio` son necesarios.** Con 2000 perfiles
  ficticios la primera versión tardaba entre 3,5 y 10,9 s, y `anon` tiene un límite de
  3 s. La actual tarda unos 0,14 s sin texto y menos de 1 s en el peor caso probado.
  Son medidas locales, no de producción.
- **La copia local nunca se aplica sola.** Si el catálogo publicado cambió, sólo
  recupera los bloques.

## 3. Para Codex: segundo plano y medición

En este orden, un PR por punto.

1. **Suites que faltó correr.** En la pila aislada pasaron 180 pruebas de base. Otros
   9 archivos exigen el contenedor `supabase_db_vibe` y no se esquivó esa protección.
   Hay que correrlos en CI, incluido el caso nuevo de `account-closure.test.ts`, junto
   con el resto de `test:e2e:auth` y el build y las pruebas del Worker. **No ejecutar
   `pnpm db:verify` en esta laptop sin respaldo:** borra la base local guardada en el
   volumen `supabase_db_vibe`.
2. **Web Vitals.** Medir LCP, INP y CLS **sólo con el consentimiento aceptado**, sin
   identificadores ni URL con parámetros (`/explorar` lleva texto de búsqueda).
   *Listo:* una prueba demuestra que sin permiso no sale ninguna petición.
3. **Publicación y subidas.** Registrar con `lib/log.ts` duración por etapa y causa de
   fallo, sin contenido ni nombres de archivo. *Listo:* se puede responder cuánto
   tarda publicar y en qué etapa falla.
4. **Carga representativa.** Repetir la medición de `docs/presupuesto-rendimiento.md`
   (p95 de 1.427 ms frente a 1.000 ms, con sólo seis GET) con caché fría y caliente.
   Incluir `buscar_directorio` con un volumen realista y estimar el costo por mil
   reproducciones. No tocar la caché antes de tener estos datos.
5. **Índice de búsqueda.** Hoy `buscar_directorio` arma los textos en cada consulta.
   Si el punto 4 lo justifica, pasar a un documento por perfil actualizado en segundo
   plano. Aprovechar primero el mantenimiento existente; usar Supabase Queues sólo si
   hacen falta reintentos duraderos, con consumidores idempotentes. *Listo:* mismos
   resultados que `directorio.test.ts` y retiro inmediato de lo suspendido u oculto.
6. **Búsqueda semántica.** Después del 5 y con presupuesto aprobado. Armar antes un
   conjunto de consultas en español y comparar ambas versiones por resultados útiles
   entre los cinco primeros, tiempo y clics de contacto. Los filtros exactos mandan.
7. **Primera subida de audio.** Medir descarga y conversión de FFmpeg/WASM (unos 32 MB)
   con WAV reales en un teléfono modesto. Probar WebCodecs sólo si ahí está la demora,
   conservando FFmpeg como alternativa.
8. **Dependencias.** Actualizar `glob` y `minimatch` (avisos moderados, sólo de
   desarrollo) en un PR aparte, con `pnpm audit` antes y después.
9. **Editor asistido por IA.** Sólo tras el piloto y con presupuesto: salida
   estructurada, siempre como borrador editable, validada por `lib/blocks-schema.ts` y
   con límite de gasto. Nunca publica sola.
10. **Clics de los lanzamientos.** La ficha no mide nada. Antes de contar, el titular
    decide qué se guarda y por cuánto tiempo. Si se aprueba, sólo totales diarios.

## 4. Para Codex: preparar PR revisables

El PR #29 es demasiado grande para revisarlo de una vez. Separar primero ese trabajo
sin cambiar contenido, respetando las dependencias entre SQL y código. Esta entrega
admite los siguientes cortes; los archivos compartidos (`lib/blocks.ts`,
`FeedExperience.tsx`, `profile-editor.tsx`, `block-inspector.tsx` y el servidor de
fixtures) se dividen por fragmentos:

1. `0072`, lectura del feed, diagnóstico y pruebas de identidad y cierre.
2. Fallos parciales del feed.
3. Origen, sitemap, generador de imágenes y cookies.
4. `0073`, secciones y `/explorar`.
5. Grabaciones, kit de prensa, lanzamientos, acción principal y SEO.
6. Media Session.
7. Guía, plantillas y recuperación local.

`next dev` vuelve a escribir en `AGENTS.md` y `next-env.d.ts`: no incluirlos.

## 5. Requiere una decisión o acceso del titular

- **Staging privado:** términos y posibles cargos de Zero Trust siguen sin aceptarse.
- **Aplicar migraciones** en staging y en producción, con respaldo previo.
- **Comentarios huérfanos:** si el diagnóstico encuentra casos atribuibles, decidir si
  se reasignan. Con cero candidatas o con varias, no se tocan.
- **`TOGETHER_IMAGE_MODEL`**, presupuesto y límite de gasto. Sin ellos sigue apagado.
- **Cookies:** comprobar en el despliegue real las peticiones al aceptar, rechazar y
  retirar el permiso, y revisar si corresponde actualizar la fecha de los textos
  legales (`LEGAL_LAST_UPDATE`), que es común a todos.
- **Dispositivos reales:** Safari en iPhone y Android, con teclado abierto, pantalla
  bloqueada, auriculares, cambio de pista y subida interrumpida. No se ha probado.
- **Capturas de píxeles:** siguen sin referencias aprobadas.
- **Dominio y Search Console:** si cambia el dominio, conservar los enlaces compartidos.
- **Legal y operación:** titular y contacto, privacidad, retención, reclamaciones,
  marca, responsables de moderación, alertas y restauración conjunta de base y R2.
- **Piloto:** 10 a 15 artistas adultos durante dos semanas, con las metas de la
  auditoría.

Los 27 cierres siguen en `docs/cierres-2026-11.md`. **Esta entrega no completa
ninguno:** casi todos exigen evidencia de staging o de la operación.
