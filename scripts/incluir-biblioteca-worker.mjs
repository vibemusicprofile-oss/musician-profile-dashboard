import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"

// La biblioteca se sirve como asset exacto /biblioteca con html_handling=none.
// Nunca se copian la redirección de la portada antigua ni su configuración.
const output = ".open-next/assets"
const source = "cloudflare/portada"
const endpoint = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
const local = endpoint.hostname === "127.0.0.1" || endpoint.hostname === "localhost"
if (endpoint.href !== endpoint.origin + "/" || (!local && !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(endpoint.origin))) {
  throw new Error("Origen de Supabase inválido para la biblioteca")
}
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""
function browserKey() {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true
  if (local && /^(fixture|test|clave-de-relleno)[\w-]*$/.test(key)) return true
  try {
    const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url"))
    // Un Supabase local firma con el emisor de demostración y sin `ref`. Sólo vale
    // contra localhost, y nunca una clave que no sea la anónima.
    const own = claims.ref === endpoint.hostname.split(".")[0] || (local && claims.iss === "supabase-demo")
    return key.split(".").length === 3 && claims.role === "anon" && own
  } catch { return false }
}
if (!browserKey()) throw new Error("Falta la clave pública del proyecto de la biblioteca")

const files = join(output, "biblioteca-assets")
await mkdir(files, { recursive: true })
const html = (await readFile(join(source, "biblioteca.html"), "utf8"))
  .replace('href="https://musician-profile-dashboard-iqu5.vercel.app/dashboard"', 'href="/dashboard"')
  .replace('href="/biblioteca.css"', 'href="/biblioteca-assets/biblioteca.css"')
  .replace('src="/biblioteca.js"', 'src="/biblioteca-assets/biblioteca.js"')
await writeFile(join(output, "biblioteca"), html)
for (const name of ["biblioteca.css", "biblioteca.js"]) {
  await copyFile(join(source, name), join(files, name))
}
await writeFile(join(files, "conexion.js"),
  `export const origin = ${JSON.stringify(endpoint.origin)};\nexport const publicKey = ${JSON.stringify(key)};\n`)
const headers = (await readFile(join(source, "_headers"), "utf8"))
  .replace("/*", "/biblioteca\n  Content-Type: text/html; charset=utf-8")
  .replace("https://yiexwdqgaqoqlfqihsfr.supabase.co", endpoint.origin)
const base = await readFile("public/_headers", "utf8")
await writeFile(join(output, "_headers"), base + "\n" + headers)
