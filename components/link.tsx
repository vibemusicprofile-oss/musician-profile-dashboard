import NextLink from "next/link"
import type { ComponentProps } from "react"

/**
 * El enlace de Next sin precarga. Next pide por adelantado la página de cada enlace
 * que aparece en pantalla, y en Cloudflare cada pedido ejecuta el Worker: abrir
 * /musica generaba 24 páginas que casi nadie visita y agotaba el tiempo de
 * procesador del plan (error 1102). Ver docs/cloudflare.md, «Límite de procesador».
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />
}
