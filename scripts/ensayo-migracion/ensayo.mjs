// Ensayo LOCAL de la actualización de producción 0017 → 0074, con respaldo y
// restauración lógica. Usa sólo datos ficticios. Ver docs/ensayo-migracion-2026-11.md.
//
//   node scripts/ensayo-migracion/ensayo.mjs [--salida <carpeta>]
//   node scripts/ensayo-migracion/ensayo.mjs --limpiar vibe-ensayo-xxxxxx
//
// Crea una pila con id propio y puertos 546xx, más un Postgres sin red para
// restaurar. Al terminar (también si falla) elimina SÓLO esos recursos. No toca
// `vibe`, Bancary ni gnomos, no usa `db reset` ni `supabase stop`, no lee `.env`
// ni secretos y no se conecta a ningún servicio remoto.
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { closeSync, copyFileSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { prepararMigracionStaging } from "../preparar-migracion-staging.mjs"
import { crearDestino, diferencias, docker, eliminarEnsayo, exigirEnsayo, exigirId, fotografiarAjenos,
  limitarMemoria, consultar, psql, psqlEnParalelo, puertoLibre } from "./aislamiento.mjs"
import { columnasDe, compararDatos, compararEsquema, esquemaDe, huellaDeDatos, secuenciasDe } from "./huellas.mjs"
import { sqlDeRonda, SQL_CONCILIAR, SQL_MEDIA_VISIBLE } from "./sondas.mjs"

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = resolve(AQUI, "../..")
const CLI = join(RAIZ, "node_modules/supabase/dist/supabase.js")
const MIGRACIONES = join(RAIZ, "supabase/migrations")
const PUERTOS = { 54421: 54621, 54422: 54622, 54420: 54620, 54423: 54623, 54424: 54624 }
const ULTIMA_PRODUCCION = "0017", ULTIMA = "0074"
// Los mismos esquemas que scripts/respaldar-staging.ps1.
const ESQUEMAS_RESPALDO = ["public", "private", "auth", "storage", "supabase_migrations"]
const ESQUEMAS_COTEJO = ["public", "private", "auth", "supabase_migrations"]

const SQL_ROLES = `select count(*)||' perfiles '||encode(sha256(convert_to(string_agg(id||':'||musician_roles::text, ',' order by id), 'UTF8')), 'hex')
  from public.profiles;`

const argumento = nombre => { const i = process.argv.indexOf(nombre); return i < 0 ? null : process.argv[i + 1] }
const aMano = argumento("--limpiar")
if (aMano) {
  console.log(JSON.stringify(eliminarEnsayo(aMano), null, 2))
  process.exit(0)
}

const id = exigirId("vibe-ensayo-" + Date.now().toString(36).slice(-8))
const trabajo = mkdtempSync(join(tmpdir(), id + "-"))
const salida = argumento("--salida") ? resolve(argumento("--salida")) : join(trabajo, "evidencia")
mkdirSync(salida, { recursive: true })
const db = `supabase_db_${id}`
const informe = { id, inicio: new Date().toISOString(), origen: null, migraciones: [] }
const decir = texto => console.log(`[${new Date().toISOString().slice(11, 19)}] ${texto}`)
const sha = contenido => createHash("sha256").update(contenido).digest("hex")
const archivos = readdirSync(MIGRACIONES).filter(f => /^\d{4}_.+\.sql$/.test(f)).sort()
const pendientes = archivos.filter(f => f.slice(0, 4) > ULTIMA_PRODUCCION && f.slice(0, 4) <= ULTIMA)

function supabase(args) {
  const inicio = performance.now()
  const r = spawnSync(process.execPath, [CLI, ...args, "--workdir", trabajo], {
    cwd: trabajo, encoding: "utf8", timeout: 600_000, maxBuffer: 32 * 1024 * 1024,
    // Sin credenciales heredadas: este proceso no puede hablar con un proyecto remoto.
    env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(SUPABASE_|PG|DATABASE_URL|CLOUDFLARE_|R2_)/i.test(k))),
  })
  return { status: r.status, ms: Math.round(performance.now() - inicio), texto: `${r.stdout ?? ""}${r.stderr ?? ""}${r.error?.message ?? ""}` }
}

function prepararCopia() {
  mkdirSync(join(trabajo, "supabase/migrations"), { recursive: true })
  let config = readFileSync(join(RAIZ, "supabase/config.toml"), "utf8")
  if (!/^project_id = "vibe"$/m.test(config)) throw new Error("config.toml inesperado: no se reconoce el project_id")
  config = config.replace(/^project_id = "vibe"$/m, `project_id = "${id}"`)
  for (const [antes, despues] of Object.entries(PUERTOS)) config = config.replaceAll(antes, String(despues))
  // Sólo Postgres. Auth queda activo porque la CLI crea con él el esquema auth.
  for (const seccion of ["realtime", "studio", "local_smtp"]) {
    config = config.replace(new RegExp(`(\\[${seccion}\\]\\r?\\n(?:#.*\\r?\\n)*)enabled = true`), "$1enabled = false")
  }
  if (/\b544\d\d\b/.test(config.replace(/^\s*#.*$/gm, ""))) throw new Error("Quedó un puerto 544xx en la copia")
  writeFileSync(join(trabajo, "supabase/config.toml"), config)
  for (const f of archivos.filter(f => f.slice(0, 4) <= ULTIMA_PRODUCCION)) {
    copyFileSync(join(MIGRACIONES, f), join(trabajo, "supabase/migrations", f))
  }
}

function volcar(contenedor, nombre, programa, args) {
  exigirEnsayo(contenedor, id)
  const destino = join(salida, nombre)
  const fd = openSync(destino, "w")
  const inicio = performance.now()
  const r = spawnSync("docker", ["exec", contenedor, programa, "-h", "127.0.0.1", "-U", "supabase_admin", ...args],
    { stdio: ["ignore", fd, "pipe"], timeout: 180_000 })
  closeSync(fd)
  if (r.status !== 0) throw new Error(`${programa} falló: ${String(r.stderr).slice(0, 600)}`)
  return { archivo: nombre, bytes: statSync(destino).size, sha256: sha(readFileSync(destino)), ms: Math.round(performance.now() - inicio) }
}
const volcarBase = (contenedor, nombre, base = "postgres") => volcar(contenedor, nombre, "pg_dump",
  ["-d", base, "--format=plain", ...ESQUEMAS_RESPALDO.map(e => `--schema=${e}`)])

// pg_dump --schema no incluye extensiones: se leen del origen y se crean antes.
const SQL_EXTENSIONES = `select coalesce(string_agg(format('create extension if not exists %I with schema %I;', e.extname, n.nspname), ' '
  order by e.extname), '') from pg_extension e join pg_namespace n on n.oid = e.extnamespace where n.nspname in ('public','extensions');`
const extensionesDe = contenedor => "create schema if not exists extensions; grant all on schema extensions to postgres; grant usage on schema extensions to anon, authenticated, service_role; "
  + consultar(contenedor, SQL_EXTENSIONES)

function restaurar(destino, base, archivo, extensiones) {
  consultar(destino, `create database ${base} template template0 owner postgres;`)
  // El volcado trae CREATE SCHEMA public; una base nueva ya lo tiene.
  let sql = readFileSync(join(salida, archivo), "utf8")
  const publicoIncluido = /^CREATE SCHEMA public;$/m.test(sql)
  sql = sql.replace(/^CREATE SCHEMA public;$/m, "")
  if (extensiones) consultar(destino, extensiones, { base })
  const inicio = performance.now()
  const r = psql(destino, sql, { base, transaccion: true })
  return { base, ok: r.status === 0, ms: Math.round(performance.now() - inicio), publicoIncluido,
    error: r.status === 0 ? null : r.stderr.split("\n").find(l => /ERROR/.test(l))?.trim() ?? r.stderr.slice(0, 300) }
}

function ronda(contenedor, opciones) {
  const r = psql(contenedor, sqlDeRonda(), opciones)
  if (r.status !== 0) throw new Error(`La ronda de sondas no terminó: ${r.stderr.slice(0, 800)}`)
  return r.stdout.trim().split("\n").map(l => JSON.parse(l))
}

/** Cuerpo sin su BEGIN/COMMIT externo, para medir duración y bloqueos en una sola transacción. */
function cuerpoDe(archivo) {
  const sql = readFileSync(join(MIGRACIONES, archivo), "utf8")
  const abre = [...sql.matchAll(/^begin;\r?$/gim)], cierra = [...sql.matchAll(/^commit;\r?$/gim)]
  if (abre.length === 0 && cierra.length === 0) return { sql, explicita: false }
  if (abre.length !== 1 || cierra.length !== 1) throw new Error(`${archivo}: transacción externa ambigua`)
  return { sql: sql.replace(/^begin;\r?$/im, "").replace(/^commit;\r?$/im, ""), explicita: true }
}

function aplicarMidiendo(destino, base, archivo) {
  const { sql } = cuerpoDe(archivo)
  const r = psql(destino, `\\o /dev/null
begin;
select clock_timestamp() as ensayo_t0 \\gset
${sql}
\\o
select 'ENSAYO ' || json_build_object(
  'ms', round(extract(epoch from clock_timestamp() - :'ensayo_t0'::timestamptz) * 1000, 1),
  'bloqueos', (select coalesce(json_object_agg(tabla, modos), '{}') from (
    select format('%s.%s', n.nspname, c.relname) tabla, json_agg(distinct l.mode) modos
    from pg_locks l join pg_class c on c.oid = l.relation join pg_namespace n on n.oid = c.relnamespace
    where l.pid = pg_backend_pid() and l.database = (select oid from pg_database where datname = current_database())
      and c.relkind = 'r' and n.nspname in ('public','auth') and l.mode in ('ShareLock','ShareRowExclusiveLock','ExclusiveLock','AccessExclusiveLock')
    group by 1) t));
insert into supabase_migrations.schema_migrations(version, name) values('${archivo.slice(0, 4)}', '${archivo.slice(5, -4)}');
commit;`, { base, usuario: "postgres" })
  if (r.status !== 0) return { ok: false, error: r.stderr.split("\n").find(l => /ERROR/.test(l))?.trim() ?? r.stderr.slice(0, 300) }
  const linea = r.stdout.split("\n").find(l => l.startsWith("ENSAYO "))
  return { ok: true, ...JSON.parse(linea.slice(7)) }
}

async function probarEspera(destino, base, archivo) {
  const { sql } = cuerpoDe(archivo)
  const lectura = ms => `begin; select count(*) from public.profiles; select pg_sleep(${ms / 1000}); commit;`
  const pausa = ms => new Promise(r => setTimeout(r, ms))
  // 1) Con lock_timeout: la migración se rinde y revierte completa.
  const larga1 = psqlEnParalelo(destino, lectura(6000), { base })
  await pausa(1500)
  const conLimite = await psqlEnParalelo(destino, `begin; set local lock_timeout='2s'; ${sql} rollback;`, { base, usuario: "postgres" })
  await larga1
  // 2) Sin lock_timeout: la migración espera y hace esperar a las lecturas que llegan después.
  const larga2 = psqlEnParalelo(destino, lectura(8000), { base })
  await pausa(1500)
  const sinLimite = psqlEnParalelo(destino, `begin; ${sql} rollback;`, { base, usuario: "postgres" })
  await pausa(1500)
  const visitante = await psqlEnParalelo(destino, "set statement_timeout='3s'; select count(*) from public.profiles;", { base })
  await larga2
  const espera = await sinLimite
  const error = r => r.stderr.split("\n").find(l => /ERROR/.test(l))?.trim() ?? null
  return {
    archivo,
    conLockTimeout2s: { ok: conLimite.status === 0, ms: conLimite.ms, error: error(conLimite) },
    sinLockTimeout: { ok: espera.status === 0, ms: espera.ms, error: error(espera) },
    lecturaPosterior: { ok: visitante.status === 0, ms: visitante.ms, error: error(visitante) },
  }
}

/** Aplica migraciones hasta `fin` y para en la primera que falle. */
function aplicarHasta(destino, base, desde, fin) {
  for (const f of pendientes.filter(f => f.slice(0, 4) >= desde && f.slice(0, 4) <= fin)) {
    const r = aplicarMidiendo(destino, base, f)
    if (!r.ok) return { detenida: f.slice(0, 4), error: r.error }
  }
  return { detenida: null, error: null }
}

async function esperarDestino(destino) {
  for (let i = 0; i < 60; i++) {
    const r = psql(destino, "select 1 from pg_roles where rolname='authenticated';")
    // La imagen reinicia Postgres al terminar sus scripts: exigir dos respuestas separadas.
    if (r.status === 0 && r.stdout.trim() === "1") {
      await new Promise(f => setTimeout(f, 4000))
      if (psql(destino, "select 1;").status === 0) return
    }
    await new Promise(f => setTimeout(f, 2000))
  }
  throw new Error("El Postgres de destino no quedó listo")
}

async function ensayar() {
  decir(`Ensayo ${id}. Evidencia en ${salida}`)
  const commit = spawnSync("git", ["rev-parse", "HEAD"], { cwd: RAIZ, encoding: "utf8" }).stdout.trim()
  informe.origen = { commit, migraciones: archivos.length,
    sha256: sha(archivos.map(f => `${f}:${sha(readFileSync(join(MIGRACIONES, f)))}`).join("\n")) }
  if (pendientes.length !== 57) throw new Error(`Se esperaban 57 migraciones pendientes y hay ${pendientes.length}`)
  for (const p of Object.values(PUERTOS)) if (!(await puertoLibre(p))) throw new Error(`El puerto ${p} está ocupado; no se continúa`)

  // ── 1. Esquema de producción ──
  prepararCopia()
  decir("Levantando Postgres aislado y aplicando 0000→0017")
  const arranque = supabase(["db", "start"])
  writeFileSync(join(salida, "arranque.log"), arranque.texto)
  if (arranque.status !== 0) throw new Error("supabase db start falló; ver arranque.log")
  exigirEnsayo(db, id)
  limitarMemoria(db, id)
  informe.postgres = consultar(db, "show server_version;")
  informe.imagen = docker(["inspect", db, "--format", "{{.Config.Image}}"]).stdout.trim()
  const version = () => consultar(db, "select max(version)||' '||count(*) from supabase_migrations.schema_migrations;")
  if (version() !== "0017 18") throw new Error(`Se esperaba 0017 con 18 filas y hay ${version()}`)

  // ── 2. Datos ficticios, huellas y respaldo previo ──
  decir("Sembrando datos ficticios en 0017")
  consultar(db, readFileSync(join(AQUI, "semilla.sql"), "utf8"))
  const columnas0017 = columnasDe(db, ["public", "private"])
  // De auth sólo las cuentas: es lo que las migraciones pueden afectar.
  columnas0017["auth.users"] = columnasDe(db, ["auth"])["auth.users"]
  const datos0017 = huellaDeDatos(db, columnas0017)
  informe.datos0017 = datos0017
  const rondas = { [ULTIMA_PRODUCCION]: ronda(db) }
  if (compararDatos(datos0017, huellaDeDatos(db, columnas0017)).length) throw new Error("Las sondas cambiaron datos: no son fiables")
  decir("Respaldo lógico en 0017")
  const todas0017 = huellaDeDatos(db, columnasDe(db, ESQUEMAS_COTEJO))
  const esquema0017 = esquemaDe(db, ESQUEMAS_COTEJO)
  const secuencias0017 = secuenciasDe(db, ESQUEMAS_COTEJO)
  const extensiones0017 = extensionesDe(db)
  informe.roles0017 = consultar(db, SQL_ROLES)
  informe.respaldo0017 = volcarBase(db, "respaldo-0017.sql")
  informe.roles = volcar(db, "roles.sql", "pg_dumpall", ["-l", "postgres", "--roles-only", "--no-role-passwords"])

  // ── 3. 0018 → 0074 una a una con la CLI ──
  decir(`Aplicando ${pendientes.length} migraciones una a una`)
  for (const f of pendientes) {
    const v = f.slice(0, 4)
    copyFileSync(join(MIGRACIONES, f), join(trabajo, "supabase/migrations", f))
    const r = supabase(["migration", "up", "--local"])
    const fila = { version: v, archivo: f, ok: r.status === 0, cliMs: r.ms, transaccionExplicita: cuerpoDe(f).explicita }
    try { prepararMigracionStaging(v, f.slice(5, -4), readFileSync(join(MIGRACIONES, f), "utf8")); fila.aceptaPreparador = true }
    catch { fila.aceptaPreparador = false }
    informe.migraciones.push(fila)
    if (r.status !== 0 || !version().startsWith(`${v} `)) {
      fila.ok = false
      fila.error = r.texto.split("\n").find(l => /ERROR|failed/i.test(l)) ?? r.texto.slice(-400)
      writeFileSync(join(salida, `fallo-${v}.log`), r.texto)
      throw new Error(`Falló ${f}: ${fila.error}`)
    }
    fila.diferenciasDeDatos = compararDatos(datos0017, huellaDeDatos(db, columnas0017))
    rondas[v] = ronda(db)
    if (Number(v) % 10 === 0) decir(`${v} aplicada`)
  }
  informe.historial = version()
  informe.columnasNuevas = Object.entries(columnasDe(db, ["public"])).flatMap(([t, cols]) =>
    columnas0017[t] ? cols.filter(c => !columnas0017[t].includes(c)).map(c => `${t}.${c}`) : [`${t} (tabla nueva)`])

  // Para cada sonda, sólo las versiones donde cambia el resultado.
  informe.compatibilidad = rondas[ULTIMA_PRODUCCION].map((s, i) => {
    const cambios = []
    for (const v of [ULTIMA_PRODUCCION, ...pendientes.map(f => f.slice(0, 4))]) {
      const r = rondas[v][i].r
      if (cambios.at(-1)?.resultado !== r) cambios.push({ desde: v, resultado: r })
    }
    return { cliente: s.c === "A" ? "anterior" : "nuevo", sonda: s.n, cambios }
  })

  // ── 4. Comparación final ──
  const unaLinea = (sql, opciones) => JSON.parse(consultar(db, sql, opciones).split("\n").at(-1))
  informe.final = {
    diferenciasDeDatos: compararDatos(datos0017, huellaDeDatos(db, columnas0017)),
    media: {
      sinConciliar: unaLinea(SQL_MEDIA_VISIBLE, { usuario: "postgres" }),
      conConciliacionFicticia: unaLinea(`begin; ${SQL_CONCILIAR} ${SQL_MEDIA_VISIBLE} rollback;`, { usuario: "postgres" }),
    },
    derivados: unaLinea(`select json_build_object(
      'cuentas', (select count(*) from auth.users), 'estados_de_cuenta', (select count(*) from private.media_account_state),
      'archivos_inventariados', (select count(*) from public.media_assets),
      'archivos_con_ciclo', (select count(*) from private.media_lifecycle),
      'inventario_sin_ciclo', (select count(*) from public.media_assets a where not exists(select 1 from private.media_lifecycle l where l.key=a.key)),
      'referencias', (select count(*) from private.media_references),
      'referencias_sin_inventario', (select count(distinct key) from private.media_references r where not exists(select 1 from public.media_assets a where a.key=r.key)),
      'archivo_con_espacio_referenciado', (select exists(select 1 from private.media_references where key like '%espacio%')),
      'barra_inversa_normalizada', (select exists(select 1 from private.media_references r join public.profile_blocks b on b.id::text=r.source_id
         and r.source_table='profile_blocks' and b.block_type='legado' where r.key='images/1755000000001-avatar1.jpg')),
      'items_publicados', (select sum(jsonb_array_length(content->'items')) from public.profile_blocks where block_type='publicaciones'),
      'publicaciones_registradas', (select count(*) from public.profile_posts),
      'comentarios', (select count(*) from public.feed_post_comments),
      'comentarios_unidos', (select count(*) from public.feed_post_comments c where exists(select 1 from public.profile_posts p where p.post_key=c.post_id)),
      'comentarios_huerfanos_previos', (select count(*) from public.feed_post_comments where post_id like '9000000%'),
      'comentarios_de_item_sin_id', (select count(*) from public.feed_post_comments where split_part(post_id,':',2) !~ '^pub-'),
      'claves_de_recibo', (select count(*) from private.media_runtime_keys),
      'claves_de_pasarela', (select count(*) from private.anonymous_gateway_keys),
      'roles_de_plataforma', (select count(*) from private.platform_roles),
      'titulares_de_grupo_con_archivos', (select count(distinct owner_user_id) from public.profiles where profile_type='band'));`),
  }

  // ── 5. Respaldo final y restauración en otro clúster limpio ──
  decir("Respaldo lógico en 0074 y restauración en otro clúster")
  const todas0074 = huellaDeDatos(db, columnasDe(db, ESQUEMAS_COTEJO))
  const esquema0074 = esquemaDe(db, ESQUEMAS_COTEJO)
  const secuencias0074 = secuenciasDe(db, ESQUEMAS_COTEJO)
  const extensiones0074 = extensionesDe(db)
  informe.extensiones = { en0017: extensiones0017, en0074: extensiones0074 }
  informe.roles0074 = consultar(db, SQL_ROLES)
  informe.rolesGuardadosIguales = informe.roles0017 === informe.roles0074
  informe.respaldo0074 = volcarBase(db, "respaldo-0074.sql")
  const destino = crearDestino(id, informe.imagen)
  exigirEnsayo(destino, id)
  await esperarDestino(destino)
  const roles = psql(destino, readFileSync(join(salida, "roles.sql"), "utf8"), { detener: false })
  informe.rolesRestaurados = {
    yaExistian: (roles.stderr.match(/already exists/g) ?? []).length,
    otrosErrores: roles.stderr.split("\n").filter(l => /ERROR/.test(l) && !/already exists/.test(l)),
  }
  informe.restauracionSinExtensiones = restaurar(destino, "sin_extensiones", "respaldo-0074.sql", null)
  const cotejar = (base, columnas, datos, esquema, secuencias) => {
    const e = compararEsquema(esquema, esquemaDe(destino, ESQUEMAS_COTEJO, { base }))
    return { tablas: Object.keys(datos).length, filas: Object.values(datos).reduce((n, t) => n + t.filas, 0),
      diferenciasDeDatos: compararDatos(datos, huellaDeDatos(destino, columnas, { base })),
      objetosDeEsquema: esquema.length, faltan: e.faltan, sobran: e.sobran,
      secuenciasIguales: secuencias === secuenciasDe(destino, ESQUEMAS_COTEJO, { base }) }
  }
  const columnas0074 = columnasDe(db, ESQUEMAS_COTEJO)
  informe.restauracion0074 = restaurar(destino, "restaurada_0074", "respaldo-0074.sql", extensiones0074)
  if (informe.restauracion0074.ok) {
    informe.restauracion0074.cotejo = cotejar("restaurada_0074", columnas0074, todas0074, esquema0074, secuencias0074)
    const antes = rondas[ULTIMA], ahora = ronda(destino, { base: "restaurada_0074" })
    informe.restauracion0074.sondas = { total: antes.length,
      distintas: antes.flatMap((s, i) => s.r === ahora[i].r ? [] : [{ sonda: s.n, origen: s.r, restaurada: ahora[i].r }]) }
  }

  // ── 6. Restaurar 0017 y volver a avanzar, midiendo duración y bloqueos ──
  decir("Restaurando el respaldo de 0017 y avanzando con medición de bloqueos")
  informe.restauracion0017 = restaurar(destino, "restaurada_0017", "respaldo-0017.sql", extensiones0017)
  if (informe.restauracion0017.ok) {
    const columnasTodas0017 = Object.fromEntries(Object.entries(columnasDe(destino, ESQUEMAS_COTEJO, { base: "restaurada_0017" })))
    informe.restauracion0017.cotejo = cotejar("restaurada_0017", columnasTodas0017, todas0017, esquema0017, secuencias0017)
    // Copias para los casos adversos, antes de avanzar.
    for (const copia of ["adversa_huerfano", "adversa_pausa"]) consultar(destino, `create database ${copia} template restaurada_0017 owner postgres;`)
    for (const f of pendientes) {
      if (f.startsWith("0061")) informe.espera = await probarEspera(destino, "restaurada_0017", f)
      const r = aplicarMidiendo(destino, "restaurada_0017", f)
      Object.assign(informe.migraciones.find(m => m.archivo === f), { sqlMs: r.ms, bloqueos: r.bloqueos, errorMedicion: r.error })
      if (!r.ok) throw new Error(`La base restaurada no avanzó en ${f}: ${r.error}`)
    }
    const e = compararEsquema(esquema0074, esquemaDe(destino, ESQUEMAS_COTEJO, { base: "restaurada_0017" }))
    informe.avanceDesdeRespaldo = { faltan: e.faltan, sobran: e.sobran,
      diferenciasDeDatos: compararDatos(datos0017, huellaDeDatos(destino, columnas0017, { base: "restaurada_0017" })) }

    // ── 7. Casos adversos que los datos de arriba no contienen ──
    decir("Casos adversos")
    // a) Bloque de publicaciones cuyo perfil ya no existe. 0015 declaró la FK
    //    NOT VALID, así que pudo quedar alguno anterior a ella.
    consultar(destino, `set session_replication_role = replica;
      insert into public.profile_blocks(profile_id, block_type, position_index, content)
      values('00000000-0000-4000-8000-00000000dead','publicaciones',0,
        '{"items":[{"id":"pub-1","type":"image","url":"https://media.ensayo.invalid/images/x.jpg"}]}');`, { base: "adversa_huerfano" })
    const a = aplicarHasta(destino, "adversa_huerfano", "0018", ULTIMA)
    a.versionTrasElFallo = consultar(destino, "select max(version) from supabase_migrations.schema_migrations;", { base: "adversa_huerfano" })
    a.tablaCreada = consultar(destino, "select to_regclass('public.profile_posts') is not null;", { base: "adversa_huerfano" }) === "t"
    // b) Corte interrumpido entre 0026 y 0029: se elimina una cuenta cuyo archivo
    //    aparece en el perfil de otra.
    const antesDelBorrado = aplicarHasta(destino, "adversa_pausa", "0018", "0028")
    consultar(destino, `update public.profiles set avatar_url='https://media.ensayo.invalid/images/1755000000130-avatar130.jpg'
        where username='artista_131';
      delete from auth.users where email='artista130@ensayo.invalid';`, { base: "adversa_pausa" })
    const b = { previas: antesDelBorrado, ...aplicarHasta(destino, "adversa_pausa", "0029", ULTIMA) }
    informe.adversos = { bloqueSinPerfil: a, cuentaBorradaEntre0026y0029: b }
  }
}

const antes = fotografiarAjenos(id)
let codigo = 0
try {
  await ensayar()
} catch (error) {
  codigo = 1
  informe.error = error.message
  decir(`DETENIDO: ${error.message}`)
} finally {
  decir("Eliminando sólo los recursos de este ensayo")
  try {
    informe.limpieza = eliminarEnsayo(id)
    informe.ajenosCambiados = diferencias(antes, fotografiarAjenos(id))
    informe.ajenosComprobados = Object.fromEntries(Object.entries(antes).map(([k, v]) => [k, v.length]))
    if (informe.limpieza.queda.length || informe.ajenosCambiados.length) codigo = 1
  } catch (error) {
    codigo = 1
    informe.errorLimpieza = error.message
    decir(`Limpieza incompleta: ${error.message}. Ejecuta --limpiar ${id}`)
  }
  informe.fin = new Date().toISOString()
  writeFileSync(join(salida, "informe.json"), JSON.stringify(informe, null, 2))
  rmSync(join(trabajo, "supabase"), { recursive: true, force: true })
  decir(`Terminado con código ${codigo}. Informe: ${join(salida, "informe.json")}`)
}
process.exit(codigo)
