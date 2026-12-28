# Ensayo de actualización 0017 → 0074 · 30 de noviembre de 2026

Ensayo **local y con datos ficticios**. No se tocó producción ni staging, ni se usaron
secretos o datos reales. **No autoriza el corte.** Cada resultado lleva una marca:

- **Verificado**: salió de un comando de este ensayo.
- **Leído**: se deduce del código citado, sin ejecutarlo.
- **Propuesto**: recomendación pendiente de decisión.
- **No ejecutado** o **bloqueado**: sigue sin acreditar.

## 1. Resultado

| Comprobación | Resultado verificado |
|---|---|
| 0018→0074, una a una con la CLI | 57 aplicadas, 0 fallos. Historial final: `0074`, 75 filas |
| Datos previos tras **cada** migración | 26 tablas y 3501 filas con la misma huella |
| Roles guardados (230 perfiles) | Misma huella en 0017 y en 0074 |
| Respaldo de 0074, restaurado en otro clúster | 75 tablas, 6451 filas, 1388 objetos de esquema y secuencias: 0 diferencias. Las 42 sondas dan lo mismo |
| Respaldo de 0017, restaurado en otro clúster | 53 tablas, 3601 filas, 1003 objetos y secuencias: 0 diferencias |
| Avance 0018→0074 desde ese respaldo de 0017 | Mismo esquema que la base principal y mismos datos previos |
| El respaldo sobre una base vacía, sin preparar nada | **Falla:** `schema "extensions" does not exist` |
| Dos situaciones adversas | **Detienen la actualización** en 0072 y en 0029 (sección 5) |

**Conclusión:** con los datos ficticios principales, la actualización conserva todo lo
anterior. El cliente anterior **no puede seguir activo** durante el corte ni después:
puede borrar archivos de R2 y fallar luego en la base (sección 4).

## 2. Cómo repetirlo

```powershell
node scripts/ensayo-migracion/ensayo.mjs --salida <carpeta-fuera-del-repo>
# Sólo si el proceso se interrumpe y no alcanza a limpiar:
node scripts/ensayo-migracion/ensayo.mjs --limpiar vibe-ensayo-<id>
```

Tarda unos 4 minutos. Necesita Docker, las dependencias instaladas y las imágenes
locales. El segundo clúster nunca descarga imágenes; la CLI sí podría hacerlo si le
falta alguna.

| Archivo | Función |
|---|---|
| `ensayo.mjs` | Recorrido completo, `informe.json` y limpieza |
| `aislamiento.mjs` | Límites de Docker y borrado por nombre y etiqueta exactos |
| `semilla.sql` | Datos ficticios |
| `huellas.mjs` | Conteos, SHA-256 y cotejo de esquema y permisos |
| `sondas.mjs` | 42 operaciones de los dos clientes, siempre revertidas |

**Aislamiento.** La pila usa una copia temporal, un `project_id` propio y el puerto
54622. El destino de la restauración no tiene red ni puertos. Cada contenedor tiene un
límite de 640 MB. No se usan `db:verify`, `db reset` ni `supabase stop`.

**Corridas:**

| Corrida | Alcance | Resultado |
|---|---|---|
| 1 | 0018→0073 | Código 1. Aplicó las 56 migraciones, pero el script confundió un error de SQL con una caída de psql. Se corrigió; la pila se eliminó |
| 2 · `mx2x41gl` | 0018→0074 | Código 0 |
| 3 · `mx2xwcin` | 0018→0074 | Código 0, con los mismos scripts |

Las corridas 2 y 3 coinciden en migraciones, compatibilidad, resultados finales, casos
adversos y bloqueos. Las huellas iniciales de 15 tablas cambian **entre corridas** porque
la semilla usa `now()` y UUID aleatorios. La comparación que cuenta es dentro de cada una.

- Base: commit `c7aa2c9` más `0074`, todavía sin versionar.
- SHA-256 de `0074`: `19798b1ba3fa1e3551d6b9d06ec954efae4020e023234173a84e7e03fec61ab6`.
- SHA-256 del conjunto de 75 migraciones: `a897f95284f4ccc344fe4e098b55b9fde8f830573d8a887c33b73004926fd5a1`.
- PostgreSQL 17.11, imagen `supabase/postgres:17.11.0.006`, CLI 2.122.1.

**Si 0074 cambia, hay que repetir el ensayo.**

Al terminar, los 23 contenedores, 304 volúmenes y 27 redes ajenos seguían igual. Se
compararon la identidad, el estado, el arranque y los reinicios de los contenedores, y
los nombres de los volúmenes y redes. No se abrió el contenido de los volúmenes. Ninguno
de los tres `supabase_db_vibe*` se montó y los tres siguen presentes.

## 3. Datos, huellas y 0074

La semilla tiene 201 cuentas, 200 perfiles y 30 grupos. Incluye casos difíciles: archivos
sin fila o sin tamaño, publicaciones sin id o con id repetido, comentarios huérfanos,
perfiles suspendidos, borradores y servicios heredados sin perfil. Es mayor que la
producción documentada (2 perfiles y 14 bloques), pero **no reproduce sus datos**.

Conteos y huellas de la corrida 3, **iguales antes y después** (primeros 16 caracteres):

| Tabla | Filas | SHA-256 |
|---|---:|---|
| `auth.users` | 201 | `9d3d3e5d34bb7c42` |
| `profiles` | 230 | `cd48e3c1c683af52` |
| `profile_blocks` | 623 | `f2bc2983f16d7e06` |
| `profile_private` | 200 | `c96681aa83422fcf` |
| `band_members` | 60 | `5eeba3c8f979fe6d` |
| `feed_comments` | 480 | `0dbc71c359255d9f` |
| `feed_post_comments` | 267 | `1965c2149e356f37` |
| `services` | 113 | `f161a73764956efa` |
| `products` | 200 | `775091a63b80b795` |
| `music_feed` | 120 | `abe2603dec6aacee` |
| `media_assets` | 472 | `1e5e24768c8d3e28` |

Las otras 15 tablas están en `informe.json`. La huella cubre las columnas que ya existían
en 0017. Las nuevas son una tabla, `profile_posts`, y seis columnas: `revision` (en
`products` y en `services`), `draft_revision`, `settings_revision`, `moderation_version`
y `withdrawn_at`.

**Que los datos se conserven no significa que todo siga visible:**

- Desde 0021, un visitante ve 196 productos en vez de 200, 108 servicios en vez de 113 y
  118 pistas en vez de 120. Es lo previsto para perfiles suspendidos
  (`0021_suspension_catalogo_y_feed.sql:8-15`). También se ocultan los **3 servicios
  heredados sin perfil**: confirma si en producción hay alguno.
- 240 de 267 comentarios quedan unidos a su publicación. De los otros 27, 15 ya eran
  huérfanos. Los otros **12 son de publicaciones sin id**: el cliente anterior usaba su
  posición en el feed (`5e184a1:lib/feed/publicPosts.ts:81`) y 0072 usa `publicacion-<n>`
  (`0072_identidad_publicaciones.sql:84`). No se borran, pero dejan de mostrarse.

### 0074 · familias de roles (verificado)

| Prueba | Resultado en 0074 |
|---|---|
| Roles ya guardados | Sin cambios: 230 perfiles, huella `9b417b70a2242d14…` antes y después |
| Guardar los 15 roles nuevos | Aceptado |
| Guardar `rol-inventado` | Rechazado: `23514`, `profiles_musician_roles_check` |
| Filtrar por `musicos` encuentra a un perfil `djs` | `true` |
| Filtrar por `djs` encuentra a un perfil `musicos` | `false`, como se esperaba |
| Filtrar por `familia-visual` encuentra a un perfil `xr-3d` | `true` |

0074 no falló ni se editó. **No ejecutado:** la pérdida de roles nuevos al guardar con el
cliente anterior, que advierte la propia migración (`0074_familias_de_roles.sql:8-11`).

## 4. Compatibilidad

«Anterior» es `5e184a1`, la rama `main` local. **No está acreditado que sea la versión
desplegada.** «Nuevo» son las llamadas SQL de `c7aa2c9`, más las pruebas de 0074; no se
probó la interfaz que está en desarrollo. Las sondas usan el rol y el `auth.uid()` de cada
usuario, pero no pasan por HTTP, PostgREST, GoTrue, el navegador ni R2.

### Qué rompe al cliente anterior

Los errores de base están **verificados**. El efecto sobre R2 está **leído**.

| Desde | Operación y error | Origen |
|---|---|---|
| **0022** | Subir: `42501` por la política de carpeta propia. Desde 0035, por falta de permiso | `0022_propiedad_namespace_media.sql:4-12`, `0035_…:9` · `5e184a1:app/api/upload-url/route.ts:126,135` |
| **0026** | **Quitar la fila de un archivo en uso:** `archivo_en_uso`. Desde 0035 falla siempre. **El código borra antes el objeto en R2**, ignora el error de la base y lo da por borrado | `0026_…:149-150`, `0035_…:9` · `5e184a1:app/api/delete-file/route.ts:93,96` |
| **0034** | **Eliminar la cuenta:** `cierre_no_iniciado`. **El código borra antes los objetos inventariados en R2**: la cuenta queda sin ellos, pero sigue existiendo | `0034_…:200-201,236` · `5e184a1:app/api/eliminar-cuenta/route.ts:55,67` |
| 0040 | Reportar sin cuenta: `42501` | `0040_…:3-4` · `5e184a1:lib/moderation.ts:70` |
| 0055 | Publicar dos veces sin recargar: `conflicto_de_version` (1 frente a 5). El catálogo aumenta la versión después de que el editor la guarda | `0055_…:23-25,31-42` · `5e184a1:components/profile-editor.tsx:713,741,770` |
| 0071 | Crear el perfil de una cuenta nueva: `aceptacion_legal_requerida` | `0071_…:64-68` · `5e184a1:lib/ensure-profile.ts:65` |
| 0072 | El comentario posterior a republicar se guarda, pero **el cliente nuevo no lo muestra** | `0072_…:255-263` · `5e184a1:lib/feed/publicPosts.ts:81` |

**Sólo en 0023**, los visitantes no pueden leer el catálogo ni el carrusel (`permission
denied for table profiles`); 0024 lo corrige. No te detengas entre ambas.

Las demás sondas del cliente anterior siguieron funcionando: borrador, comentar,
publicar una vez, catálogo, grupos, preguntas, créditos, configuración, exportación y
límite de frecuencia.

### Qué necesita el cliente nuevo

| Requisito | Evidencia |
|---|---|
| Todas las migraciones | El feed aparece en 0072; el directorio y los filtros, en 0073; los roles nuevos, en 0074. En 0017 fallan el editor, las subidas, el feed y el directorio |
| Clave de recibos | Sin ella: `PT503 medios_no_configurados` (`0031_…:39`). Con una clave ficticia se pudo reservar, finalizar y usar el archivo. Tras migrar hay 0 claves de medios, 0 de pasarela y 0 roles de plataforma |
| **Inventario de archivos** | Al terminar de migrar, sólo se autorizan **294 de 707** referencias: 266 no tienen fila y 147 no tienen tamaño (`0037_…:40-43`). Sin autorización, el cliente responde 404 (`app/api/media/[...key]/route.ts:39-41`). Con una conciliación ficticia y revertida: 706 de 707 |
| Conciliar borradores | Publicar uno del cliente anterior da `catalogo_borrador_desactualizado` (`0055_…:69-73`). Tras conciliarlo, se publica |
| Cierre de cuentas con archivos históricos | Se inicia, pero queda `bloqueado=true` (6 archivos en la sonda). Falta acreditar que ya no haya subidas antiguas en curso (`0034_…:203-210`) |

**No armes el inventario a partir de `media_references`.** La referencia que no se
autorizó es `video/1`: en los 40 bloques con TikTok, el normalizador tomó `…/video/1`
como un archivo propio (`0030_tipos_y_volatilidad_normalizador_media.sql:26-29`). Además,
`images/foto con espacio.jpg` no se detecta como archivo en uso. Parte de un LIST y un HEAD
de R2, y verifica el propietario.

Como producción tiene 0 filas documentadas en `media_assets`, **ningún archivo histórico
se autorizaría sin conciliarlo antes** (leído; no comprobado en remoto).

## 5. Fallos, duración y bloqueos

### Casos que detienen la actualización (verificado)

1. **Publicaciones de un perfil que ya no existe.** 0072 falla con
   `profile_posts_profile_id_fkey` y se revierte: el historial queda en 0071 y la tabla no
   se crea. La FK `NOT VALID` de 0015 permite que haya filas así, y la carga inicial no
   las filtra (`0015_relacion_bloques_perfiles.sql:25-30`,
   `0072_identidad_publicaciones.sql:176-187`). Antes del corte, esta consulta de sólo
   lectura debe dar 0 (**propuesta; no ejecutada en producción**):

   ```sql
   select count(*) from public.profile_blocks b
   where b.block_type = 'publicaciones' and b.profile_id is not null
     and not exists (select 1 from public.profiles p where p.id = b.profile_id);
   ```

   Si no da 0, no borres nada a mano: hace falta decidir y aplicar una corrección
   versionada **antes de 0072**. La guarda actual exige versiones consecutivas, así que una
   migración posterior a 0074 no resuelve este caso.
2. **Pausa entre 0026 y 0029.** Se hizo un borrado **administrativo** de una cuenta cuyo
   archivo usaba otro perfil. 0029 se detuvo con `referencia_previa_a_archivo_retirado`
   (`0029_reconciliar_referencias_normalizadas.sql:19-23`). Aplica ese tramo sin
   escrituras ni pausas.

### Tiempos y bloqueos

Los tiempos de SQL y los bloqueos se midieron en la base restaurada desde 0017, con cada
migración en una sola transacción. La lista registra los bloqueos fuertes vigentes justo
antes del COMMIT. **Son tiempos locales; no predicen los de producción.**

| Medida | Corrida 2 | Corrida 3 |
|---|---:|---:|
| SQL de las 57 migraciones | 1,3 s | 2,7 s |
| CLI completa, con su arranque | 71,9 s | 73,2 s |
| 0026, la más lenta | 491 ms | 807 ms |
| 0029 | 251 ms | 501 ms |

- **Bloquean lecturas y escrituras (`AccessExclusive`):** `profiles` en 0018, 0061 y 0074;
  el catálogo y el feed en 0021, 0023 y 0024; `products` y `services` en 0054; `auth.users`
  y `media_assets` en 0034. También afectan tablas 0020, 0022, 0035, 0040, 0041, 0049 y 0065.
- **Bloqueos fuertes en varias tablas:** 7 tablas en 0026 y 0029, 6 en 0031 y 21 en 0034.
- **Espera real en 0061 con una lectura larga abierta:** con `lock_timeout=2s`, la migración
  se canceló (2,5 s). Sin ese límite, esperó y terminó (6,8 s). Mientras tanto, **otra
  lectura superó su límite de 3 s y falló**. Usa `lock_timeout` y cierra el tráfico. Los
  tiempos incluyen `docker exec`. Sólo se probó en 0061.

### Herramienta para aplicar (bloqueado)

`scripts/preparar-migracion-staging.mjs:64-65` rechaza **12 de las 57** por no tener un
`BEGIN/COMMIT` explícito: **0018–0025, 0027, 0028, 0030 y 0056** (verificado sin conexión).
El script sólo está preparado para staging. Falta elegir y ensayar una herramienta para
producción que registre cada migración en su misma transacción. No edites esas
migraciones. `supabase db push` **no se ejecutó**: se usó `migration up --local`.

## 6. Respaldo y restauración

Se usaron los mismos esquemas y las mismas opciones principales que
`scripts/respaldar-staging.ps1`, pero en local y **sin cifrar**: `pg_dump` en texto para
`public`, `private`, `auth`, `storage` y `supabase_migrations`, y `pg_dumpall` para los
roles, sin contraseñas.

| Medida (corrida 3) | 0017 | 0074 |
|---|---:|---:|
| Tamaño | 1.387.610 bytes | 2.131.422 bytes |
| Generar el volcado | 0,4 s | 0,5 s |
| Importar el SQL | 1,4 s | 0,9 s |

**Los tiempos no son un RTO.** Las filas se cotejaron en `public`, `private`, `auth` y
`supabase_migrations`. El esquema incluye columnas, restricciones, índices, políticas,
triggers, funciones, propietarios y permisos. **El contenido de `storage` no se cotejó.**

Para poder restaurar:

1. **El volcado no crea extensiones** (0 `CREATE EXTENSION`). Crea antes el esquema
   `extensions` con `citext`, `pgcrypto`, `uuid-ossp` y `pg_stat_statements`. En 0074
   añade `fuzzystrmatch`. Guarda la lista junto con el respaldo.
2. **El volcado incluye `CREATE SCHEMA public`.** El ensayo retira esa línea porque la
   base nueva ya tiene ese esquema. No se probó sin retirarla.
3. La base nueva debe pertenecer a `postgres` para avanzar con ese rol.
4. El destino ya tenía 14 de los roles. No hubo otros errores al importarlos.

El destino fue una base creada desde `template0` en otro clúster. **No equivale a un
proyecto nuevo de Supabase**, que ya trae su propio `auth`. **No ejecutado:** restaurar
en un proyecto así, cifrar y descifrar el respaldo, e iniciar sesión o usar la aplicación
sobre la base restaurada.

## 7. Corte propuesto

Haz un **corte completo y con las escrituras cerradas**, sin dejar los dos clientes
activos. Apagar el Worker o Vercel no basta: las pestañas abiertas escriben directamente
en Supabase. Todo este plan está **propuesto, no ejecutado**.

**Antes: si falta algo, no empieces**

1. Confirmar en Supabase la última migración, justo antes del corte. El proyecto ya está
   reactivado y Codex leyó 0017 en el historial remoto; este ensayo no lo consultó.
2. Identificar el cliente desplegado y todos los dominios y despliegues activos.
3. Restaurar con éxito una copia **real** de la base y otra independiente de R2.
4. Repetir el ensayo sobre una copia autorizada y aislada de la base real. Confirmar que
   la consulta de la sección 5 dé 0 y que no haya un trigger `handle_new_user`
   desconocido en `auth.users`.
5. Preparar el inventario de R2 con LIST y HEAD, resolver propietarios y faltantes, y
   elegir la herramienta de migración.

**Durante la ventana**

1. Desactivar todas las versiones anteriores y sus rutas, incluidas las de borrar archivos
   y eliminar cuentas. Cerrar las escrituras a la base desde navegadores y tareas, con un
   mecanismo probado.
2. Esperar más de 5 minutos: las URL de subida anteriores duran 300 segundos. **Esa
   espera no demuestra por sí sola que no queden subidas en curso.** No registres esa
   evidencia en la base hasta tenerla.
3. Tomar el respaldo final de la base y R2, y verificarlo.
4. Aplicar 0018→0074 sin abrir el tráfico, una a una y con `lock_timeout`. Ante el primer
   error, detenerse. **No abrir en un estado intermedio**, sobre todo entre 0022 y 0035.
5. Instalar las claves de medios y de pasarela, asignar el primer `owner` y conciliar
   `media_assets` mediante un procedimiento revisado.
6. Publicar el cliente nuevo y probarlo sin público: acceso, perfiles, archivos, subida,
   publicación, comentarios, borradores y reportes. Para la eliminación de cuenta, usar
   sólo una cuenta de prueba.
7. Abrir el tráfico y observar los errores. Pedir que se recarguen las pestañas antiguas.

**Para volver atrás**

- **Antes de abrir:** mantener cerradas las escrituras. Restaurar 0017 en un destino limpio,
  comprobar que R2 coincida y sólo entonces volver al cliente compatible con 0017.
- **Después de abrir:** no volver a `5e184a1` sobre 0074. Cerrar el tráfico y corregir
  hacia adelante, o usar una versión probada con 0074. Restaurar 0017 **perdería las
  escrituras nuevas**, así que exige una decisión explícita y un plan para recuperarlas.
- La regla de `docs/runbooks/rollback.md` de volver al cliente anterior tras una migración
  aditiva **no sirve para este salto**.

## 8. Lo que falta

| Estado | Pendiente |
|---|---|
| **Pendiente** | Datos reales de producción. El proyecto está reactivado: el 30 de noviembre, `/` y `/api/health` respondieron 200 desde fuera. Codex leyó 0017 en el historial; este ensayo no accedió a esa base |
| **Sin acreditar** | Los archivos de R2: copia, restauración, HEAD, borrado y coincidencia con la base. Aquí sólo hay URL y filas ficticias |
| **Sin acreditar** | La restauración real de producción y el servicio completo, con su RTO y RPO |
| **Bloqueado** | Herramienta atómica para las 12 migraciones y forma de cerrar las escrituras directas |
| **No ejecutado** | HTTP, PostgREST, GoTrue, navegador, subidas reales, `supabase db push`, ejecución remota, tráfico realista y versiones intermedias del cliente |
| **No ejecutado** | `pnpm qa`, `pnpm build`, `db:verify`, `test:db` y las suites e2e. `db:verify` estaba prohibido; las demás no formaban parte de este ensayo |
| **Pendiente de decisión** | Servicios sin perfil, comentarios de publicaciones sin id, borradores previos y archivos con nombres no estándar |

`informe.json` y los volcados ficticios están en una carpeta temporal de la sesión, fuera
del repositorio. No son un respaldo duradero. Para recuperar la evidencia, repite el ensayo.
