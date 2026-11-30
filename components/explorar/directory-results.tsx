"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { MapPin, SearchX, Users } from "lucide-react"
import { serviceCategoryLabel } from "@/lib/catalog"
import {
  fetchDirectory,
  hasDirectoryFilters,
  type DirectoryFilters,
  type DirectoryPage,
  type DirectoryProfile,
} from "@/lib/directory"
import { MUSICIAN_ROLES } from "@/lib/musician-roles"
import { useProfileBlocks } from "@/lib/use-profile-blocks"

const BOTON = "min-h-11 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"

/** `initial` null = la primera página falló en el servidor. */
export function DirectoryResults({ filters, seed, initial }: {
  filters: DirectoryFilters
  seed: string
  initial: DirectoryPage | null
}) {
  const [page, setPage] = useState(initial)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(initial === null)
  const pending = useRef<AbortController | null>(null)
  const { blockedIds, failed: blocksFailed, ready, reload } = useProfileBlocks()
  useEffect(() => () => { pending.current?.abort(); pending.current = null }, [])

  async function loadMore() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setFailed(false)
    try {
      const next = await fetchDirectory(filters, seed, page?.cursor ?? undefined, controller.signal)
      if (controller.signal.aborted) return
      setPage(previous => {
        const known = new Set(previous?.profiles.map(profile => profile.profileId))
        return {
          profiles: [...(previous?.profiles ?? []), ...next.profiles.filter(profile => !known.has(profile.profileId))],
          cursor: next.cursor ?? previous?.cursor ?? null,
          more: next.more,
        }
      })
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
      if (pending.current === controller) pending.current = null
    }
  }

  // Los bloqueos son una decisión del visitante: si no se pudieron leer, no se
  // le muestra a quien pidió no ver.
  if (blocksFailed && !ready) {
    return (
      <div role="alert" className="py-16 text-center text-sm">
        <p>No pudimos cargar tus bloqueos. Reintenta para ver el directorio con tus preferencias.</p>
        <button type="button" onClick={reload} className={`mt-4 ${BOTON}`}>Reintentar</button>
      </div>
    )
  }

  const profiles = (page?.profiles ?? []).filter(profile => !blockedIds.has(profile.profileId))
  const filtered = hasDirectoryFilters(filters)

  return (
    // Oculto hasta conocer los bloqueos del visitante, sin sacarlo del HTML.
    <section aria-labelledby="resultados-titulo" aria-busy={loading || !ready} className={`mt-8 pb-16 ${ready ? "" : "invisible"}`}>
      <div className="flex min-h-11 flex-wrap items-center gap-x-4">
        <h2 id="resultados-titulo" className="text-base font-semibold">{filtered ? "Resultados" : "Perfiles para descubrir"}</h2>
        {page && <p role="status" className="text-sm text-muted-foreground">
          {profiles.length} {profiles.length === 1 ? "perfil" : "perfiles"}{page.more ? " por ahora" : ""}
        </p>}
        {filtered && (
          <Link href="/explorar" className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
            Quitar filtros
          </Link>
        )}
      </div>

      {page && profiles.length === 0 && !page.more && !failed && (
        <div className="mx-auto max-w-sm py-12 text-center">
          <SearchX aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
          <h3 className="mt-3 text-lg font-semibold">{filtered ? "No hay coincidencias" : "Aún no hay perfiles publicados"}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {filtered ? "Prueba con menos filtros, otra ciudad o una palabra más general." : "Cuando los artistas publiquen su perfil, los verás aquí."}
          </p>
        </div>
      )}

      {profiles.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {profiles.map(profile => <ProfileCard key={profile.profileId} profile={profile} />)}
        </ul>
      )}

      <div className="mt-6 space-y-3 text-center">
        {failed && <p role="alert" className="text-sm text-destructive">
          {page ? "No pudimos cargar más perfiles. Los que ya ves siguen aquí." : "No pudimos cargar el directorio. Esto no significa que esté vacío."}
        </p>}
        {(failed || page?.more) && (
          <button type="button" disabled={loading} onClick={() => void loadMore()} className={BOTON}>
            {loading ? "Cargando…" : failed ? "Reintentar" : "Cargar más perfiles"}
          </button>
        )}
      </div>
    </section>
  )
}

function ProfileCard({ profile }: { profile: DirectoryProfile }) {
  const [imageFailed, setImageFailed] = useState(false)
  const roles = profile.roles.map(id => MUSICIAN_ROLES.find(role => role.id === id)?.label ?? id)
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border bg-card/50 p-4">
      <div className="flex items-center gap-3">
        <span className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground text-lg font-bold text-background">
          {profile.image && !imageFailed
            ? <Image src={profile.image} alt="" fill sizes="56px" className="object-cover" onError={() => setImageFailed(true)} />
            : <span aria-hidden="true">{profile.displayName.charAt(0).toUpperCase()}</span>}
        </span>
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 font-semibold">
            <span className="truncate">{profile.displayName}</span>
            {profile.isGroup && <Users role="img" aria-label="Grupo musical" className="size-4 shrink-0" />}
          </h3>
          {roles.length > 0 && <p className="truncate text-xs text-muted-foreground">{roles.slice(0, 3).join(" · ")}</p>}
          {profile.location && <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin aria-hidden="true" className="size-3 shrink-0" /><span className="truncate">{profile.location}</span>
          </p>}
        </div>
      </div>
      {profile.tagline && <p className="line-clamp-2 text-sm leading-relaxed">{profile.tagline}</p>}
      {(profile.genres.length > 0 || profile.categories.length > 0) && (
        <ul aria-label="Géneros y servicios" className="flex flex-wrap gap-1.5 text-xs">
          {profile.genres.slice(0, 3).map(genre => <li key={`g-${genre}`} className="rounded-full border border-border px-2.5 py-0.5">{genre}</li>)}
          {profile.categories.slice(0, 3).map(id => <li key={`s-${id}`} className="rounded-full bg-secondary px-2.5 py-0.5">{serviceCategoryLabel(id)}</li>)}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        <Link href={`/${profile.username}`} aria-label={`Ver el perfil de ${profile.displayName}`}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-foreground px-4 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          Ver perfil
        </Link>
        {profile.categories.length > 0 && (
          <Link href={`/${profile.username}/tienda`} aria-label={`Ver los servicios de ${profile.displayName}`}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
            Servicios
          </Link>
        )}
      </div>
    </li>
  )
}
