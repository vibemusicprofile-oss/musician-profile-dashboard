# Memo para el abogado — paquete legal de [[MARCA]]

> **BORRADOR — requiere revisión legal.** Nada de lo aquí escrito afirma cumplimiento. Base: rama `vimbral-revision-privada`, HEAD `40da603`, revisión de código al 2026-12-06. No es dictamen jurídico.

## 1. Alcance del paquete

Seis documentos (Términos, Privacidad, Cookies, Propiedad intelectual y retiro, Normas, Libro de Reclamaciones) con marcadores `[[...]]` y comentarios `<!-- ABOGADO -->`. Marcadores comunes: `[[TITULAR_RAZON_SOCIAL]]`, `[[RUC]]`, `[[DOMICILIO]]`, `[[CORREO_LEGAL]]`, `[[FECHA_VIGENCIA]]`, `[[MARCA]]` (hoy "Vibe Matiz", provisional; el correo actual en `lib/site.ts` es una cuenta Gmail del proyecto).

## 2. Preguntas abiertas para el abogado

1. **Edad:** ¿basta la autodeclaración 18+? ¿Cuándo y cómo se admitirían menores (arts. 22 y 25 del Reglamento, D.S. 016-2024-JUS)?
2. **Bases legales** por finalidad y forma de consentimiento (aceptación conjunta de Términos y Privacidad con una casilla, ¿es válida o deben separarse?).
3. **Banco de datos y ANPD:** cuántos bancos, inscripción, y comunicación de flujo transfronterizo (Supabase, Cloudflare, Together AI).
4. **Países y contratos de encargo** de cada proveedor; si queda algo en Vercel.
5. **DNI** opcional en datos legales: ¿proporcionalidad, o eliminarlo de la ruta de licencias?
6. **Retención:** constancias de aceptación que sobreviven al cierre de cuenta; inventario de archivos que sobrevive; reportes (incluye correo del denunciante); auditoría; respaldos. Plazos definitivos.
7. **Derechos de autor:** régimen de responsabilidad del intermediario, forma de licencia, derechos morales, retiro selectivo vs. suspensión del perfil entero, plazos de contranotificación, reincidencia.
8. **Libro de Reclamaciones:** ¿aplica a un servicio gratuito con vitrina? ¿Frente a quién?
9. **Consumo:** cláusulas de limitación de responsabilidad y cláusulas abusivas; información sobre vendedores externos.
10. **Cookies:** ¿se necesita consentimiento para funcionales/preferencias? ¿Cómo describir la analítica de Cloudflare?
11. **IA de imágenes:** titularidad del resultado, aviso al usuario, transferencia del prompt a Together AI, qué hacer si se activa.
12. **Cuentas de grupo:** el cierre de cuenta del creador elimina los perfiles de los que es `owner_user_id` (ver `eliminar_mi_cuenta_impl`). ¿Qué ocurre con los integrantes y su contenido?
13. **Cambios en Términos:** cómo acreditar la aceptación posterior, dado que el código solo registra la aceptación al alta.
14. **Marca:** resultado de búsqueda en INDECOPI para "Vibe/Vibe Matiz"; antecedentes clase 9/41/42 ya listados en `docs/preparacion-legal-peru.md`.

## 3. Decisiones que requieren al titular

Identidad y forma jurídica (persona natural o jurídica), RUC y domicilio; nombre/marca y dominio; correo legal institucional; edad mínima; activar o no la IA de imágenes y presupuesto; cobrar o no (comisiones, pagos) — hoy no; plazos de retención y ventana de contranotificación; canal y SLA de derechos ARCO y de reclamos; responsable de moderación; política de reincidencia; región de los proveedores; copia independiente de R2.

## 4. Riesgos señalados

- Textos publicados que hoy **contradicen el código** (sección 7).
- Constancias y exportaciones se describen con cautela; la copia de datos **no** cubre binarios ni todas las interacciones.
- Migraciones de moderación avanzada (0044–0048) y exportación están marcadas en sus cabeceras como "preparadas / sin aplicar" o "pendientes de pruebas": verificar si están aplicadas en producción antes de prometer solicitud de revisión y avisos (`docs/estado-desplegado.md` figura abierto y desactualizado).
- No hay notificación automática por correo de decisiones (`docs/runbooks/moderacion.md`).
- Sin poda automática de reportes/auditoría; sin respaldos confirmados (`docs/backups.md`).
- Aceptación legal exenta para cuentas anteriores a 0071.
- Reportes anónimos: se guarda el correo opcional; el identificador de red se transforma en huella HMAC.
- Datos personales en contenido público (ubicación, canal de contacto) son decisión del usuario.

## 5. Lo que depende y lo que no depende del responsable (titular)

**Depende del titular (no puede cerrarse desde el código):** identidad, RUC, domicilio, correo; inscripción de banco de datos y flujo transfronterizo; contratos con proveedores; plazos de retención; plazos y SLA de reclamos, ARCO, contranotificación; decisión de edad; Libro de Reclamaciones; registro de marca; configuración de variables (token analítica, claves de IA, retención de logs, backups); designar moderadores.

**No depende del titular (ya resuelto o resoluble por desarrollo):** cookie/almacenamiento descrito con exactitud; consentimiento de analítica fail-closed; casilla 18+ con constancia; exportación y cierre de cuenta; formulario de reportes; tabla de cookies y claves reales; formulario del Libro de Reclamaciones (si el titular decide); corrección de los textos visibles de la app para igualarlos con este paquete.

## 6. Correspondencia texto ↔ código

| Afirmación en el paquete | Respaldo |
|---|---|
| Registro con correo y contraseña; sin login social | `app/login/page.tsx` (`signUp`, `signInWithPassword`) |
| Casilla 18+ y aceptación; guarda versiones y fecha | `lib/legal-acceptance.ts`; `supabase/migrations/0071_aceptacion_legal_y_edad.sql` (`private.legal_acceptances`) |
| La declaración no verifica edad; cuentas previas exentas | cabecera de `0071`; `docs/preparacion-legal-peru.md` |
| Constancia sobrevive al cierre | `0071` (sin FK a `auth.users`; comentario de cabecera) |
| Datos legales (nombre, DNI) en espacio privado | `lib/legal-settings.ts`; `0003_profile_private.sql` |
| Tablas de actividad: comentarios (500 car.), preguntas | `0000_baseline.sql` (`feed_comments`, `feed_post_comments`, `profile_questions`) |
| Huella SHA-256 y constancia con aviso de límites | `lib/audio-hash.ts`; `lib/generate-authorship-certificate-pdf.ts` (texto de la constancia); `author_certificates` en `0000_baseline.sql` |
| Licencias guardan organizador, fechas, DNI | `licenses` en `0000_baseline.sql`; `lib/generate-license-pdf.ts` |
| Límites de subida 5/100/200 MB y tipos | `lib/upload-validation.ts` |
| Vitrina sin pagos; pagos del bloque de apoyo deshabilitados | `components/blocks/crowdfunding-block.tsx` (`crowdfunding_payments_disabled`); `lib/store-contact.ts`; `donations` sin uso en `app/ components/ lib/` |
| Embeds permitidos y miniaturas | `lib/csp.ts` (`frame-src`, `img-src`); `lib/oembed.ts`; `app/api/oembed/route.ts` |
| IA apagada por defecto, 503 sin configuración, solo prompt a Together AI, 10/h | `app/api/generate-image/route.ts`; `components/profile-editor.tsx` (`generarBannerConIA`); `docs/acciones-pendientes.md` |
| Reportes con o sin cuenta, motivos, declaración jurada, correo opcional | `lib/report-schema.ts`; `app/api/reportes/route.ts`; `lib/anonymous-report.ts`; `0008`, `0040`; `components/report-dialog.tsx` |
| IP convertida en HMAC, no guardada | `lib/anonymous-rate-limit.ts` |
| Moderación: cola, notas, suspensión, historial, sin autorrevisión | `0041_operacion_moderacion.sql`; `docs/runbooks/moderacion.md`; `app/admin/reportes/` |
| Solicitud de revisión y respuesta | `0044`, `0045`, `0048`, `0057`; `app/perfil/moderacion/page.tsx` |
| Sin notificación automática por correo | `docs/runbooks/moderacion.md` ("Límites del proceso") |
| Suspensión oculta perfil completo | `0008` (`is_suspended`), `0021`; `docs/runbooks/takedown-dmca.md` |
| Bloqueo de perfiles | `lib/moderation.ts` (`bloquearPerfil`); `user_blocks` en `0008` |
| Exportación JSON y su alcance limitado | `lib/moderation.ts` (`exportarMisDatos`); `components/zona-datos-personales.tsx`; campo `pendientes` en `0067` |
| Cierre de cuenta por etapas, borra perfil y auth.users | `app/api/eliminar-cuenta/route.ts`; `lib/account-media.ts`; `0034`; `0013` (`eliminar_mi_cuenta_impl`) |
| Inventario mínimo sobrevive al cierre | `0034` ("identidad mínima del inventario sobrevive") |
| Retención 12 meses, sin poda aún | `docs/retencion-de-datos.md` (casillas pendientes) |
| Respaldos no confirmados | `docs/backups.md` |
| Proveedores: Supabase, R2, Workers, Together AI | `lib/supabase.ts`; `lib/r2.ts`; `wrangler.jsonc`; `app/api/generate-image/route.ts` |
| Analítica Cloudflare solo con aceptación, sin token no carga | `lib/consentimiento-cookies.ts`; `components/legal/analitica-cloudflare.tsx`; `components/legal/consentimiento-cookies.tsx` |
| Sesión en cookie `sb-*-auth-token` | `lib/supabase.ts` (comentario); `proxy.ts` |
| Claves de almacenamiento local | `lib/theme.ts`; `components/locale-provider.tsx` (`amplitude:locale`); `components/motion-script.tsx`; `lib/bands.ts`; `lib/upload-recovery.ts` (24 h, 100); `lib/local-draft.ts` (7 días) |
| Logs sin PII | `lib/log.ts` |
| Libro de Reclamaciones inexistente | búsqueda sin resultados en `app/`, `components/`, `lib/`, `supabase/` |

## 7. Discrepancias entre los textos actuales de la app y el código

1. **Cookies:** `app/legal/cookies/page.tsx` dice que la sesión de Supabase (`sb-*`) está en localStorage. El código usa `createBrowserClient` de `@supabase/ssr`, que la guarda en **cookies** y el `proxy.ts` las lee (`lib/supabase.ts`). Además la página dice "muy pocas cookies"; hay al menos la cookie de sesión.
2. **Cookies:** la tabla lista `locale`; la clave real es `amplitude:locale`. Faltan `vimbral-motion-paused` y `vibe:pending-uploads:v1` (esta se explica en Privacidad pero no en Cookies).
3. **Derechos de autor:** `app/legal/copyright/page.tsx` aún habla de "certificados de autoría" y "evidencia de que la grabación estaba en tu poder". El PDF actual lo desmiente expresamente (`generate-authorship-certificate-pdf.ts` líneas ~38 y ~121) y `docs/preparacion-legal-peru.md` dice que se retiraron esas afirmaciones. Hay que corregir la página.
4. **Derechos de autor:** promete notificar y "retirar con prontitud" el contenido señalado; el sistema solo suspende el perfil entero tras revisión humana, sin plazo y sin avisos automáticos.
5. **Derechos de autor / Términos:** hablan de "política de reincidentes"; no hay contador ni regla.
6. **Términos:** "tu contenido... licencia mundial" y "terminada al eliminar"; correcto en el diseño, pero los respaldos y el inventario mínimo siguen existiendo.
7. **Términos §4:** "campañas de apoyo y metas de financiamiento" se describen sin aclarar que los pagos están deshabilitados.
8. **Privacidad:** `/legal/privacidad` omite datos que el código sí trata (DNI opcional, licencias, reportes con correo, moderación, huellas de archivos). Dice "no vendemos datos", sin respaldo contrario en el código.
9. **Retención:** `docs/retencion-de-datos.md` afirma "cuenta eliminada: 0 días ... nada queda", y que con object versioning R2 los objetos son recuperables; pero `0071` conserva la constancia, `0034` conserva el inventario mínimo y `docs/backups.md` dice que R2 no tiene versionado confirmado. El documento de retención y el paquete deben alinearse.
10. **Propiedad de marca:** Términos afirmaba pendiente; correcto, se mantiene.
11. **Comunidad / Copyright:** dicen "revisamos todos los reportes"; no hay SLA ni garantía en el código.
12. **Centro legal:** no lista el Libro de Reclamaciones ni existe enlace a él (`app/legal/layout.tsx`).
13. **Fechas:** `LEGAL_LAST_UPDATE` y `LEGAL_VERSIONS` (2026-11-06 / 2026-11-09) no cambian con estos borradores; al publicar nuevas versiones hay que subirlas en `lib/legal-acceptance.ts`.
14. **Contacto:** el correo legal es un Gmail del proyecto (`lib/site.ts`); el runbook de takedown lo llama personal e institucional a la vez.

## 8. Qué NO se verificó

No se consultó la base desplegada ni qué migraciones están aplicadas; no se ejecutaron pruebas; no se comprobaron regiones de proveedores ni sus contratos; no se verificó la afirmación del proveedor sobre cookies de Cloudflare Web Analytics.
