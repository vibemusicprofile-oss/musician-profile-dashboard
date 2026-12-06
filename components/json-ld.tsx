import { serializeJsonLd } from "@/lib/structured-data"

/** Bloque de datos: el navegador no lo ejecuta, así que no necesita nonce. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />
}
