import { resolveContactChannel } from "@/lib/contact-url"
import { safeUrlOrNull } from "@/lib/safe-url"

export type StoreContact = { href: string; external: boolean }

/**
 * A dónde va quien se interesa por una oferta sin enlace propio: al contacto
 * que el artista publicó en su perfil o, si no hay uno seguro, a su perfil.
 * `hero` es el contenido crudo del bloque, así que se valida antes de usarlo.
 */
export function storeContact(username: string, hero: unknown): StoreContact {
  const raw = hero && typeof hero === "object" ? (hero as { contactUrl?: unknown }).contactUrl : null
  const resolved = typeof raw === "string" ? resolveContactChannel(raw) : null
  const href = resolved ? safeUrlOrNull(resolved.href) : null
  return href ? { href, external: true } : { href: username ? `/${encodeURIComponent(username)}` : "/", external: false }
}
