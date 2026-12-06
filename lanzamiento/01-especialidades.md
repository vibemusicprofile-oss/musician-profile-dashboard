# 01 · Especialidades aplicadas a Vibe

Fecha: 2026-11-30. Nombre comercial **en revisión**: se usa "Vibe" de forma provisional (`docs/preparacion-legal-peru.md`).

Cada disciplina trae: qué hay hoy (con fuente), entregables concretos, decisiones a tomar y qué NO se afirma. Reglas que atraviesan todas: se conservan los datos, los enlaces y las funciones existentes; el titular autorizó modernizar el diseño y la lógica, así que cada cambio visible se revisa con capturas de antes y después y con las pruebas del repositorio; toda interacción nueva se prueba con axe y es operable con teclado.

Estado a 2026-11-30: producción volvió a estar en línea con la versión anterior (`/` y `/api/health` respondieron 200). Los cambios nuevos no están publicados. Staging es privado y faltan titular, dominio y marca (`docs/preparacion-legal-peru.md`).

## Resumen de dueños y orden

| Disciplina | Entregable principal | Depende de | Cuándo |
|---|---|---|---|
| Product Design | Alcance del piloto y lista de "no se toca" | Decisiones del titular | Antes del piloto |
| UX Research | Guion y plan del piloto (sin hallazgos) | Reclutamiento de artistas | Antes del piloto |
| IxD | Mapa de interacciones críticas y casos límite | Matriz de dispositivos | Antes del piloto |
| UX Writing y Contenido | Glosario y microcopy del camino de publicar | Nombre definitivo | Antes del piloto |
| Service Design | Blueprint del servicio | Responsables asignados | Antes de la fase 2 |
| Design Systems | Inventario de tokens y componentes | Ninguna | Paralelo |
| Gráfico y Branding | Kit completo con el nombre propuesto: logotipos, íconos, redes, papelería, mockups y manual | Decisión de nombre e Indecopi | **Hecho como propuesta** |
| Motion | Logo animado en SVG; faltan las plantillas de video | Nombre | **Primera pieza hecha** |
| 3D, AR y VR | Modelo 3D del ícono (`.glb`); falta probarlo en visores de AR y no hay experiencia de VR | Teléfonos reales | **Primera pieza hecha**; fuera de la app por ahora |
| Frontend | Lista de trabajo técnica medible | Gates de `AGENTS.md` | Continuo |
| Creative Coding | Página con barras que responden y suenan | Ninguna | **Primera pieza hecha**; fuera de la app por ahora |

---

## 1. Product Design

**Hoy:** perfil por bloques (hero, single, créditos, canciones, trayectoria, meta de producción, imagen, merch, servicio, publicaciones: `lib/blocks.ts`), feed por categorías, `/explorar`, tienda, kit de prensa, ficha de lanzamiento, QR y PDF, perfiles de grupo, 23 roles en 5 familias (`lib/musician-roles.ts`). El traspaso lista lo agregado en la auditoría del 27 de noviembre (`docs/traspaso-codex-2026-11-29.md` §2).

**Entregables**

1. **Trabajo principal del producto (job to be done)** en una frase por segmento A y B de `02-propuesta-y-modelo.md`.
2. **Alcance del piloto**: qué flujos entran y cuáles no. Propuesta: perfil, canciones, créditos, servicios y productos con enlace, compartir, `/explorar`, reportar y eliminar cuenta. Fuera: cobros, IA, tiendas de apps.
3. **Lista "no se toca antes del piloto"**: funciones sin evidencia de uso; congelar para no sumar riesgo.
4. **Hoja de decisiones**: nombre, edad mínima, destino de los datos de clics, modelo de precio.

**Decisiones**

| Decisión | Propuesta | Quién |
|---|---|---|
| ¿Congelar funciones nuevas hasta el piloto? | Sí, sólo correcciones | Titular |
| ¿Mantener el bloque de meta de producción? | Mantenerlo, pendiente de revisión legal (`04-legal.md` pregunta 16) | Titular + abogado |
| ¿Editor asistido por IA? | No antes del piloto (`docs/traspaso-codex-2026-11-29.md` §3.9) | Titular |
| ¿Pedidos (`app/perfil/pedidos`) y pagos? | Fuera: Vibe es vitrina (`app/legal/terminos` §4) | Titular |

**No se afirma:** que haya demanda, ni que un diferencial importe: eso lo dice la investigación.

---

## 2. UX Research (guion y plan; sin hallazgos)

No hay investigación con usuarios en el repositorio. Este documento sólo propone el método. **No se inventa ningún hallazgo ni cita.**

### Preguntas de investigación

1. ¿Cómo muestran hoy su trabajo y consiguen contactos los músicos de cada familia de roles?
2. ¿Qué les impide terminar y publicar un perfil?
3. ¿Entienden qué es un rol, un bloque, un crédito aprobado y "publicar"?
4. ¿Quién busca artistas por ciudad y rol, y cómo lo hace hoy?
5. ¿Qué pagarían, si algo? (ver método de precios en `02-propuesta-y-modelo.md`)
6. ¿Qué dudas de confianza tienen sobre derechos de autor y datos?

### Participantes

- Piloto: 10 a 15 artistas adultos (`docs/traspaso-codex-2026-11-29.md` §5). Mezclar roles y dispositivos. Complemento: 5 a 8 contratantes (salas, productoras, escuelas) para el segmento G, a decidir por el titular.
- Sólo adultos; no incluir menores.
- Consentimiento informado por escrito antes de grabar. No guardar datos personales en el repositorio.

### Screener (preguntas de selección)

- ¿Qué rol o roles ejerces? (opciones de `lib/musician-roles.ts`)
- ¿Tienes obra propia publicada? ¿Dónde?
- ¿Con qué teléfono y navegador navegas?
- ¿Has ofrecido algún servicio o producto a cambio de pago en el último año?

### Guion de entrevista (30 a 40 minutos)

1. Apertura y consentimiento (3 min).
2. Contexto: "Cuéntame cómo te encontró tu último trabajo o tu último oyente."
3. Herramientas actuales: "¿Dónde pones tu música, tus créditos y lo que ofreces? ¿Qué te falla?"
4. Tarea 1: "Crea tu perfil con lo que traes." (observar sin guiar)
5. Tarea 2: "Sube una canción y publícala." (anotar dudas con el audio, aviso de conversión)
6. Tarea 3: "Agrega un servicio con su precio y un enlace." 
7. Tarea 4: "Compártelo con alguien." (enlace, QR)
8. Tarea 5 (contratante): "Busca un productor de cumbia en Lima y descarta a dos."
9. Confianza: "¿Qué dudas tendrías antes de subir tu obra aquí?"
10. Cierre: "Si esto desapareciera mañana, ¿qué echarías de menos?" (prueba de valor)

### Métricas por tarea (para el informe)

Éxito sin ayuda, con ayuda o fallo; tiempo; errores; dudas textuales; comentarios del participante entre comillas sólo con permiso.

### Análisis

Agrupación por temas con tarjetas; separar observación de interpretación; cada hallazgo con N de participantes que lo vivieron; ningún porcentaje con menos de 10 personas. Entregar: informe con hechos, severidad y recomendaciones. Skill sugerido para sintetizar: `design:research-synthesis`.

### Hipótesis a contrastar (no son hallazgos)

H1: los roles detrás de la música se identifican con "roles" más que con "artista". H2: el paso de la subida de audio es el mayor punto de fricción. H3: los créditos con aprobación generan confianza. H4: el contratante filtra primero por ciudad.

---

## 3. IxD (diseño de interacción)

**Hoy:** editor con pestañas espejo del perfil público, inspector de bloques, confirmación nativa para borrar, recuperación local de borradores, subidas con recuperación de intentos, feed con riel de categorías, motor de audio único, Media Session (`docs/ux-descubrimiento-2026-11.md`, `docs/traspaso-codex-2026-11-29.md`).

**Entregables**

1. **Mapa de interacciones críticas**: alta, crear bloque, subir audio, publicar, retirar, restaurar, compartir, buscar, reportar, eliminar cuenta. Estados: vacío, cargando, éxito, error, sin conexión, permiso denegado.
2. **Tabla de casos límite** para pruebas (conectar con la matriz D1–D19 de `03-pruebas-seguridad-analitica.md`): subida interrumpida, teclado virtual, pantalla bloqueada, red lenta, doble toque, volver atrás durante publicar.
3. **Reglas de feedback**: cada acción larga muestra progreso o confirma; los errores dicen qué hacer; ninguna pérdida de contenido silenciosa.
4. **Patrones de teclado y foco**: orden de tabulación del editor, diálogos con foco inicial en Cancelar (ya implementado), regiones desplazables enfocables.

**Decisiones**

| Decisión | Propuesta |
|---|---|
| Qué se confirma y qué se puede deshacer | Confirmar borrados; mantener restaurar para publicaciones retiradas |
| Mostrar la conversión de audio | Mostrar progreso y estimado con base en la medición real de WAV (traspaso §3.7) |
| Primer uso | Guía de cuatro pasos existente: validar en el piloto antes de cambiarla |

**No se afirma:** que el flujo sea claro; eso lo valida la tarea 1–3 del guion.

---

## 4. UX Writing y Contenido

**Hoy:** textos en español y inglés (`lib/i18n.ts`); español neutro con tuteo (nunca voseo, preferencia del proyecto); textos legales en borrador con aviso visible.

**Entregables**

1. **Glosario** con términos fijos: perfil, bloque, publicar, borrador, crédito, rol, servicio, producto, vitrina. Un concepto, una palabra.
2. **Guía de voz**: cercana, concreta, sin jerga técnica, sin promesas ("el mejor", "garantizado") ni cifras no verificadas.
3. **Microcopy del camino de publicar**: títulos, ayudas, errores y estados vacíos de las cuatro etapas del editor; mensajes de la conversión de audio; avisos de recuperación.
4. **Textos de confianza**: qué se guarda al registrarte, qué pasa con tu obra, cómo borrar tu cuenta, en lenguaje claro, derivados de los textos legales una vez revisados (`04-legal.md`).
5. **Plantilla de correos transaccionales** (confirmación y recuperación), pendiente de remitente (`docs/correo-autenticacion.md`).
6. **Revisión ES/EN** de los textos nuevos; el inglés no se agrega si no se necesita.

**Decisiones:** nombre ("Vibe" provisional), tono de la marca, qué se traduce, si se mantiene "bloque" como término visible.

**Skills sugeridos:** `design:ux-copy` y `humanizer:humanizer` para revisar el tono.

---

## 5. Service Design (blueprint)

El servicio completo incluye lo que ve el artista, lo que hace Vibe en segundo plano y lo que hace una persona.

| Etapa | Evidencia visible | Acción del artista | Línea de interacción: qué hace el sistema | Detrás de escena (personas y procesos) | Soporte y herramientas | Riesgo conocido |
|---|---|---|---|---|---|---|
| 1. Enterarse | Invitación del piloto; luego redes | Lee y decide | Landing o perfil público | Selección de cohorte, comunicación | Contacto provisional | Sin dominio ni contacto formal |
| 2. Registrarse | Formulario con aceptación 18+ | Acepta Términos y Privacidad y declara edad | Guarda constancia (`0071`) y manda correo de confirmación | Aprobar apertura del registro | Auth de Supabase; SMTP | Correo no acreditado; registro cerrado en staging |
| 3. Armar perfil | Editor con pestañas y guía | Elige roles, crea bloques | Guarda borradores; validación en tiempo de ejecución (`lib/blocks-schema.ts`) | Ninguno | Recuperación local | Pérdida de borrador si falla algo |
| 4. Subir audio e imágenes | Zona de subida con estado | Elige archivo | Subida firmada a R2; conversión de WAV a MP3 en el navegador; registro de propiedad en `media_assets` | Inventario y limpieza de huérfanos | R2; runbook de limpieza | Conversión pesada en móviles modestos |
| 5. Publicar | Botón y confirmación | Publica | Publicación atómica; invalidación de caché (D1) | Vigilar publicaciones fallidas | Registro de etapas (pendiente) | Migraciones antes del cliente |
| 6. Ser descubierto | Perfil público, feed, `/explorar` | Comparte enlace o QR | Búsqueda con filtros en Postgres; sitemap | Moderación de contenido | Cola de reportes | Sin volumen: resultados vacíos |
| 7. Recibir contacto | Enlace de reserva o compra externo | Responde por su canal | Sin intermediación ni medición de clics hoy | Ninguno | Ninguno | No se miden contactos |
| 8. Reclamos y reportes | Formulario o correo | Recibe notificación | Retiro o suspensión (`0040`–`0044`) | Responsable de moderación y reclamos | Runbooks de moderación y retiro | Plazos y responsable por definir |
| 9. Soporte | Canal único del piloto | Pide ayuda | Registro de casos | Responsable de soporte | Bitácora | Capacidad sin definir |
| 10. Salir | Eliminar cuenta, exportar datos | Solicita | Congelación y borrado programado (`0034`) | Atender solicitudes de privacidad | Herramientas del panel | Plazos de retención pendientes |

**Entregables:** este blueprint en diagrama editable; lista de puntos de falla con responsable; guion de "día en la vida" del soporte. **Decisiones:** responsables de cada fila (ver `06-lanzamiento-y-soporte.md`) y tiempos de respuesta.

---

## 6. Design Systems

**Hoy:** tokens en `app/globals.css`, acentos de perfil en `lib/theme.ts` (rojo Vibe `#f04433` con texto `#0a0a0a` sobre el color primario en `app/globals.css`, morado, azul, verde), test de contraste de la paleta (`lib/theme-contrast.test.ts`, sin versionar al cierre de esta tarea), iconos de roles en `components/role-icons.ts`, `ConfirmDialog` nativo, suite de accesibilidad con axe (`docs/accesibilidad.md`).

**Entregables**

1. **Inventario**: tokens (color, tipografía, espaciado, radios, sombras), componentes y estados, con su uso real y su captura.
2. **Reglas de contraste** por par de colores y por acento de perfil, apoyadas en la prueba existente.
3. **Biblioteca de estados** (vacío, cargando, error, foco, deshabilitado) por componente.
4. **Guía de iconografía**: lucide para interfaz, iconos de roles propios; tamaños y trazo.
5. **Regla de cambio**: toda modificación visual de un componente compartido requiere captura antes/después y pase de axe.

**Decisiones:** si los cuatro acentos se mantienen; ancho mínimo soportado (propuesta 320 px); alcance del modo claro y oscuro.

**No se afirma:** que el sistema esté documentado completo; falta el inventario. Skill sugerido: `design:design-system`.

---

## 7. Gráfico y Branding

**Hecho el 30 de noviembre:** `marca/generar.mjs` crea el kit completo de la propuesta Vocenario. Incluye 3 logotipos y el símbolo en 5 versiones de color, íconos, plantillas de redes, papelería, mockups y un manual de 14 páginas. Lo que sigue son los criterios con los que se pidió el kit. No se debe publicar antes de la búsqueda en Indecopi.

**Hoy:** íconos web (`public/icon.svg`, `apple-icon.png`, `icon-light/dark-32x32.png`), siete barras como símbolo. Hay un trabajo de marca en `marca/logo.mjs` (sin versionar): geometría de las barras y paleta (negro `#0A0A0A`, rojo `#F04433`, rojo profundo `#C92A1B`, marfil `#F6F3EF`, grafito `#24221F`, piedra `#A8A29B`), con las letras dibujadas en vectores, sin depender de una tipografía con licencia. **Es trabajo del titular o de otra sesión: no se modifica ni se versiona aquí.**

**Condición:** el nombre está en revisión. Producir material de marca antes del filtro de Indecopi puede obligar a rehacerlo (`docs/preparacion-legal-peru.md`).

**Entregables (tras decidir nombre)**

1. **Kit mínimo**: símbolo, versión horizontal, zona de seguridad (hay `CAJA_ICONO` en `marca/logo.mjs`), tamaño mínimo, versiones sobre negro, marfil y rojo.
2. **Paleta y proporciones** con valores de contraste verificados.
3. **Íconos de app y favicon** en todos los tamaños (`05-aso.md` §6).
4. **Plantillas**: portada de redes, carrusel de Instagram, miniatura de YouTube, tarjeta PDF compartible (ya existe una; revisar contra el kit).
5. **Reglas de uso**: qué no se hace (distorsionar, cambiar colores, sombras).

**Decisiones:** nombre y wordmark; si el símbolo de siete barras se mantiene como identidad definitiva; verificación de que no choque con marcas existentes (`04-legal.md` pregunta 18).

---

## 8. Motion

**Hecho el 30 de noviembre:** `logo-animado.svg`. Las barras suben desde la base, empezando por la roja, en 600 ms. Con movimiento reducido se muestran quietas (comprobado en Chromium). **Falta:** plantillas de video de apertura y cierre, y un visualizer.

**Hoy:** `prefers-reduced-motion` aparece en `app/globals.css` y en componentes (carrusel automático, media viewer, lista de pistas, comentarios, trayectoria). Sin sistema de movimiento documentado.

**Entregables**

1. **Principios**: el movimiento comunica estado (cargar, éxito, cambio de pista); nunca es la única señal; duraciones y curvas fijas.
2. **Tabla de transiciones** con duración y curva y su comportamiento con movimiento reducido.
3. **Logo animado** de las siete barras: 2 a 3 segundos, versión estática de respaldo.
4. **Plantillas de video**: apertura y cierre para YouTube y Reels (`07-redes.md`).
5. **Visualizer** de las barras como pieza de marca (no como función del producto en el piloto).

**Decisiones:** si el producto incluye animación más allá de la actual; formato de entrega (Lottie, video, CSS). Nada que reduzca rendimiento: presupuesto en `docs/presupuesto-rendimiento.md`.

**Prueba:** D17 de la matriz de dispositivos (movimiento reducido en iPhone y Android).

---

## 9. 3D, AR y VR

**Hecho el 30 de noviembre:** `icono-3d.glb`, un modelo de 20 cm de ancho que se apoya en el piso. Se comprobaron la estructura del archivo y la orientación de sus caras. **Falta:** abrirlo en visores de AR de iPhone y Android (iPhone puede pedir una versión USDZ), y decidir si se justifica una experiencia de VR. No hay funciones 3D dentro de la app.

**Hoy:** `xr-3d` existe sólo como rol profesional para que un artista o creativo ofrezca ese servicio, y como categoría de servicio "Motion, 3D y realidad extendida" (`lib/musician-roles.ts`, `lib/catalog.ts`). **No hay funciones de 3D, AR o VR en el producto.**

**Decisión propuesta: fuera del lanzamiento.** Ninguna evidencia del repositorio justifica el costo; añade riesgo de rendimiento y de accesibilidad.

**Entregables (sólo para después del piloto)**

1. **Hoja de hipótesis**: qué necesidad real cubriría (por ejemplo, portada interactiva o vista de escenario) y cómo se probaría con una maqueta barata.
2. **Criterios de entrada**: demanda observada en el piloto; peso máximo; alternativa accesible sin 3D; funcionamiento en el teléfono más modesto de la matriz.
3. **Opción de bajo costo**: guía para que los creativos del segmento D muestren su trabajo 3D como imágenes y video en sus bloques actuales.

**Se evita:** prometer AR o VR en redes o en la ficha de tienda.

---

## 10. Frontend

**Hoy:** Next.js 16 App Router, React 19, TypeScript estricto, `proxy.ts` como middleware, despliegue como Worker con `@opennextjs/cloudflare`; `pnpm qa` y `pnpm build` obligatorios; lint con tope de advertencias en 0 (`AGENTS.md`, cierre 15). `cf:build` se ejecuta en Linux (`docs/cloudflare.md`).

**Entregables (lista de trabajo medible)**

| Tema | Trabajo | Criterio de terminado | Fuente |
|---|---|---|---|
| Web Vitals | Medir LCP, INP, CLS sólo con consentimiento | Prueba demuestra cero peticiones sin permiso | traspaso §3.2 |
| Registro de publicar y subidas | Duración por etapa y causa, sin contenido | Se puede responder cuánto tarda y dónde falla | traspaso §3.3 |
| Carga representativa | Repetir medición con caché fría y caliente y `buscar_directorio` | p95 frente al presupuesto de 1.000 ms | traspaso §3.4; `docs/presupuesto-rendimiento.md` |
| Primera subida de audio | Medir FFmpeg/WASM en teléfono modesto | Tiempos en tabla; WebCodecs sólo si ahí está la demora | traspaso §3.7 |
| Dependencias | Actualizar `glob` y `minimatch` | `pnpm audit` antes y después | traspaso §3.8 |
| Corrección de textos legales | Alinear `app/legal/copyright` con la corrección de alcance | Texto revisado por abogado; gates en verde | `04-legal.md` §3 |
| Manifiesto de PWA | Añadir `app/manifest` e íconos si se decide | Instalable en Android e iPhone | `05-aso.md` §3 |
| PR revisables | Separar el PR #29 en 7 cortes | Cada corte revisable en una sentada | traspaso §4 |

**Decisiones:** orden de los trabajos; si el manifiesto entra antes del piloto; límite de presupuesto de JS (`docs/presupuesto-rendimiento.md`, hoy sin medir).

**Gates por tipo de cambio:** los de `AGENTS.md` (qa, build; e2e y visual si toca render, feed, perfil público o accesibilidad; db si toca la base; auth si toca editor, autenticación o subidas). Nada se declara terminado sin ejecutar y reportar su resultado real.

---

## 11. Creative Coding

**Hecho el 30 de noviembre:** `experiencia-web.html`. Las siete barras responden al puntero, al toque y a las teclas 1 a 7, y suenan sólo si se activa el sonido. No usa micrófono ni red y, con movimiento reducido, no anima. Se comprobó en Chromium con pantalla de 390 px; **falta probarla en teléfonos reales**. No analiza la música de los artistas.

**Hoy:** un motor de audio global con un único `<audio>` (`lib/audio-engine.ts`) y un rol "Web y código creativo" para artistas. Sin visuales generativos en el producto.

**Entregables (posteriores al piloto)**

1. **Experimento acotado**: las siete barras del logo reaccionando al audio, como pieza de marca para redes y la página de lanzamiento. Fuera del producto hasta medir impacto.
2. **Restricciones técnicas**: usar la salida del motor de audio único sin crear otro reproductor; si se analiza el audio con Web Audio, comprobar que la entrega desde R2 incluya los encabezados de acceso entre orígenes requeridos, o el análisis fallará; respetar movimiento reducido; sin consumo de CPU perceptible en el Android modesto.
3. **Documentación** reutilizable: cómo ejecutarlo, cuánto pesa y cómo apagarlo.

**Decisiones:** si es sólo marca o también función; fecha de entrada; dueño. **No se afirma:** que mejore la retención; se mide.

---

## Decisiones abiertas para el titular

1. Nombre definitivo y filtro de marca antes de producir material de marca.
2. Alcance del piloto y congelamiento de funciones.
3. Roles y responsables (ver `06-lanzamiento-y-soporte.md`).
4. Qué se mide y por cuánto tiempo (clics, visitas).
5. Si se lanza PWA o tiendas (ver `05-aso.md`).
