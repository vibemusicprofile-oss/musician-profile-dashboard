# 04 · Legal: inventario, vacíos y preguntas para un abogado peruano

Fecha: 2026-11-30. Nombre comercial **en revisión** ("Vibe" es provisional).

**Este documento no es asesoría legal ni aprobación profesional.** Organiza lo que el repositorio ya publica y lo que falta, para que un abogado y un contador peruanos lo revisen. No se inventa titular, RUC, domicilio ni contacto: donde falta, dice "sin definir".

Fuentes: `app/legal/**`, `lib/site.ts`, `docs/preparacion-legal-peru.md`, `docs/cierres-2026-11.md`, `docs/traspaso-codex-2026-11-29.md`.

## 1. Inventario de lo publicado

El centro legal está en `/legal` y muestra un aviso de "documentos en preparación" sobre todos los textos. La fecha común es `LEGAL_LAST_UPDATE` = 6 de noviembre de 2026 (`lib/site.ts`).

| Documento | Ruta | Qué dice, en resumen | Estado |
|---|---|---|---|
| Términos y Condiciones | `/legal/terminos` | Plataforma para músicos; cuenta con declaración 18+; el contenido sigue siendo del usuario con licencia limitada, no exclusiva y revocable para operar el servicio; la tienda es vitrina sin procesar pagos; conducta prohibida; retiro y terminación; "Vibe" nombre provisional sin marca registrada; ley de Perú | Borrador. No identifica titular |
| Política de Privacidad | `/legal/privacidad` | Datos de cuenta, perfil, actividad y técnicos; proveedores (Supabase, Cloudflare R2, Workers y Web Analytics, Together AI sólo con el generador de imágenes); sin venta de datos ni publicidad de terceros; recuperación local de subidas; menores pendientes | Borrador. Retención, bases legales y derechos "se detallarán" |
| Derechos de Autor | `/legal/copyright` | Qué se puede subir; herramientas (certificado con huella SHA-256, licencias PDF, créditos); reporte por correo; contranotificación; reincidentes; sociedades de gestión | Borrador. Ver discrepancia en §3 |
| Cookies y almacenamiento local | `/legal/cookies` | Tabla de claves (sesión de Supabase, tema, acento, idioma, borradores en IndexedDB 7 días, consentimiento); analítica sólo tras aceptar; retiro del permiso desde la página | Más completo; nombra a Cloudflare |
| Normas de Comunidad | `/legal/comunidad` | Seis reglas; consecuencias graduadas; reporte por correo | Borrador |

Implementado en código (no es decisión legal final):

- Registro con aceptación de Términos y Privacidad y declaración de 18 años o más. La base (`0071`) guarda versión de ambos textos, declaración y fecha en `private.legal_acceptances`, y rechaza crear perfiles sin esa constancia. La declaración no verifica edad. Cuentas anteriores a `0071` quedan exentas hasta una reaceptación (`docs/preparacion-legal-peru.md`).
- Exportación de datos y herramientas de eliminación en el panel; cierre de cuenta con congelación (`0034`) (`docs/cierres-2026-11.md`).
- Reportes, cola de moderación, suspensión y auditoría (`0040`–`0044`), con la salvedad de que "no se acreditan extremo a extremo".
- Consentimiento de analítica: sin permiso no se carga el script (`app/legal/cookies`).

El contacto que muestran los textos es una cuenta de correo **provisional del proyecto** (`LEGAL_CONTACT_EMAIL` en `lib/site.ts`), no un canal formal de privacidad ni de reclamos.

## 2. Vacíos (lo que no existe aún)

| Vacío | Evidencia |
|---|---|
| Titular y forma jurídica (persona natural o jurídica), RUC, domicilio | "No hay entidad formalizada ni dominio" (`docs/preparacion-legal-peru.md`) |
| Contacto formal para privacidad (ARCO) y reclamos | Textos: "la versión definitiva detallará" |
| Bases legales, finalidades por tratamiento, plazos de conservación | Privacidad §4 y §5 |
| Mapa de proveedores, países, contratos y salvaguardas | Preparación legal, "Mapa de datos/proveedores" |
| Inscripción de banco de datos y comunicación de flujo transfronterizo, si aplican | Preparación legal |
| Notificación de incidentes y gestión de seguridad (Reglamento 016-2024-JUS) | Preparación legal; runbook `docs/runbooks/incidente-de-seguridad.md` existe |
| Política de menores y edad mínima | Cerrado provisionalmente a 18+; decisión pendiente |
| Marca: búsqueda completa en Indecopi y viabilidad | Primera consulta del 2026-11-06 con antecedentes por evaluar; sin búsqueda completa, ni solicitud |
| Dominio | Ninguno elegido ni autorizado |
| Modelo de licencias y documentos PDF revisados por abogado | "Falta revisión profesional del modelo" |
| Tratamiento tributario de cualquier cobro de Vibe | No hay cobros aprobados |
| Reaceptación para cuentas anteriores a `0071` | Preparación legal |
| Retención de logs y de constancias | `docs/retencion-de-datos.md`; "política de retención aprobada" pendiente |
| Proveedor de correo de autenticación (SMTP) | "SMTP no acreditado" (`docs/cierres-2026-11.md`) |

## 3. Discrepancias verificadas entre documentos y textos publicados

1. **Copyright: certificados de autoría.** `app/legal/copyright/page.tsx` sigue titulando "Certificados de autoría con marcado de tiempo" y diciendo que sirven como "evidencia útil de que esa grabación estaba en tu poder en esa fecha". `docs/preparacion-legal-peru.md` (corrección de alcance, 2026-11-06) afirma que se retiraron las afirmaciones de "prueba de autoría" y posesión acreditada, porque la base recibe un hash declarado por el cliente y la hora de registro no es sello independiente. **El texto público no refleja esa corrección.** Esto es un asunto de redacción para revisar con el abogado; este documento no lo edita.
2. **Copyright: plazos.** Promete retirar o bloquear "con prontitud" y que se notificará al usuario, sin plazo ni responsable definidos. No prometer más hasta fijar el proceso real (`docs/runbooks/takedown-dmca.md`).
3. **Cookies y embeds.** La política menciona los reproductores de YouTube; no menciona TikTok. `lib/csp.ts` debe revisarse para confirmar qué hosts de TikTok se permiten. Verificar si el flujo carga recursos de TikTok y, si es así, si el texto debe nombrarlo. No comprobado aquí.
4. **Términos §4: "campañas de apoyo y metas de financiamiento".** El editor tiene un bloque de meta de producción. Definir con el abogado si es sólo informativo o puede entenderse como captación de fondos (ver preguntas).
5. **Fecha de actualización.** `LEGAL_LAST_UPDATE` es común a todos los textos; el traspaso del 29 de noviembre pide revisar si corresponde cambiarla tras los ajustes de cookies.

## 4. Preguntas para un abogado peruano

Numeradas para responderlas una a una. Contexto breve: plataforma web de perfiles de músicos con contenido subido por usuarios, vitrina de servicios y productos con enlaces externos (sin procesar pagos), registro sólo para mayores de 18 declarado por el usuario, proveedores extranjeros (Supabase, Cloudflare, Together AI).

**Titular y formalización**

1. ¿Conviene arrancar como persona natural con RUC o constituir una persona jurídica (EIRL, SAC u otra), dado que habrá contenido de terceros y posible responsabilidad? ¿Qué cambia en responsabilidad patrimonial?
2. ¿Qué actividad económica y régimen tributario corresponden a una vitrina sin cobros frente a un modelo con suscripción o comisión? (Pregunta también para el contador.)

**Datos personales (Ley 29733 y Reglamento 016-2024-JUS)**

3. ¿Qué bancos de datos hay que inscribir y cuándo? ¿Aplica comunicar flujo transfronterizo a Supabase, Cloudflare y Together AI?
4. ¿Qué base de legitimación corresponde a cada finalidad (cuenta, perfil público, analítica opcional, seguridad, reclamos)? ¿Basta el consentimiento por aceptación de documentos?
5. ¿Qué plazos de conservación y qué redacción de derechos ARCO son adecuados? ¿Qué contacto y qué plazo de respuesta deben figurar?
6. ¿Qué debe decir la política sobre copias de respaldo tras una solicitud de eliminación?
7. ¿Qué contratos o cláusulas con proveedores exige el Reglamento y cuáles ya trae cada proveedor?
8. ¿Cuál es el protocolo exigible de notificación de incidentes y a quién?

**Menores**

9. ¿Es suficiente la declaración de 18+ como control provisional? ¿Qué verificación razonable se espera? Si más adelante se admiten 14–17 o menores de 14, ¿qué flujo mínimo de consentimiento y qué funciones restringir?

**Contenido de usuarios y derechos de autor (D. Leg. 822)**

10. ¿Qué posición de responsabilidad tiene Vibe como intermediario que aloja contenido? ¿Qué procedimiento de notificación y retiro es el adecuado en Perú y qué plazos debe ofrecerse?
11. ¿Cómo redactar sobre la huella SHA-256 y la hora de registro sin sugerir prueba de autoría? ¿Mantener esa función visible?
12. ¿Qué cláusula de licencia del contenido es proporcionada (alojar, transformar técnicamente, mostrar) y qué hacer con el contenido de coautores o intérpretes?
13. ¿Qué modelo de licencia PDF emitido por los artistas es aceptable y con qué advertencias, sabiendo que Vibe no verifica derechos?
14. ¿Debe Vibe interactuar con sociedades de gestión colectiva (APDAYC y otras) por ofrecer reproducción de canciones?

**Comercio y consumidor**

15. Con tienda como vitrina sin pagos, ¿qué obligaciones de información al consumidor (Código de Protección y Defensa del Consumidor) recaen en Vibe frente al artista?
16. ¿Cómo tratar el bloque de meta de producción y las campañas de apoyo: aviso, límites, riesgo de captación de fondos?
17. Si algún día hay cobros en la plataforma: ¿qué comprobantes, retenciones y obligaciones frente a la SUNAT?

**Marca, dominio y redes**

18. Con los antecedentes de la consulta del 2026-11-06 (expedientes en clases 9, 41 y 42), ¿qué riesgo de conflicto hay para "Vibe" y qué clases conviene proteger? ¿Se justifica un nombre alternativo?
19. ¿Qué cuidado tener con publicidad de la marca antes de la solicitud o la concesión?
20. ¿Qué requisitos de publicidad, concursos o sorteos aplican a las redes de la marca?

**Tiendas de aplicaciones**

21. ¿Qué exigen Apple y Google al desarrollador (persona jurídica, domicilio, impuestos de aplicaciones) y qué cambia para un titular peruano?

## 5. Próximos pasos propuestos (sin ejecutar)

1. Titular + contador: decidir forma, RUC y régimen.
2. Titular + abogado: contestar las preguntas 1–9 antes del piloto; el resto antes del lanzamiento abierto.
3. Titular: aprobar un correo formal de privacidad y reclamos (requiere dominio).
4. Desarrollo, tras instrucción del titular: alinear `app/legal/copyright` con la corrección de alcance, y actualizar `LEGAL_LAST_UPDATE`, con pruebas de los gates de `AGENTS.md`.

## 6. Fuentes oficiales citadas por el repositorio

- Reglamento 016-2024-JUS, arts. 22 y 25 (menores) y texto oficial en gob.pe (`docs/preparacion-legal-peru.md`).
- Registro de bancos de datos y flujo transfronterizo: enlaces en el mismo documento.
- D. Leg. 822 (derechos de autor): enlaces en el mismo documento.
- Indecopi, "Busca tu marca" y análisis de viabilidad: enlaces en el mismo documento.

Los enlaces no se verificaron de nuevo en esta tarea; se citan tal como constan en el repositorio.
