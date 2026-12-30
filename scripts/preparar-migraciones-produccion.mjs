// Genera SQL offline para revisión y ejecución posterior con psql.
// Lee únicamente migraciones rastreadas e inalteradas en el HEAD del worktree.
import { readdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { execFileSync } from "node:child_process"
import { prepararMigracionProduccion } from "./preparar-migracion-staging.mjs"

const FIRST = 18
// Subir al añadir una migración.
const LAST = 89
const TOTAL = LAST - FIRST + 1
const RANGE = `${String(FIRST).padStart(4, "0")}–${String(LAST).padStart(4, "0")}`
const scriptPath = fileURLToPath(import.meta.url)
const root = resolve(dirname(scriptPath), "..")
const migrationDir = join(root, "supabase", "migrations")

function controlledMigrations() {
  const tracked = execFileSync("git", ["ls-tree", "-r", "--name-only", "HEAD", "supabase/migrations"], {
    cwd: root, encoding: "utf8",
  }).trim().split(/\r?\n/).filter(Boolean)
  const expected = new Map()
  for (const path of tracked) {
    const match = /^supabase\/migrations\/(\d{4})_([a-z0-9_]+)\.sql$/.exec(path)
    if (match && Number(match[1]) >= FIRST && Number(match[1]) <= LAST) expected.set(match[1], { path, name: match[2] })
  }
  if (expected.size !== LAST - FIRST + 1) throw new Error(`HEAD no contiene exactamente las ${TOTAL} migraciones ${RANGE}`)

  const checkedIn = readdirSync(migrationDir).filter(file => /^\d{4}_[a-z0-9_]+\.sql$/.test(file) &&
    Number(file.slice(0, 4)) >= FIRST && Number(file.slice(0, 4)) <= LAST).sort()
  const expectedFiles = [...expected.values()].map(({ path }) => path.split("/").at(-1)).sort()
  if (checkedIn.length !== expectedFiles.length || checkedIn.some((file, index) => file !== expectedFiles[index])) {
    throw new Error(`Los archivos locales ${RANGE} no coinciden exactamente con el conjunto rastreado en HEAD`)
  }
  execFileSync("git", ["diff", "--quiet", "HEAD", "--", "supabase/migrations"], { cwd: root, stdio: "ignore" })

  return Array.from({ length: LAST - FIRST + 1 }, (_, offset) => {
    const version = String(FIRST + offset).padStart(4, "0")
    const item = expected.get(version)
    if (!item) throw new Error(`Falta la migración ${version} en HEAD`)
    // Leer desde el objeto git, no desde un archivo de trabajo potencialmente alterado.
    const sql = execFileSync("git", ["show", `HEAD:${item.path}`], { cwd: root, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 })
    return { version, name: item.name, sql }
  })
}

export function prepararLoteProduccion(migrations, desde = "0018") {
  if (migrations.length !== LAST - FIRST + 1) throw new Error(`Se requieren exactamente ${TOTAL} migraciones`)
  if (!/^\d{4}$/.test(desde) || Number(desde) < FIRST || Number(desde) > LAST) {
    throw new Error(`--desde debe ser una versión de ${RANGE}`)
  }
  let output = "\\set ON_ERROR_STOP on\n"
  for (let index = 0; index < migrations.length; index++) {
    const migration = migrations[index]
    const expectedVersion = String(FIRST + index).padStart(4, "0")
    if (migration.version !== expectedVersion) throw new Error(`Orden discontinuo: se esperaba ${expectedVersion}`)
    // Analiza todas las fuentes en cada corrida, incluso las anteriores al reinicio.
    const prepared = prepararMigracionProduccion(migration.version, migration.name, migration.sql)
    if (Number(migration.version) >= Number(desde)) {
      output += `\\echo Aplicando ${migration.version}_${migration.name}\n`
      output += prepared
    }
  }
  return output
}

function usage() {
  return `Uso: node scripts/preparar-migraciones-produccion.mjs [--desde NNNN] [--output archivo.sql]

Prepara, sin conexión ni credenciales, las migraciones controladas ${RANGE}.
Requiere que los SQL de migración locales coincidan con HEAD. Cada migración
tiene su propia transacción, lock_timeout de 5 segundos, lock asesor y guarda
que exige un historial sin duplicados ni huecos desde 0000 hasta la versión
anterior. Ante error, esa migración y su fila de historial se revierten;
psql se detiene. Tras una interrupción, --desde NNNN genera sólo esa versión
y las siguientes; las ${TOTAL} fuentes siguen validándose y el historial continuo
se vuelve a comprobar dentro de cada transacción.

Antes de aplicar en una copia aislada con psql, verifica por separado el UUID,
nombre y organización del proyecto, confirma que el historial termina en 0017,
que el respaldo de esa copia es restaurable y que no hay otro escritor de
migraciones. Conserva y revisa el SQL generado. Este lote incluye la migración
0029, que reconstruye el índice privado de referencias; no registra objetos en
media_assets, no decide su publicación y no autoriza lecturas históricas. La
decisión de publicación por obra y el smoke de denegación de medios siguen siendo
requisitos independientes. Ejemplo, sólo después de esas
verificaciones:
  node scripts/preparar-migraciones-produccion.mjs --desde 0018 --output .\\migraciones.sql
  psql "$env:VIBE_VERIFIED_COPY_DSN" -X -v ON_ERROR_STOP=1 -f .\\migraciones.sql

La herramienta nunca conecta, consulta destinos, realiza respaldos ni aplica SQL.`
}

if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  const args = process.argv.slice(2)
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(usage() + "\n")
  } else {
    let outputFile, desde = "0018", desdeDefinido = false
    for (let index = 0; index < args.length; index++) {
      if (args[index] === "--output" && !outputFile && args[index + 1]) {
        outputFile = resolve(args[++index])
      } else if (args[index] === "--desde" && !desdeDefinido && args[index + 1]) {
        desde = args[++index]
        desdeDefinido = true
      } else {
        throw new Error(usage())
      }
    }
    const sql = prepararLoteProduccion(controlledMigrations(), desde)
    if (outputFile) writeFileSync(outputFile, sql, { encoding: "utf8", flag: "wx" })
    else process.stdout.write(sql)
  }
}
