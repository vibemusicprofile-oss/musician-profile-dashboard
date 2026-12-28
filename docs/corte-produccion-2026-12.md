# Corte a producción 0017 → 0074 · estado del 6 de diciembre de 2026

Complementa [el informe del ensayo](ensayo-migracion-2026-11.md) §7 y el
[runbook de rollback](runbooks/rollback.md). **Nada de esto se ejecutó.**

## Qué se comprobó hoy

| Pieza | Estado | Cómo se comprobó |
|---|---|---|
| Código | Pila de PRs borrador #29 → #34, más #35 (lanzamiento) y #36 (Vibe Matiz) sobre #34 | `gh pr list` |
| `main` | **Cada commit en `main` publica producción en Vercel.** El último despliegue de producción es `5e184a1` (5 de septiembre) | API de despliegues de GitHub: entorno `Production`, creador `vercel[bot]` |
| Supabase | La cuenta de Vibe ve la organización «Vibe» (plan Free): «Vibe Music» activo y «Vibe Music Staging» pausado | Panel de Supabase, en el Chrome de Vibe |
| Cloudflare | La cuenta de Vibe tiene los Workers `vibe`, `vibe-staging` y `vibe-staging-media-maintenance`, y los buckets R2 `vibe-artist-media` y `vibe-static-assets`. Ningún dominio propio | Panel de Cloudflare, en el Chrome de Vibe |
| Vercel | **Sin acceso** desde la cuenta de Vibe: el proyecto que sirve producción pertenece a otra cuenta | Pantalla de acceso de Vercel |

## Por qué no se fusiona la pila todavía

Fusionar #29 a `main` haría que Vercel publicara un cliente que espera `0074` sobre una
base en `0017`. Según el ensayo, el cliente nuevo sobre la base vieja falla, y el cliente
viejo sobre la base nueva puede borrar objetos de R2 antes de que la base rechace el cambio.

## Lo que necesita el titular (en este orden)

1. **Control de Vercel.** Entrar con la cuenta dueña del proyecto y hacer una de estas dos:
   - transferir el proyecto al equipo de Vibe o invitar a `vibemusicprofile@gmail.com`; o
   - por lo menos, en *Settings → Git*, desconectar el repositorio o desactivar los
     despliegues de `main`.
   Si no se puede, existe una palanca desde el repositorio: un PR mínimo que agregue
   `vercel.json` con `{"git": {"deploymentEnabled": {"main": false}}}`. Vercel lee ese archivo
   del propio commit y deja de publicar `main`; la versión actual sigue sirviendo. Verificar
   después, en la API de despliegues de GitHub, que el merge **no** generó un despliegue de
   `Production`.
2. **Credenciales para la copia final**, cargadas por el titular en su gestor de secretos y
   nunca escritas en chats ni en el repositorio:
   - la cadena de conexión a la base de «Vibe Music» (`pg_dump`, puerto de sesión 5432);
   - un token R2 **de solo lectura** para `vibe-artist-media`, más la clave de cifrado de
     32 bytes (`docs/backups.md`, «Herramienta de copia cifrada preparada»).
3. **Ventana aprobada.** Fecha y hora con poco tráfico, y aviso a los artistas activos.

## Cómo cerrar las escrituras sin dejar dos clientes

Apagar Vercel no basta: las pestañas abiertas escriben directo en Supabase y R2. Las
escrituras se cierran en tres capas, en este orden:

1. **R2:** revocar en Cloudflare el token R2 que usa el despliegue de Vercel. Desde ese
   momento el cliente viejo no puede firmar subidas ni borrar objetos. Se puede hacer con la
   cuenta de Vibe.
2. **Base:** con el SQL Editor de Supabase, retirar temporalmente `insert/update/delete` de
   `anon` y `authenticated` en `public` y cerrar el alta en Auth. El script exacto, y su
   reverso, se ensayan primero en una copia restaurada, nunca directo en producción.
3. **Cliente viejo:** con control de Vercel, retirar el despliegue o redirigirlo a la página
   de mantenimiento. Sin ese control, las capas 1 y 2 lo dejan sin poder escribir.

Después: esperar más de 5 minutos (las URL de subida duran 300 s), tomar la copia final de
la base y de R2, verificarla, y seguir con §7 del ensayo («Durante la ventana», pasos 4 a 7).

## Antes de la ventana

- [ ] Reactivar «Vibe Music Staging» y restaurar ahí la copia real (no la de prueba).
- [ ] Repetir el ensayo 0017 → 0074 sobre esa copia con `scripts/ensayo-migracion/`.
- [ ] Ensayar el script de cierre de escrituras y su reverso sobre la misma copia.
- [ ] Generar el SQL con `scripts/preparar-migraciones-produccion.mjs` (#32) y revisarlo.
- [ ] Conciliar `0075` y `0076`, que ya se aplicaron sueltas en producción.
- [ ] Fusionar en orden #29 → #34, después #35 y #36, **sólo** con los despliegues de
      `main` ya desactivados.
- [ ] Construir y desplegar el Worker de producción desde Linux o CI: `cf:build` no corre
      en Windows.
