// Datos de identidad del sitio usados por las páginas legales y metadatos.
// ⚠️ Antes de lanzar al público: reemplaza LEGAL_CONTACT_EMAIL por un correo
// real que revises (notificaciones de derechos de autor, privacidad, soporte)
// y LEGAL_JURISDICTION si operas desde otro país.

// Nombre de marca visible. Única fuente: se cambia con `NEXT_PUBLIC_SITE_NAME`
// (variable del BUILD, porque Next la incrusta al compilar); vacía o ausente,
// vale el respaldo.
export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME?.trim() || "Vibe Matiz"

// URL canónica del sitio. Next.js la necesita para resolver a absolutas las
// rutas relativas de los metadatos (Open Graph, canonical, sitemap): las
// redes sociales rechazan las relativas.
//
// `NEXT_PUBLIC_SITE_URL` debe apuntar al dominio definitivo. Se declara en
// `wrangler.jsonc` (ver la sección `vars`).
//
// El respaldo intermedio desapareció con la migración: en Vercel existía
// `NEXT_PUBLIC_VERCEL_URL`, que la plataforma inyectaba sola con la URL
// efímera de cada despliegue. **Cloudflare Workers no tiene equivalente** —la
// URL de vista previa se arma con el id de la versión, que no se conoce en
// tiempo de build—, así que inventar un respaldo aquí sólo produciría
// metadatos con un dominio equivocado, que es peor que no tenerlos.
//
// Queda entonces: la variable, o localhost. Si falta en producción, las
// tarjetas sociales apuntarían a localhost, y por eso el smoke la verifica.
const ORIGEN_LOCAL = "http://localhost:3000"

/**
 * Deja el valor configurado en un origen sin barra final. Una barra de más en
 * la variable hacía que robots.txt anunciara `//sitemap.xml`, una dirección que
 * los buscadores no encuentran.
 *
 * Fuera de la máquina local se exige HTTPS. Un valor inservible cae a localhost,
 * que el smoke de despliegue detecta, en vez de publicar enlaces malformados.
 */
export function normalizarOrigen(valor: string | undefined): string {
  let url: URL
  try { url = new URL((valor ?? "").trim()) } catch { return ORIGEN_LOCAL }
  if (url.username || url.password) return ORIGEN_LOCAL
  const esLocal = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  if (url.protocol === "http:" && !esLocal) url.protocol = "https:"
  return url.protocol === "https:" || url.protocol === "http:" ? url.origin : ORIGEN_LOCAL
}

export const SITE_URL = normalizarOrigen(process.env.NEXT_PUBLIC_SITE_URL)
export const LEGAL_CONTACT_EMAIL = "vibemusicprofile@gmail.com"
export const LEGAL_LAST_UPDATE = "6 de noviembre de 2026"
export const LEGAL_JURISDICTION = "Perú";
