import { readJsonObject } from "@/lib/request-json"
import { mediaKeyFromUrl } from "@/lib/media-url"
import { recordMetric } from "@/lib/metrics"
import { USERNAME_PATTERN } from "@/lib/username"

const respond = (status: number) => new Response(null, { status, headers: { "Cache-Control": "no-store" } })

/** Escuchas y visitas, sólo en total por día (0086). Siempre responde igual si la forma es válida. */
export async function POST(request: Request) {
  // Otra web no puede sumar escuchas desde el navegador de sus visitantes.
  const site = request.headers.get("sec-fetch-site")
  if (site && site !== "same-origin") return respond(403)
  const input = await readJsonObject(request, 3072)
  if (!input.ok) return respond(input.status)
  const { tipo, valor } = input.value
  if (typeof valor !== "string") return respond(400)
  if (tipo === "visita" && USERNAME_PATTERN.test(valor)) await recordMetric(request, "visita", valor)
  else if (tipo === "escucha" && valor.length <= 2048 && (/^https:\/\//.test(valor) || mediaKeyFromUrl(valor))) await recordMetric(request, "escucha", valor)
  else return respond(400)
  return respond(204)
}
