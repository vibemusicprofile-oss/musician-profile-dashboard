# 03 · Pruebas en dispositivos reales, seguridad, respaldos, analítica y monitoreo

Fecha: 2026-11-30. Nombre comercial **en revisión** ("Vibe" provisional).

Convención de estado, aplicada a cada fila:

- **Hecho**: hay evidencia citada en un documento o archivo del repositorio. No se ha vuelto a ejecutar en esta tarea, salvo que se diga.
- **Pendiente**: se puede hacer y falta hacerlo.
- **Bloqueado**: depende de algo que no controla el desarrollo (decisión del titular, cuenta, gasto, producción sin los cambios nuevos). Se indica de qué.

Fuentes principales: `AGENTS.md`, `docs/traspaso-codex-2026-11-29.md`, `docs/cierres-2026-11.md`, `docs/backups.md`, `docs/observabilidad.md`, `docs/presupuesto-rendimiento.md`.

## 1. Situación de partida

| Hecho verificado por la fuente | Fuente |
|---|---|
| Producción volvió a estar en línea: el titular informó que el 29 de noviembre se reactivó el proyecto original de Supabase. El 30 de noviembre se comprobó desde fuera, sólo con lecturas: `/` y `/api/health` responden 200, con `supabase: ok` y `r2: ok` | Comprobación externa del 30 de noviembre. Reemplaza lo que dice `docs/traspaso-codex-2026-11-29.md` §1 |
| El sitemap público todavía muestra 7 direcciones, así que faltan los perfiles. La corrección está en la entrega sin publicar | Comprobación externa del 30 de noviembre |
| Producción está en la migración `0017`. Faltan 56 hasta `0073` y, además, `0074` | Historial remoto consultado por Codex, sólo lectura |
| Estado del cierre de 27 puntos: sólo el 15 (lint a cero) está completo; 26 sin acreditar | `docs/cierres-2026-11.md`, estado vigente |
| Worker `vibe-staging` desplegado en privado, sin rutas ni HTTP remoto; Auth de staging con registro cerrado | idem |

Consecuencia: producción funciona con la versión anterior y **todavía no tiene los cambios nuevos**. Las pruebas de este documento se ejecutan en staging o en local. En producción sólo se hacen las verificaciones de lectura y las del día del corte.

## 2. Matriz de pruebas en dispositivos reales

Nunca se ha probado en dispositivos físicos (`docs/traspaso-codex-2026-11-29.md` §5: "No se ha probado"). La columna **Resultado** está vacía a propósito: se llena con lo observado, fecha, versión del sistema y navegador, y quién probó. No registrar datos personales de quien prueba.

Dispositivos mínimos propuestos (a confirmar con el titular según lo que haya a mano; los modelos exactos quedan por asignar): iPhone con Safari reciente, un Android modesto con Chrome, un Android de gama media con Chrome, un iPad, y escritorio con Chrome, Firefox y Safari.

| # | Flujo | Dispositivo o navegador | Qué observar | Origen del caso | Resultado |
|---|---|---|---|---|---|
| D1 | Feed: reproducir una canción, cambiar de pista | iPhone Safari; Android Chrome | Un solo audio a la vez, sin doble reproducción ni cuelgue | Motor de audio único (`lib/audio-engine`) | |
| D2 | Reproducir con pantalla bloqueada | iPhone Safari; Android Chrome | Sigue sonando; controles en pantalla de bloqueo | Media Session, `docs/traspaso-codex-2026-11-29.md` §2 | |
| D3 | Cambiar de pista con la pantalla bloqueada | iPhone Safari; Android Chrome | Siguiente y anterior desde bloqueo | idem | |
| D4 | Auriculares: conectar, desconectar, botón de pausa | iPhone; Android | Pausa al desconectar; botones físicos | idem §5 | |
| D5 | Teclado virtual abierto en el editor | iPhone Safari; Android Chrome | El campo activo no queda tapado; el pie del inspector es alcanzable | idem §5 | |
| D6 | Subida de imagen y de audio | Android modesto; iPhone | Éxito, tiempos, avisos de error | `docs/protocolo-subidas-2026-11.md` | |
| D7 | Subida interrumpida (modo avión a mitad) y recuperación | Android; iPhone | Reanuda al volver a elegir el mismo archivo con la misma cuenta y destino; no se pierde el borrador del editor | `app/legal/privacidad` (recuperación local); traspaso §5 | |
| D8 | Primera subida de WAV: tiempo de descarga y conversión (FFmpeg/WASM, unos 32 MB) | Android modesto | Descarga + conversión; memoria; si se cuelga la pestaña | `docs/traspaso-codex-2026-11-29.md` §3.7 | |
| D9 | Publicar y ver el perfil público | Todos | El perfil publicado coincide con el editado | Editor autenticado | |
| D10 | `/explorar`: texto con errores, ciudad, rol, género, servicio, modalidad | Todos | Resultados útiles; tiempos | traspaso §2 | |
| D11 | Hero móvil, carrusel de discografía, tienda | Móvil estrecho (≤ 360 px) | Sin desbordes; texto legible | historial del proyecto, por confirmar (lotes móviles) | |
| D12 | Compartir: enlace, QR y tarjeta PDF | iPhone; Android | Descarga o apertura del PDF; QR legible | historial del proyecto, por confirmar (QR/tarjeta PDF) | |
| D13 | Aviso de analítica: aceptar, rechazar, retirar permiso | Todos | Sin petición de analítica hasta aceptar; la página se recarga al retirar | `app/legal/cookies`; traspaso §5 | |
| D14 | Zoom 200 % y texto grande del sistema | iPhone; Android; escritorio | Sin pérdida de contenido ni de funciones | `docs/accesibilidad.md` | |
| D15 | Teclado en escritorio: recorrido completo del editor y del feed | Chrome; Firefox; Safari | Orden de foco, diálogos, atajos | `AGENTS.md` (teclado operable) | |
| D16 | Lector de pantalla: VoiceOver (iPhone) y TalkBack (Android) en perfil y editor | iPhone; Android | Nombres y roles; estados anunciados | `AGENTS.md` | |
| D17 | Movimiento reducido activado en el sistema | iPhone; Android | Las animaciones disminuyen o se detienen | Propuesta de `01-especialidades.md` (Motion) | |
| D18 | Red lenta (3G simulado o real) y desconexión | Android | Estados de carga y error comprensibles; reintentos | `docs/presupuesto-rendimiento.md` | |
| D19 | Inicio de sesión, recuperar contraseña, confirmar correo | Todos | El correo llega y el enlace abre la app correcta | `docs/correo-autenticacion.md`; SMTP no acreditado | |

D19 está **Bloqueada** hasta que haya remitente y dominio (cierre 21, `docs/cierres-2026-11.md`).

Qué no cubre la matriz: pruebas automáticas (`pnpm qa`, `pnpm build`, `pnpm test:e2e`, `pnpm test:visual`, `pnpm test:e2e:auth`, `pnpm test:db`) siguen siendo obligatorias según `AGENTS.md` y no sustituyen estas pruebas. La capa de píxeles no tiene referencias aprobadas (cierre 14, pendiente).

## 3. Seguridad

| Control | Estado | Evidencia o bloqueo |
|---|---|---|
| Lint sin advertencias (`--max-warnings=0`) | Hecho | Cierre 15, CI 42708528618 (`docs/cierres-2026-11.md`) |
| RLS con `auth.uid()` real; sin service role key en el código ni runtime | Hecho como regla | `AGENTS.md`; verificación de código por repetir antes del lanzamiento |
| Fail-closed y rate limit anónimo compartido (`0038`) | Parcial local | Cierre 7: identidad de Cloudflare sólo en producción con proxy de confianza; cupos documentados; sin verificar en entorno real |
| Roles administrativos con auditoría (`0039`) | Parcial local | Cierre 8 |
| Reportes, suspensión y retirada de contenido | Implementado, sin acreditar extremo a extremo | Cierre 9 |
| Suspensión efectiva de acceso a medios, incluido enlace anterior | Parcial local (`0037`) | Cierre 3 |
| Subidas: verificación de objeto y registro antes de emitir URL | Integrado, revalidado localmente | Cierre 4; `docs/protocolo-subidas-2026-11.md` |
| CORS de subidas limitado al origen explícito | Hecho en staging y en el commit `74b1607`; origen definitivo pendiente | Estado vigente de `docs/cierres-2026-11.md`; origen de producción **Bloqueado** (sin dominio) |
| Cabeceras de seguridad y CSP | Hecho como configuración | `public/_headers` existe; verificar en el despliegue real tras recuperar producción |
| Rotación de credenciales S3 de R2 | Parcial | Cierre 17; `docs/rotacion-de-credenciales.md` |
| Acceso a staging con Zero Trust | **Bloqueado**: términos y cargos sin aceptar por el titular | Estado vigente de `docs/cierres-2026-11.md` |
| Ningún mensaje de error interno devuelto al cliente; logs sin PII | Hecho como regla de código | `AGENTS.md`, `docs/observabilidad.md`; revisión de lanzamiento pendiente |
| Dependencias: `glob` y `minimatch` (avisos moderados, sólo desarrollo) | Pendiente | `docs/traspaso-codex-2026-11-29.md` §3.8 |
| Revisión de seguridad independiente antes del lanzamiento abierto | Pendiente; responsable por asignar | Propuesta |
| Plan de respuesta a incidentes | Existe el runbook; sin simulacro | `docs/runbooks/incidente-de-seguridad.md` |

## 4. Respaldos y recuperación

Fuente única: `docs/backups.md` (estado de P-25: parcial).

| Elemento | Estado | Nota |
|---|---|---|
| Backups automáticos de Postgres (Supabase) | Pendiente de confirmar en consola | El plan del proyecto de producción es gratuito según `docs/traspaso-codex-2026-11-29.md`; **Bloqueado** por el titular y por la caída actual |
| Restauración aislada de Postgres | Hecho el 2026-11-05 en local | 58 tablas coincidentes por conteo y SHA-256; no es RTO completo |
| Copia independiente de R2 | **Bloqueado** (decisión de destino, retención y costo) | R2 no tiene versionado ni Object Lock confirmados; `lifecycle` no cuenta como backup |
| Script de copia cifrada (`scripts/respaldar-r2-cifrado.mjs`) | Escrito, sin validar | Se ejecutó la copia de 67 objetos cotejada en la transferencia a cuenta empresarial (`docs/cierres-2026-11.md`, cierre 27); el formato cifrado sigue sin restaurar |
| Recuperación local y a bucket aislado de R2 | Escritos, sin ejecutar | Credenciales limitadas a bucket de prueba; ninguna sin aprobación |
| Restauración conjunta de base y archivos | Pendiente | Hoy no hay instantánea común; hace falta ventana de escrituras controlada |
| RTO ≤ 2 h y RPO ≤ 24 h | **Propuestas no aceptadas ni medidas** | `docs/backups.md` |
| Procedimiento de rollback | Pendiente de actualizar | `docs/runbooks/rollback.md` describe Vercel; el despliegue actual es Worker de Cloudflare. Falta documentar y ensayar el equivalente (cierre 26) |

Regla: **no ejecutar `pnpm db:verify` sobre el proyecto `vibe` local sin respaldo**; borra la base local guardada (`docs/traspaso-codex-2026-11-29.md` §3.1).

## 5. Analítica con consentimiento

Principios (de la política publicada y del traspaso): sólo con consentimiento aceptado; sin identificadores ni URL con parámetros; sin contenido de perfiles; el usuario puede retirarla.

| Elemento | Estado | Fuente |
|---|---|---|
| Aviso de consentimiento al pie y retiro desde `/legal/cookies` | Hecho | `app/legal/cookies` |
| Cloudflare Web Analytics sólo si se acepta y está configurado | Hecho como diseño; configuración real no acreditada | `app/legal/privacidad`, `app/legal/cookies` |
| Web Vitals (LCP, INP, CLS) con consentimiento | Pendiente, trabajo de Codex nº 2; *listo* = prueba que demuestra cero peticiones sin permiso | `docs/traspaso-codex-2026-11-29.md` §3 |
| Registro de duración y causa de fallo de publicación y subidas | Pendiente, nº 3 | idem |
| Clics en lanzamientos | **Bloqueado**: el titular decide qué se guarda y por cuánto tiempo; si se aprueba, sólo totales diarios | idem, nº 10 |
| Objetivos de rendimiento (LCP ≤ 2,5 s, CLS ≤ 0,10, INP ≤ 200 ms) | Definidos, **sin medir** | `docs/presupuesto-rendimiento.md` |
| Carga: p95 de 1.427 ms frente a 1.000 ms con sólo seis GET | Hecho (medición local insuficiente); repetir con caché fría y caliente | traspaso §3.4 |

### Plan de medición del piloto (propuesta)

Todas las métricas se calculan sin identificar personas en la analítica. Las del producto salen de tablas propias con el consentimiento y la retención que apruebe el titular; si no se aprueban, se recogen por encuesta y observación.

| Pregunta | Señal | Fuente de datos |
|---|---|---|
| ¿El artista llega a publicar? | Perfiles publicados / cuentas creadas | Base (recuento agregado) |
| ¿Cuánto tarda? | Tiempo del registro a la primera publicación | Registro de publicación (pendiente nº 3) |
| ¿Dónde se atasca? | Etapa de fallo de publicación y subida | idem |
| ¿Se descubre a los artistas? | Visitas al perfil públicas y `/explorar` | Analítica con consentimiento |
| ¿Funciona en el teléfono? | Resultados de la matriz D1–D19 | Pruebas manuales |
| ¿Lo recomendarían? | Pregunta de cierre del piloto | Entrevista y encuesta |

Metas numéricas: **por definir por el titular**. El traspaso se refiere a "metas de la auditoría" que no están en los documentos leídos; no se inventan aquí.

## 6. Monitoreo y alertas

Fuente: `docs/observabilidad.md` y el cierre 23 (pendiente).

| Elemento | Estado | Nota |
|---|---|---|
| Logs JSON con `lib/log.ts`, sin PII | Hecho en código | `userId` es vinculable a cuenta: tratarlo como dato personal |
| `/api/health` (Supabase + R2, límite 3 s, `no-store`) | Hecho; el 30 de noviembre respondió 200 | No acredita login, subida ni publicación |
| Monitor de portada y health (`scripts/comprobar-disponibilidad.mjs`, workflow de GitHub) | Preparado, **desactivado** hasta configurar variables | `docs/runbooks/disponibilidad.md` |
| Recepción de logs en el Worker empresarial, retención efectiva | Pendiente | `observability.enabled` es configuración, no prueba |
| Alertas de errores sostenidos, disponibilidad y gasto | Pendiente; no habilitar planes nuevos | Cierre 23 |
| Responsable y suplente de guardia | **Por asignar** | `06-lanzamiento-y-soporte.md` |
| Fallo controlado y recuperación del propio monitor | Pendiente | Al final de las pruebas |
| Límite de gasto de proveedores | Pendiente; la cuota de reservas no es límite de gasto | `docs/observabilidad.md` |
| Generador de imágenes (Together AI) | Apagado sin `TOGETHER_IMAGE_MODEL`, presupuesto y límite | traspaso §5 |

## 7. Orden sugerido

1. Titular: recuperar la base de producción y confirmar la última migración (**Bloqueado**).
2. Respaldo previo; aplicar migraciones `0072` y `0073` **antes** del cliente (`docs/traspaso-codex-2026-11-29.md` §2).
3. Pruebas automáticas de `AGENTS.md` en CI, incluidas las suites que exigen Docker.
4. Matriz D1–D19 en staging.
5. Activar el monitor y confirmar recepción de un aviso.
6. Entonces, piloto.

## 8. Nota sobre la migración 0074

`0074_familias_de_roles.sql` (roles y familias) no está aplicada en ningún entorno. Incluirla en el paso 2 del orden sugerido, con respaldo previo, y no probar filtros por rol en staging hasta aplicarla.
