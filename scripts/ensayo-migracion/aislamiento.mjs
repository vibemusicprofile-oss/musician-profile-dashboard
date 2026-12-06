// Aislamiento del ensayo. Todo recurso de Docker lleva el id del ensayo en el
// nombre y en la etiqueta `com.supabase.cli.project`. Nada se detiene ni se borra
// por patrón: cada nombre se comprueba antes. `supabase stop` no se usa, porque
// con la configuración equivocada podría alcanzar otra pila.
import { spawn, spawnSync } from "node:child_process"
import { createServer } from "node:net"

export const ETIQUETA = "com.supabase.cli.project"
const FORMATO_ID = /^vibe-ensayo-[a-z0-9]{6,12}$/
const MEMORIA = "640m"

export function exigirId(id) {
  if (!FORMATO_ID.test(id ?? "")) throw new Error("Id de ensayo inválido: se esperaba vibe-ensayo-<6 a 12 caracteres>")
  return id
}

export function docker(args, { permitirFallo = false, ...opciones } = {}) {
  const r = spawnSync("docker", args, { encoding: "utf8", timeout: 60_000, maxBuffer: 64 * 1024 * 1024, ...opciones })
  if (r.error) throw new Error(`Docker no respondió (${args[0]}): ${r.error.message}`)
  if (r.status !== 0 && !permitirFallo) throw new Error(`docker ${args[0]} falló: ${r.stderr.trim().slice(0, 600)}`)
  return r
}

const lineas = texto => texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean)

/** Estado de todo lo ajeno: identidad, arranque y reinicios. Sirve para probar que no cambió. */
export function fotografiarAjenos(id) {
  const ids = lineas(docker(["ps", "-aq", "--no-trunc"]).stdout)
  const contenedores = ids.length
    ? lineas(docker(["inspect", "--format",
        "{{.Name}}|{{.Id}}|{{.State.Status}}|{{.State.StartedAt}}|{{.RestartCount}}", ...ids]).stdout)
    : []
  const volumenes = lineas(docker(["volume", "ls", "--format", "{{.Name}}"]).stdout)
  const redes = lineas(docker(["network", "ls", "--format", "{{.Name}}"]).stdout)
  const ajeno = nombre => !nombre.includes(id)
  return {
    contenedores: contenedores.filter(ajeno).sort(),
    volumenes: volumenes.filter(ajeno).sort(),
    redes: redes.filter(ajeno).sort(),
  }
}

export function diferencias(antes, despues) {
  const salida = []
  for (const tipo of Object.keys(antes)) {
    for (const x of antes[tipo]) if (!despues[tipo].includes(x)) salida.push(`${tipo}: ya no está igual → ${x}`)
    for (const x of despues[tipo]) if (!antes[tipo].includes(x)) salida.push(`${tipo}: nuevo o cambiado → ${x}`)
  }
  return salida
}

export function puertoLibre(puerto) {
  return new Promise(resolve => {
    const s = createServer()
    s.once("error", () => resolve(false))
    s.listen(puerto, "127.0.0.1", () => s.close(() => resolve(true)))
  })
}

export function exigirEnsayo(nombre, id) {
  exigirId(id)
  const etiqueta = docker(["inspect", nombre, "--format", `{{index .Config.Labels "${ETIQUETA}"}}`]).stdout.trim()
  if (!nombre.includes(id) || etiqueta !== id) throw new Error(`El contenedor ${nombre} no pertenece al ensayo ${id}`)
}

export function limitarMemoria(nombre, id) {
  exigirEnsayo(nombre, id)
  docker(["update", "--memory", MEMORIA, "--memory-swap", MEMORIA, nombre])
}

/** Segundo clúster, sin red ni puertos: el destino limpio de la restauración. */
export function crearDestino(id, imagen) {
  exigirId(id)
  const nombre = `${id}-destino`
  docker(["run", "-d", "--pull", "never", "--name", nombre, "--label", `${ETIQUETA}=${id}`, "--network", "none",
    "--memory", MEMORIA, "--memory-swap", MEMORIA, "-e", "POSTGRES_PASSWORD=solo-ensayo-local", imagen])
  return nombre
}

const argumentosPsql = (contenedor, base, usuario, detener) => ["exec", "-i", contenedor, "psql", "-X", "-q", "-At",
  "-h", "127.0.0.1", "-U", usuario, "-d", base, "-v", `ON_ERROR_STOP=${detener ? 1 : 0}`]

/** Ejecuta SQL dentro del contenedor del ensayo. Nunca recibe una cadena de conexión. */
export function psql(contenedor, sql, { base = "postgres", usuario = "supabase_admin", detener = true, transaccion = false } = {}) {
  const args = [...argumentosPsql(contenedor, base, usuario, detener), ...(transaccion ? ["-1"] : [])]
  const r = spawnSync("docker", args, { input: sql, encoding: "utf8", timeout: 300_000, maxBuffer: 128 * 1024 * 1024 })
  // Con ON_ERROR_STOP, psql sale sin leer el resto de la entrada y Node informa EOF
  // o EPIPE. Es un fallo de SQL ya explicado en stderr; nunca se da por bueno.
  if (r.error && ["EOF", "EPIPE"].includes(r.error.code) && r.status) return r
  if (r.error) throw new Error(`psql no respondió: ${r.error.message}`)
  return r
}

export function consultar(contenedor, sql, opciones) {
  const r = psql(contenedor, sql, opciones)
  if (r.status !== 0) throw new Error(`SQL falló: ${r.stderr.trim().slice(0, 1500)}`)
  return r.stdout.trim()
}

/** Versión asíncrona, para sesiones que deben convivir (prueba de bloqueos). */
export function psqlEnParalelo(contenedor, sql, { base = "postgres", usuario = "supabase_admin" } = {}) {
  return new Promise((resolve, reject) => {
    const inicio = performance.now()
    const p = spawn("docker", argumentosPsql(contenedor, base, usuario, true))
    let stdout = "", stderr = ""
    p.stdout.on("data", d => { stdout += d })
    p.stderr.on("data", d => { stderr += d })
    p.on("error", reject)
    p.on("close", status => resolve({ status, stdout, stderr, ms: Math.round(performance.now() - inicio) }))
    p.stdin.end(sql)
  })
}

/** Borra sólo lo que lleva la etiqueta exacta Y el id en el nombre. */
export function eliminarEnsayo(id) {
  exigirId(id)
  const filtro = ["--filter", `label=${ETIQUETA}=${id}`]
  const contenedores = lineas(docker(["ps", "-a", ...filtro, "--format", "{{.Names}}"]).stdout)
  const volumenes = lineas(docker(["volume", "ls", ...filtro, "--format", "{{.Name}}"]).stdout)
  const redes = lineas(docker(["network", "ls", ...filtro, "--format", "{{.Name}}"]).stdout)
  for (const nombre of [...contenedores, ...volumenes, ...redes]) {
    if (!nombre.includes(id)) throw new Error(`Limpieza detenida: ${nombre} tiene la etiqueta pero no el id`)
  }
  // -v retira los volúmenes anónimos de estos contenedores, no los de nombre ajeno.
  for (const c of contenedores) docker(["rm", "-f", "-v", c])
  for (const v of volumenes) docker(["volume", "rm", v], { permitirFallo: true })
  for (const r of redes) docker(["network", "rm", r], { permitirFallo: true })
  const queda = [
    ...lineas(docker(["ps", "-a", "--format", "{{.Names}}"]).stdout),
    ...lineas(docker(["volume", "ls", "--format", "{{.Name}}"]).stdout),
    ...lineas(docker(["network", "ls", "--format", "{{.Name}}"]).stdout),
  ].filter(n => n.includes(id))
  return { contenedores, volumenes, redes, queda }
}
