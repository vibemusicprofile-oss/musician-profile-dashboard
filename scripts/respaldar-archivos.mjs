// Baja el bucket de los artistas a una carpeta local. Sólo GET; nunca borra ni escribe
// en Cloudflare, y conserva en local lo que se haya borrado allá. Lo llama
// respaldar-produccion.ps1 desde la carpeta principal del repositorio.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join, resolve, sep } from "node:path"

const destino = resolve(process.argv[2] ?? "")
if (!process.argv[2]) throw new Error("Indica la carpeta de destino")
const base = "https://api.cloudflare.com/client/v4/accounts/5b647e532f3d4996206529d5595295f3/r2/buckets/vibe-artist-media/objects"
const salida = execFileSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "auth", "token", "--profile", "vibe", "--json"],
  { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
const token = JSON.parse(salida.slice(salida.indexOf("{"))).token
const pedir = async url => {
  const respuesta = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(120_000), headers: { Authorization: `Bearer ${token}` } })
  if (!respuesta.ok) throw new Error(`Cloudflare respondió ${respuesta.status}`)
  return respuesta
}

const objetos = []
for (let cursor = ""; ;) {
  const pagina = await (await pedir(`${base}?per_page=1000${cursor && `&cursor=${encodeURIComponent(cursor)}`}`)).json()
  objetos.push(...pagina.result)
  const siguiente = pagina.result_info?.cursor
  if (!siguiente || siguiente === cursor) break
  cursor = siguiente
}

const indice = join(destino, "indice.json")
const conocido = existsSync(indice) ? JSON.parse(readFileSync(indice, "utf8")) : {}
let bajados = 0
const cola = [...objetos]
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let objeto; (objeto = cola.shift());) {
    const ruta = resolve(destino, ...objeto.key.split("/"))
    // Una clave con `..` escribiría fuera de la copia.
    if (!ruta.startsWith(destino + sep)) throw new Error("Clave fuera de la carpeta de copia")
    if (conocido[objeto.key]?.etag === objeto.etag && existsSync(ruta)) continue
    const bytes = Buffer.from(await (await pedir(`${base}/${objeto.key.split("/").map(encodeURIComponent).join("/")}`)).arrayBuffer())
    if (bytes.length !== Number(objeto.size)) throw new Error("Un archivo llegó incompleto")
    mkdirSync(dirname(ruta), { recursive: true })
    writeFileSync(`${ruta}.parcial`, bytes)
    renameSync(`${ruta}.parcial`, ruta)
    conocido[objeto.key] = { etag: objeto.etag, bytes: bytes.length, tipo: objeto.http_metadata?.contentType, sha256: createHash("sha256").update(bytes).digest("hex") }
    bajados++
  }
}))
mkdirSync(destino, { recursive: true })
writeFileSync(indice, JSON.stringify(conocido, null, 1))
process.stdout.write(JSON.stringify({ enCloudflare: objetos.length, bajados, bytes: objetos.reduce((total, objeto) => total + Number(objeto.size), 0) }))
