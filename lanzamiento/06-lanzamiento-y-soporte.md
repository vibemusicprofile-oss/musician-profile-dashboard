# 06 · Lanzamiento por fases, piloto, soporte y reversión

Fecha: 2026-11-30. Nombre comercial **en revisión** ("Vibe" provisional). Sin fechas calendario: cada fase avanza por criterios, no por fecha. Ninguna fase se da por cumplida sin la evidencia indicada (`AGENTS.md`: "nada se declara listo sin evidencia reproducible").

Fuentes: `docs/traspaso-codex-2026-11-29.md`, `docs/cierres-2026-11.md`, `docs/runbooks/`, `AGENTS.md`.

## 1. Fases y criterios de avance

| Fase | Objetivo | Criterio de avance (todos) | Quién decide | Estado |
|---|---|---|---|---|
| 0 · Base segura | Poder recuperar los datos antes de cambiarlos | Respaldo previo de la base y de R2; restauración comprobada en un entorno privado; salto de `0017` a `0074` ensayado con datos representativos | Titular + responsable técnico | Disponibilidad recuperada (`/` y `/api/health` en 200 el 30 de noviembre). **Pendientes** los respaldos reales y su restauración. El ensayo local con datos ficticios terminó sin diferencias de datos, pero **no autoriza el corte**. Ver riesgos y pasos en `docs/ensayo-migracion-2026-11.md` |
| 1 · Preparación técnica | Que el código desplegable sea el verificado | **Corte completo con las escrituras cerradas.** Se retiran todas las versiones anteriores, se respaldan la base y R2, se aplica `0018`→`0074` sin abrir el tráfico y sólo entonces se publica y prueba el cliente nuevo. El cliente anterior no puede seguir activo: no sube archivos desde `0022` y puede borrar archivos de R2 aunque después la base rechace el cambio. Pasos en `docs/ensayo-migracion-2026-11.md` §7; `pnpm qa`, `pnpm build`, `pnpm test:e2e`, `pnpm test:visual`, `pnpm test:db`, `pnpm test:e2e:auth` en verde en CI, incluidas las suites que exigen Docker; PR separados (traspaso §4) | Responsable técnico (por asignar) | Pendiente |
| 2 · Preparación operativa | Que se pueda operar | Monitor activado y un aviso recibido de prueba; responsable y suplente; restauración de base ensayada con tiempo medido; procedimiento de reversión del Worker documentado y ensayado | Titular + responsable técnico | Pendiente; ver `03-pruebas-seguridad-analitica.md` §4 y §6 |
| 3 · Preparación legal mínima | Que haya a quién reclamar y quién responde | Titular y forma definidos; contacto formal de privacidad y reclamos; respuestas del abogado a las preguntas 1–9 de `04-legal.md`; textos revisados | Titular + abogado + contador | Pendiente |
| 4 · Piloto cerrado | Aprender con 10 a 15 artistas adultos durante dos semanas | Ver §2 | Titular | No iniciada |
| 5 · Apertura gradual | Invitar por tandas | Criterios del cierre del piloto cumplidos; sin incidentes de seguridad abiertos; soporte capaz de responder dentro de lo prometido | Titular | No iniciada |
| 6 · Lanzamiento público | Registro abierto y redes | Fase 5 estable; `07-redes.md` autorizado; dominio y marca decididos; decisión sobre tiendas (`05-aso.md`) | Titular | No iniciada |

El registro hoy está cerrado en staging (Auth: "registro cerrado, confirmación obligatoria, anónimos desactivados", `docs/cierres-2026-11.md`). Abrirlo es un cambio de configuración que sólo hace el titular.

## 2. Piloto: 10 a 15 artistas, dos semanas

Alcance dado en el traspaso: "10 a 15 artistas adultos durante dos semanas, con las metas de la auditoría" (§5). Esas metas no están en los documentos leídos: **fijarlas con el titular antes de empezar**; no se inventan aquí.

### Condiciones de entrada

- Fase 0 a 3 completas. En especial: producción viva, correo de confirmación funcionando (cierre 21, hoy pendiente) y contacto de soporte definido.
- Participantes mayores de 18 (el registro lo exige por declaración; no la verifica).
- Aviso claro de que es una prueba, de que el nombre es provisional y de qué datos se guardan; consentimiento de uso de sus perfiles en las redes sólo si lo dan por escrito.

### Selección (propuesta)

| Criterio | Detalle |
|---|---|
| Mezcla de roles | Al menos 4 familias de las 5 (`lib/musician-roles.ts`), con prioridad a los segmentos A y B de `02-propuesta-y-modelo.md` |
| Ciudades | Lima primero, otras regiones si hay (por confirmar con el titular) |
| Dispositivos | Mezcla de iPhone y Android, incluidos modestos |
| Obra | Artistas con material propio con derechos claros; sin covers sin licencia |
| Cohorte | Máximo 15; un suplente por plaza |

### Durante las dos semanas

| Momento | Actividad |
|---|---|
| Antes del día 1 | Guion de la sesión de bienvenida; prueba de la matriz D1–D19 en dispositivos del equipo |
| Día 1 | Sesión de alta con observación (con consentimiento); grabar sólo con permiso |
| Días 2 a 7 | Uso libre; canal de soporte único; registro de problemas por categoría |
| Mitad | Revisión: ¿alguien bloqueado? ¿incidentes? |
| Días 8 a 13 | Uso libre; entrevistas cortas según el guion de UX Research (`01-especialidades.md`) |
| Día 14 | Encuesta de cierre y entrevista final |
| Después | Informe con hechos observados, decisiones y cambios; sin atribuir citas sin permiso |

### Señales de detención del piloto

- Pérdida de datos o publicación de contenido sin permiso.
- Cualquier incidente de seguridad (`docs/runbooks/incidente-de-seguridad.md`).
- Producción degradada de forma sostenida.
- Reclamo de derechos de autor que no se pueda atender según el procedimiento.

Si ocurre alguna: pausar nuevas altas, comunicar a los participantes, y aplicar §5.

### Salida del piloto

El titular decide con el informe. Para pasar a la fase 5 deben cumplirse las metas que él fije y no existir incidentes abiertos. No pasar por intuición.

## 3. Soporte

Hoy el único contacto es una **cuenta provisional del proyecto** que aparece en los textos legales (`lib/site.ts`). No hay dominio ni correo de marca (`04-legal.md`).

| Elemento | Propuesta |
|---|---|
| Canal único durante el piloto | Un grupo o chat con los participantes y el correo provisional; evitar tres canales |
| Categorías | Acceso y cuenta; subida y publicación; reproducción; búsqueda y descubrimiento; reclamos de derechos de autor; reportes de contenido; privacidad y eliminación; seguridad |
| Prioridad | P1 pérdida de datos, acceso indebido o contenido de menores: atender de inmediato y activar el runbook de incidentes; P2 no puede publicar; P3 el resto |
| Tiempos de respuesta objetivo | **Por decidir por el titular** según la capacidad real; no prometerlos en público antes |
| Reclamos de derechos de autor | `docs/runbooks/takedown-dmca.md` |
| Reportes de contenido y moderación | `docs/runbooks/moderacion.md` |
| Solicitudes de privacidad (acceso, rectificación, eliminación) | Herramientas del panel; procedimiento formal y plazos pendientes del abogado |
| Bitácora | Una hoja con fecha, categoría, dispositivo, causa y resolución; sin datos personales ni contenido de perfiles |
| Cierre del ciclo | Cada problema repetido se convierte en una prueba o en un cambio |

### Responsables (todos por asignar)

| Rol | Responsable | Suplente |
|---|---|---|
| Titular y decisiones | Por asignar | Por asignar |
| Responsable técnico y despliegue | Por asignar | Por asignar |
| Guardia de disponibilidad y alertas | Por asignar | Por asignar |
| Soporte al artista | Por asignar | Por asignar |
| Moderación y reclamos | Por asignar | Por asignar |
| Privacidad y solicitudes de datos | Por asignar | Por asignar |
| Comunicación y redes | Por asignar | Por asignar |
| Legal y contabilidad | Por asignar | Por asignar |

No se nombran personas ni se asumen horarios.

## 4. Orden obligatorio de despliegue

**Producción: corte completo, sin convivencia de versiones.** Primero se cierran las escrituras y se retiran todas las versiones anteriores. Luego se respaldan la base y R2, y se aplica `0018`→`0074` sin abrir el tráfico. Al final se publica y prueba el cliente nuevo, y recién entonces se abre. Los pasos y las condiciones para empezar están en `docs/ensayo-migracion-2026-11.md` §7.

El traspaso del 29 de noviembre dice que el cliente anterior funciona con el esquema nuevo. Eso sólo describe el paso de `0071` a `0073`. **No sirve para producción, que está en `0017`**: ese cliente puede borrar archivos de R2 antes de que la base rechace el cambio.

## 5. Reversión

| Situación | Acción | Evidencia |
|---|---|---|
| Falla antes de abrir el tráfico | Mantener cerradas las escrituras. Restaurar `0017` en un destino limpio, comprobar que coincida con R2 y sólo entonces volver al cliente compatible | `docs/ensayo-migracion-2026-11.md` §7; propuesto, sin ejecutar |
| Falla después de abrir | **No volver al cliente anterior sobre `0074`.** Cerrar el tráfico y corregir hacia adelante, o usar una versión probada con `0074`. Restaurar `0017` perdería lo escrito después del corte: exige una decisión explícita | `docs/ensayo-migracion-2026-11.md` §4 y §7 |
| Datos corruptos | Cerrar las escrituras y decidir con los respaldos de la base y R2. Nunca reactivar un cliente que no sea compatible con el esquema | `docs/runbooks/restaurar-base.md` y el ensayo §7 |
| Pérdida de archivos | Procedimiento de pérdida de archivos | `docs/runbooks/perdida-de-archivos.md`; sin copia independiente de R2 aprobada (`docs/backups.md`) |
| Incidente de seguridad | Contención y comunicación | `docs/runbooks/incidente-de-seguridad.md` |
| Piloto con señal de detención | Cerrar altas, avisar a participantes, investigar | §2 |

**Discrepancia verificada:** `docs/runbooks/rollback.md` describe "Promote to Production" en Vercel, pero Vibe se desplegó en Cloudflare Workers (cierre 19 y 20 de `docs/cierres-2026-11.md`). Hay que escribir y **ensayar** el procedimiento real de reversión del Worker (cierre 26, pendiente) antes de la fase 5. Este documento no lo inventa.

Reglas que se mantienen: no aplicar migraciones a mano en producción; respaldo antes de migrar; el rollback se ensaya al menos una vez y se registra su tiempo (`docs/runbooks/rollback.md`).

## 6. Comunicación durante el piloto

- Mensaje de inicio: qué es el piloto, quién ve qué, el nombre provisional, cómo pedir ayuda y cómo borrar la cuenta.
- Aviso de cambios importantes por el mismo canal único.
- Si se revierte o hay incidente: mensaje breve con hechos, sin culpar ni prometer plazos no confirmados.
- Nada se publica en redes sobre el piloto sin permiso escrito de cada artista mostrado (`07-redes.md`).

## 7. Bloqueos que hoy impiden avanzar

1. Faltan un respaldo real de producción (base y R2) y la prueba de que se puede restaurar (titular + responsable técnico).
2. Sin titular ni formalización, sin dominio, sin contacto formal (`04-legal.md`).
3. Términos y posibles cargos de Zero Trust sin aceptar (titular).
4. SMTP y remitente de autenticación sin acreditar.
5. Pruebas en dispositivos reales sin hacer.
6. Metas del piloto sin fijar.

## 8. Migración 0074 (familias de roles)

`supabase/migrations/0074_familias_de_roles.sql` **todavía no se aplicó en staging ni en producción**. El código ya muestra 23 roles en 5 familias (`lib/musician-roles.ts`), y `lib/musician-roles.test.ts` compara esa lista con la base. Sí se ensayó en una base local temporal. En producción va dentro del corte completo de la sección 4; sin ella, el check de roles de la base no conoce los roles nuevos. Está sin versionar al cierre de esta tarea.
