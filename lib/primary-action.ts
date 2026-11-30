import type { Block, HeroData, PrimaryAction } from "@/lib/blocks"
import type { CatalogService } from "@/lib/catalog"
import { resolveContactChannel } from "@/lib/contact-url"
import { listReleases } from "@/lib/recordings"
import { safeUrlOrNull } from "@/lib/safe-url"

// Botón principal del perfil público, elegido por el artista según su objetivo.

export type ResolvedPrimaryAction =
  | { action: "listen"; track: { url: string; title: string; cover?: string } }
  | { action: "availability" | "class"; href: string; external: boolean }

/**
 * Devuelve a dónde lleva el botón, o null si no hay destino. Es preferible no
 * mostrarlo a que un visitante lo toque y no pase nada.
 */
export function resolvePrimaryAction(
  username: string, blocks: Block[], services: CatalogService[],
): ResolvedPrimaryAction | null {
  const hero = blocks.find(block => block.type === "hero")?.data as HeroData | undefined
  const action: PrimaryAction | undefined = hero?.primaryAction
  if (!hero || !action) return null

  if (action === "listen") {
    const releases = listReleases(blocks)
    const release = releases.find(item => item.kind === "single") ?? releases[0]
    const track = release?.tracks.find(item => item.audioUrl)
    return release && track?.audioUrl
      ? { action, track: { url: track.audioUrl, title: track.title, cover: release.cover } } : null
  }

  // Una clase con su propio enlace de reserva es el destino más directo.
  const booking = action === "class"
    ? services.filter(service => service.isActive && service.category === "clases")
      .map(service => safeUrlOrNull(service.bookingUrl)).find(Boolean)
    : null
  if (booking) return { action, href: booking, external: true }

  const contact = hero.contactUrl ? resolveContactChannel(hero.contactUrl) : null
  const contactHref = contact ? safeUrlOrNull(contact.href) : null
  if (contactHref) return { action, href: contactHref, external: true }

  const offers = services.some(service => service.isActive && (action !== "class" || service.category === "clases"))
  return offers && username ? { action, href: `/${username}/tienda`, external: false } : null
}
