"use client"

import { useEffect, useRef, useState } from "react"
import { DISCOVERY_PROFILE_LIMIT, fetchDiscovery, type DiscoveryKind, type DiscoveryProfile } from "@/lib/feed/discovery"

type Page = { profiles: DiscoveryProfile[]; cursor?: string; more: boolean; loading: boolean; error: string }

function pageFrom(profiles: DiscoveryProfile[]): Page {
  return { profiles, cursor: profiles.at(-1)?.order, more: profiles.length === DISCOVERY_PROFILE_LIMIT, loading: false, error: "" }
}
// Un rubro sin página todavía está por pedirse: se muestra como carga, nunca
// como "no hay coincidencias".
const PENDING: Page = { profiles: [], more: false, loading: true, error: "" }

/**
 * Perfiles de una sección. `category` null usa la primera página que ya trajo
 * el servidor; un rubro se consulta aparte, filtrado en Postgres, y conserva su
 * propio avance al ir y volver.
 */
export function useDiscoveryPages(source: DiscoveryProfile[], kind: DiscoveryKind, seed: string, category: string | null) {
  const [state, setState] = useState(() => ({ source, all: pageFrom(source), byCategory: {} as Record<string, Page> }))
  const pending = useRef<AbortController | null>(null)
  if (state.source !== source) setState({ source, all: pageFrom(source), byCategory: {} })
  const page = category === null ? state.all : state.byCategory[category] ?? PENDING

  useEffect(() => () => {
    pending.current?.abort()
    pending.current = null
  }, [source, kind, category])

  function update(change: (previous: Page) => Page) {
    setState(previous => {
      if (previous.source !== source) return previous
      return category === null ? { ...previous, all: change(previous.all) }
        : { ...previous, byCategory: { ...previous.byCategory, [category]: change(previous.byCategory[category] ?? PENDING) } }
    })
  }

  const missing = category !== null && !state.byCategory[category] && state.source === source
  useEffect(() => {
    if (!missing || category === null) return
    const controller = new AbortController()
    const store = (next: Page) => setState(previous => previous.source !== source ? previous
      : { ...previous, byCategory: { ...previous.byCategory, [category]: next } })
    fetchDiscovery(kind, { seed, category }, controller.signal).then(
      profiles => { if (!controller.signal.aborted) store(pageFrom(profiles)) },
      () => {
        if (!controller.signal.aborted) store({ ...PENDING, more: true, loading: false,
          error: "No pudimos cargar estos perfiles. No significa que no haya ninguno; vuelve a intentarlo." })
      },
    )
    return () => controller.abort()
  }, [missing, category, kind, seed, source])

  async function loadMore() {
    if (pending.current || !page.more || page.loading) return
    const controller = new AbortController()
    pending.current = controller
    update(previous => ({ ...previous, loading: true, error: "" }))
    try {
      const next = await fetchDiscovery(kind, { seed, category, after: page.cursor }, controller.signal)
      if (controller.signal.aborted) return
      update(previous => {
        // Un catálogo puede cambiar entre páginas: reemplazar coincidencias por
        // UUID y avanzar con la última fila CRUDA, no con las visibles/filtradas.
        const profiles = new Map(previous.profiles.map(profile => [profile.profileId, profile]))
        for (const profile of next) profiles.set(profile.profileId, profile)
        return { ...pageFrom(next), profiles: [...profiles.values()], cursor: next.at(-1)?.order ?? previous.cursor }
      })
    } catch {
      // También si se canceló por cambiar de rubro: al volver, la página no
      // puede quedar marcada como "cargando" para siempre.
      update(previous => ({ ...previous, loading: false, error: controller.signal.aborted ? ""
        : "No pudimos cargar más perfiles. Conservamos los que ya puedes ver; vuelve a intentarlo." }))
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }

  return { profiles: page.profiles, all: state.all, more: page.more, loading: page.loading, error: page.error, loadMore }
}
