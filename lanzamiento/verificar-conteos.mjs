// Verifica el largo de los textos con límite de caracteres de los documentos
// de lanzamiento. Un campo se declara así en el Markdown:
//
//   ### Nombre del campo (máx 30)
//   ```
//   texto exacto
//   ```
//
// Uso:  node lanzamiento/verificar-conteos.mjs
// Cuenta puntos de código Unicode (no unidades UTF-16), como cuentan las tiendas.
// Sale con código 1 si algún campo excede su límite.
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const dir = dirname(fileURLToPath(import.meta.url))
const archivos = ["05-aso.md", "07-redes.md"]
const patron = /^### (.+?) \(máx (\d+)\)\s*\n```[^\n]*\n([\s\S]*?)\n```/gm
let excede = 0
let total = 0
for (const archivo of archivos) {
  const md = readFileSync(join(dir, archivo), "utf8").replace(/\r\n/g, "\n")
  for (const [, campo, max, texto] of md.matchAll(patron)) {
    const n = [...texto].length
    const ok = n <= Number(max)
    total++
    if (!ok) excede++
    console.log(`${ok ? "OK    " : "EXCEDE"} ${String(n).padStart(4)}/${String(max).padEnd(4)} ${archivo} · ${campo}`)
  }
}
console.log(`\n${total} campos revisados, ${excede} exceden.`)
process.exit(excede ? 1 : 0)
