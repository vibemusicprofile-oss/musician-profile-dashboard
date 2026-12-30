"use client"

// Orquesta el feed principal por SECCIONES (Roles / Servicios / Productos):
//  · Roles     → el feed vertical de siempre (canciones + publicaciones),
//                filtrable en dos pasos (familia → rol) y por Grupos musicales.
//  · Servicios → cuadrícula de perfiles que ofrecen servicios; el primer ítem
//                del panel es "Profesor" (categoría clases) en lugar de "Para ti".
//  · Productos → cuadrícula de perfiles que venden productos, con "Tienda" al
//                final del panel — es la única sección donde aparece.
// Los ítems del panel lateral se arman acá y se pasan al FeedSidebar genérico.

import { useMemo, useState, useTransition, type ComponentType } from "react"
import Link from "@/components/link"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import {
  ArrowLeft,
  AudioLines,
  Box,
  Briefcase,
  Camera,
  Clapperboard,
  Code2,
  Disc3,
  Download,
  Drum,
  Feather,
  FileMusic,
  GraduationCap,
  Guitar,
  Mic,
  Mic2,
  Music4,
  Package,
  Palette,
  Radio,
  Rocket,
  SearchX,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Speaker,
  Store,
  Ticket,
  UserCheck,
  Users,
} from "lucide-react"
import { ROLE_FAMILY_ICONS, ROLE_ICONS } from "@/components/role-icons"
import type { FeedItem, FeedSource, MixedFeedCursor } from "@/lib/feed/publicPosts"
import type { DiscoveryProfile } from "@/lib/feed/discovery"
import {
  GROUPS_FILTER_ID,
  MUSICIAN_ROLES,
  ROLE_FAMILIES,
  isRoleFamily,
  matchesRoleFilter,
  rolesOfFamily,
  type FeedFilterId,
} from "@/lib/musician-roles"
import { SERVICE_CATEGORIES, PRODUCT_CATEGORIES } from "@/lib/catalog"
import FeedContainer from "./FeedContainer"
import { FeedSidebar, type FeedNavItem } from "./FeedSidebar"
import { SectionTabs, type FeedSection } from "./SectionTabs"
import { DiscoveryGrid } from "./DiscoveryGrid"
import { useProfileBlocks } from "@/lib/use-profile-blocks"
import { useDiscoveryPages } from "@/hooks/use-discovery-pages"
import { useFeedPages } from "@/hooks/use-feed-pages"
import { useFollowedProfiles } from "@/hooks/use-followed-profiles"
import { useFollowingFeed } from "@/hooks/use-following-feed"
import { SITE_NAME } from "@/lib/site"

const EMPTY_PROFILES: DiscoveryProfile[] = []
const FOLLOWING_FILTER_ID = "siguiendo"
const profileOf = (item: FeedItem) => item.kind === "track" ? item.track.profileId : item.post.profileId
const SOURCE_LABELS: Record<FeedSource, string> = { tracks: "canciones", posts: "publicaciones" }
const NO_MORE_FEED: MixedFeedCursor = { tracks: { cursor: null, more: false }, posts: { cursor: null, more: false } }

const SERVICE_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  clases: GraduationCap,
  produccion: Disc3,
  "mezcla-master": SlidersHorizontal,
  composicion: Music4,
  sesion: Mic2,
  shows: Radio,
  alquiler: Package,
  "letras-toplines": Feather,
  "beats-medida": Drum,
  grabacion: Mic,
  "audio-medios": Clapperboard,
  "sonido-vivo": Speaker,
  diseno: Palette,
  "foto-video": Camera,
  "motion-3d": Box,
  web: Code2,
  lanzamiento: Rocket,
  gestion: Briefcase,
  otro: Sparkles,
}

const PRODUCT_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  ropa: Shirt,
  "musica-fisica": Disc3,
  accesorios: Package,
  instrumentos: Guitar,
  arte: Palette,
  digital: Download,
  "musica-digital": Music4,
  beats: Drum,
  samples: AudioLines,
  partituras: FileMusic,
  cursos: GraduationCap,
  entradas: Ticket,
  otro: Package,
}

/** Familia abierta en el panel: la elegida o la del rol elegido. */
function openFamily(filterId: string) {
  const id = isRoleFamily(filterId) ? filterId : MUSICIAN_ROLES.find((role) => role.id === filterId)?.family
  return ROLE_FAMILIES.find((family) => family.id === id)
}

/** "todos" y "tienda" muestran la sección completa; el resto es un rubro. */
function categoryOf(filterId: string): string | null {
  return filterId === "todos" || filterId === "tienda" ? null : filterId
}

function itemRoles(item: FeedItem) {
  return item.kind === "track" ? item.track.roles : item.post.roles
}
function itemIsGroup(item: FeedItem) {
  return item.kind === "track" ? item.track.isGroup : item.post.isGroup
}

export default function FeedExperience({
  items: suppliedItems,
  isSampleFeed,
  serviceProviders: suppliedServices = EMPTY_PROFILES,
  productSellers: suppliedProducts = EMPTY_PROFILES,
  discoverySeed,
  unavailable = {},
  pagination = NO_MORE_FEED,
}: {
  items: FeedItem[]
  isSampleFeed: boolean
  serviceProviders?: DiscoveryProfile[]
  productSellers?: DiscoveryProfile[]
  discoverySeed: string
  unavailable?: Partial<Record<FeedSection, boolean>>
  pagination?: MixedFeedCursor
}) {
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  const [section, setSection] = useState<FeedSection>("roles")
  // Un id de filtro por sección; "todos" = sin filtrar (all).
  const [filters, setFilters] = useState<Record<FeedSection, string>>({ roles: "todos", servicios: "todos", productos: "todos" })
  const servicesPage = useDiscoveryPages(suppliedServices, "servicios", discoverySeed, categoryOf(filters.servicios))
  const productsPage = useDiscoveryPages(suppliedProducts, "productos", discoverySeed, categoryOf(filters.productos))
  const feedPage = useFeedPages(suppliedItems, pagination)
  const follows = useFollowedProfiles()
  const { blockedIds, loading: blocksLoading, failed: blocksFailed, ready: blocksReady, reload: reloadBlocks } = useProfileBlocks()
  const items = useMemo(() => feedPage.items.filter(item => !blockedIds.has(item.kind === "track" ? item.track.profileId : item.post.profileId)), [feedPage.items, blockedIds])
  const serviceProviders = useMemo(() => servicesPage.profiles.filter(profile => !blockedIds.has(profile.profileId)), [servicesPage.profiles, blockedIds])
  const productSellers = useMemo(() => productsPage.profiles.filter(profile => !blockedIds.has(profile.profileId)), [productsPage.profiles, blockedIds])
  const activeId = filters[section]
  const setActiveId = (id: string) => setFilters((previous) => ({ ...previous, [section]: id }))

  const changeSection = (next: FeedSection) => {
    setSection(next)
  }

  // Alternar: volver a tocar el ítem activo sube un nivel. Un rol vuelve a su
  // familia; lo demás vuelve a "todos".
  const handleSelect = (id: string) => {
    if (id !== activeId) return setActiveId(id)
    const parent = section === "roles" && !isRoleFamily(id) ? openFamily(id)?.id : undefined
    setActiveId(parent ?? "todos")
  }

  // ── Ítems del panel según la sección ─────────────────────────────────────
  const navItems: FeedNavItem[] = useMemo(() => {
    if (section === "roles") {
      const family = openFamily(activeId)
      if (family) {
        return [
          { id: "todos", icon: ArrowLeft, label: "Todo el feed", shortLabel: "Volver", description: "Volver a las familias" },
          { id: family.id, icon: ROLE_FAMILY_ICONS[family.id], label: family.label, description: family.description, highlight: true },
          ...rolesOfFamily(family.id).map((r) => ({
            id: r.id, icon: ROLE_ICONS[r.id], label: r.label, description: r.description,
          })),
        ]
      }
      return [
        { id: "todos", icon: Sparkles, label: "Para ti", description: "Todo el feed, sin filtrar" },
        ...(follows.signedIn ? [{ id: FOLLOWING_FILTER_ID, icon: UserCheck, label: "Siguiendo", description: "Lo último de quienes sigues" }] : []),
        ...ROLE_FAMILIES.map((f) => ({
          id: f.id, icon: ROLE_FAMILY_ICONS[f.id], label: f.label, description: f.description,
        })),
        { id: "grupos", icon: Users, label: "Grupos musicales", shortLabel: "Grupos", description: "Páginas de bandas y ensambles", highlight: true },
      ]
    }
    if (section === "servicios") {
      return [
        { id: "todos", icon: Sparkles, label: "Todos los servicios", shortLabel: "Todos", description: "Explorar todos los rubros" },
        ...SERVICE_CATEGORIES.map((c) => ({
        id: c.id,
        icon: SERVICE_ICONS[c.id] ?? Sparkles,
        label: c.id === "clases" ? "Profesor" : c.label,
        shortLabel: c.id === "clases" ? "Profesor" : undefined,
        description: c.id === "clases" ? "Clases y mentoría" : undefined,
        highlight: c.id === "clases",
        group: c.group,
      }))]
    }
    // Productos: rubros + "Tienda" al final.
    return [
      { id: "todos", icon: Store, label: "Todos los productos", shortLabel: "Todos", description: "Explorar todas las tiendas" },
      ...PRODUCT_CATEGORIES.map((c) => ({
        id: c.id,
        icon: PRODUCT_ICONS[c.id] ?? Package,
        label: c.label,
        group: c.group,
      })),
      { id: "tienda", icon: Store, label: "Tienda", description: "Todas las tiendas", highlight: true },
    ]
  }, [section, activeId, follows.signedIn])

  // ── Feed vertical filtrado (solo sección Roles) ──────────────────────────
  const followingOnly = section === "roles" && activeId === FOLLOWING_FILTER_ID
  const feedFilter: FeedFilterId | null = activeId === "todos" || followingOnly ? null : (activeId as FeedFilterId)

  const following = useFollowingFeed(followingOnly)
  const filteredItems = useMemo(() => {
    if (followingOnly) return following.items.filter(item => !blockedIds.has(profileOf(item)) && follows.ids.has(profileOf(item)))
    if (feedFilter === null) return items
    if (feedFilter === GROUPS_FILTER_ID) return items.filter(itemIsGroup)
    return items.filter((item) => matchesRoleFilter(itemRoles(item), feedFilter))
  }, [items, feedFilter, followingOnly, following.items, follows.ids, blockedIds])

  // ── Conteos para las losetas del panel ───────────────────────────────────
  const counts = useMemo(() => {
    const c: Partial<Record<string, number>> = {}
    if (section === "roles") {
      c.todos = items.length
      for (const { id } of [...ROLE_FAMILIES, ...MUSICIAN_ROLES]) {
        c[id] = items.filter((item) => matchesRoleFilter(itemRoles(item), id)).length
      }
      c[GROUPS_FILTER_ID] = items.filter(itemIsGroup).length
    } else {
      // Sólo con el listado completo: contar lo descargado diría "0" en rubros
      // que sí tienen perfiles en páginas posteriores.
      const { profiles, more } = section === "servicios" ? servicesPage.all : productsPage.all
      if (more) return c
      const visible = profiles.filter((p) => !blockedIds.has(p.profileId))
      c.todos = visible.length
      for (const cat of section === "servicios" ? SERVICE_CATEGORIES : PRODUCT_CATEGORIES) {
        c[cat.id] = visible.filter((p) => p.categories.includes(cat.id)).length
      }
      if (section === "productos") c.tienda = visible.length
    }
    return c
  }, [section, items, servicesPage.all, productsPage.all, blockedIds])

  const showVerticalFeed = section === "roles"
  const isFiltered = activeId !== "todos" && activeId !== "tienda"
  const activeLabel = navItems.find((item) => item.id === activeId)?.label
  const resultCount = section === "servicios" ? serviceProviders.length : productSellers.length
  const discoveryPage = section === "servicios" ? servicesPage : productsPage

  const waitingForBlocks = blocksLoading || blocksFailed
  const followingFooter = <div className="max-w-sm space-y-4 text-center" aria-busy={following.loading}>
    <h2 className="text-xl font-semibold">{following.failed ? "No pudimos cargar lo de quienes sigues"
      : following.loading ? "Buscando lo de quienes sigues…"
      : following.more ? "Sigue explorando" : filteredItems.length === 0 ? "Aquí verás lo de quienes sigues" : "Estás al día"}</h2>
    {!following.loading && !following.failed && !following.more && <p className="text-sm text-muted-foreground">{filteredItems.length === 0
      ? "Sigue a músicos desde el feed o desde su perfil y su música aparecerá aquí." : "Ya viste todo lo que publicaron los músicos que sigues."}</p>}
    {(following.more || following.failed) && <button type="button" disabled={following.loading} onClick={following.loadMore}
      className="min-h-11 rounded-xl border px-5 font-semibold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
      {following.loading ? "Cargando…" : following.failed ? "Reintentar" : "Cargar más contenido"}
    </button>}
    {!following.loading && filteredItems.length === 0 && <Link href="/explorar" className="inline-flex min-h-11 items-center rounded-xl border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-primary">Buscar músicos</Link>}
  </div>
  const feedFooter = followingOnly ? followingFooter : !isSampleFeed ? <div className="max-w-sm space-y-4 text-center" aria-busy={feedPage.loading}>
    {/* Sin coincidencias no hubo nada que recorrer: decir "llegaste al final"
        haría pensar que el filtro no funcionó. */}
    <h2 className="text-xl font-semibold">{filteredItems.length === 0 && feedFilter !== null
      ? `Todavía no hay contenido de ${activeLabel ?? "este filtro"}`
      : feedPage.more ? "Sigue explorando" : "Llegaste al final del contenido cargado"}</h2>
    <p className="text-sm text-muted-foreground">{filteredItems.length === 0 && feedFilter !== null && !feedPage.more
      ? "Busca perfiles en el directorio o vuelve a todo el feed."
      : feedPage.more
      ? "Carga más canciones y publicaciones. Se mantendrá el filtro que elegiste."
      : "Puedes cambiar de filtro o actualizar para buscar nuevas publicaciones."}</p>
    {feedPage.more && <button type="button" disabled={feedPage.loading || refreshing} onClick={() => void feedPage.loadMore()}
      className="min-h-11 rounded-xl border px-5 font-semibold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
      {feedPage.loading ? "Cargando…" : "Cargar más contenido"}
    </button>}
    {feedFilter !== null && <Link href={`/explorar?rol=${feedFilter}`}
      className="inline-flex min-h-11 items-center rounded-xl border px-5 font-semibold focus-visible:outline-2 focus-visible:outline-primary">
      Ver todos en el directorio
    </Link>}
    <button type="button" disabled={feedPage.loading || refreshing} onClick={() => startRefresh(() => router.refresh())}
      className="min-h-11 rounded-xl border px-5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
      {refreshing ? "Actualizando…" : "Actualizar feed"}
    </button>
    {feedPage.loading && <p role="status">Buscando más contenido…</p>}
  </div> : undefined
  // Va fuera del feed y no en su pie: quien mira la primera pantalla tiene que
  // saber que falta una parte sin recorrer todo el contenido.
  const sourceNotice = !isSampleFeed && showVerticalFeed && !unavailable.roles && feedPage.failed.length > 0 ? (
    <div role="status" aria-busy={feedPage.loading}
      className="absolute inset-x-4 top-44 z-40 mx-auto flex w-fit max-w-full items-center justify-center gap-1 rounded-2xl border border-border bg-card/95 pl-4 pr-1 text-xs shadow-lg sm:text-sm backdrop-blur-xl lg:left-72 lg:right-80 lg:top-20 xl:right-96">
      <span>No pudimos cargar {feedPage.failed.length === 2 ? "más contenido" : `las ${SOURCE_LABELS[feedPage.failed[0]]}`}.</span>
      <button type="button" disabled={feedPage.loading}
        onClick={() => void feedPage.loadMore(feedPage.failed.length === 1 ? feedPage.failed[0] : undefined)}
        className="min-h-11 shrink-0 rounded-lg px-3 font-semibold underline underline-offset-4 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
        {feedPage.loading ? "Cargando…" : "Reintentar"}
      </button>
    </div>
  ) : null
  const preferencesNotice = waitingForBlocks ? (
    <section className="mx-auto max-w-xl px-6 pt-40" aria-label="Preferencias del feed">
      {blocksLoading ? <p role="status">Cargando tus preferencias del feed…</p> : <div role="alert">
        <p>No pudimos cargar tus bloqueos. Reintenta para mostrar el feed con tus preferencias.</p>
        <button type="button" onClick={reloadBlocks} className="mt-4 min-h-11 rounded-lg border border-border px-4">Reintentar</button>
      </div>}
    </section>
  ) : null

  return (
    <>
      {preferencesNotice}
      {blocksReady && <div hidden={waitingForBlocks}>
      <SectionTabs active={section} onChange={changeSection} />
      <FeedSidebar
        items={navItems}
        activeId={activeId}
        counts={unavailable[section] ? {} : counts}
        onSelect={handleSelect}
        heading={section === "roles" ? "Explora" : section === "servicios" ? "Servicios" : "Productos"}
      />

      {sourceNotice}
      {unavailable[section] ? (
        <section aria-labelledby="section-unavailable-title" className="flex min-h-dvh items-center justify-center px-6 pb-32 pt-48 lg:pl-72 lg:pt-24">
          <div className="max-w-md space-y-4 text-center" aria-busy={refreshing}>
            <h1 id="section-unavailable-title" className="text-2xl font-semibold">
              {section === "roles" ? "No pudimos cargar el feed" : section === "servicios" ? "No pudimos cargar los servicios" : "No pudimos cargar los productos"}
            </h1>
            <p className="text-sm text-muted-foreground">Puedes reintentar o explorar otra sección. No se ha confirmado que este espacio esté vacío.</p>
            <button type="button" disabled={refreshing} onClick={() => startRefresh(() => router.refresh())}
              className="min-h-11 rounded-xl border border-border px-5 font-semibold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
              {refreshing ? "Cargando…" : "Reintentar"}
            </button>
            {refreshing && <p role="status" className="text-sm text-muted-foreground">Actualizando el contenido…</p>}
          </div>
        </section>
      ) : showVerticalFeed ? (
        filteredItems.length === 0 && !feedFooter ? (
          <EmptyFeed activeId={activeId} onReset={() => setActiveId("todos")} />
        ) : (
          <div className="lg:pl-72">
            {/* Al llegar lo primero, se empieza arriba: si no, el navegador se queda
                anclado en el pie que se mostraba mientras no había nada. */}
            <FeedContainer key={`${activeId}:${filteredItems.length === 0 ? "vacio" : "lleno"}`} items={filteredItems} isSampleFeed={isSampleFeed} suspended={waitingForBlocks} footer={feedFooter} follows={follows} />
          </div>
        )
      ) : (
        <section aria-labelledby="discovery-title" className="h-dvh overflow-y-auto scroll-pt-48 scroll-pb-52 pb-52 pt-48 lg:scroll-pt-24 lg:pl-72 lg:pt-24">
          <div className="px-4 pb-6 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">La comunidad de {SITE_NAME}</p>
            <h1 id="discovery-title" className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {section === "servicios" ? "Servicios musicales" : "Productos de artistas"}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              {section === "servicios"
                ? "Encuentra clases, producción, shows, portadas, video y más. Explora el trabajo de cada creador."
                : "Explora música, beats, partituras, equipo y merch de la comunidad."}
            </p>
            <div className="mt-4 flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
              <p role="status" className="text-sm text-muted-foreground">
                {resultCount} {resultCount === 1 ? "perfil cargado" : "perfiles cargados"}
                {isFiltered && <span className="font-semibold text-foreground"> · {activeLabel}</span>}
              </p>
              {isFiltered && (
                <button type="button" onClick={() => setActiveId("todos")}
                  className="min-h-11 rounded-lg px-3 text-sm font-semibold underline underline-offset-4 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
                  Quitar filtro
                </button>
              )}
            </div>
            <button type="button" disabled={refreshing || discoveryPage.loading} onClick={() => startRefresh(() => router.refresh())}
              className="mt-2 min-h-11 rounded-lg px-3 text-sm underline underline-offset-4 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
              {refreshing ? "Actualizando listado…" : "Actualizar listado"}
            </button>
          </div>
          {/* Vacío sólo si la base ya respondió y no queda nada por cargar. */}
          {resultCount === 0 && (discoveryPage.loading || discoveryPage.error || discoveryPage.more) ? null : section === "servicios" ? (
            <DiscoveryGrid
              profiles={serviceProviders}
              kind="servicios"
              emptyLabel="No hay perfiles visibles que coincidan con este servicio."
              onReset={isFiltered ? () => setActiveId("todos") : undefined}
            />
          ) : (
            <DiscoveryGrid
              profiles={productSellers}
              kind="productos"
              emptyLabel="No hay tiendas visibles que coincidan aquí."
              onReset={isFiltered ? () => setActiveId("todos") : undefined}
            />
          )}
          <div className="space-y-3 px-6 pb-8 text-center" aria-busy={discoveryPage.loading}>
            {discoveryPage.error && <p role="alert" className="text-sm text-destructive">{discoveryPage.error}</p>}
            {discoveryPage.more && <button type="button" disabled={discoveryPage.loading || refreshing}
              onClick={() => void discoveryPage.loadMore()}
              className="min-h-11 rounded-xl border border-border px-5 font-semibold disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary">
              {discoveryPage.loading ? "Cargando perfiles…" : discoveryPage.error ? "Reintentar cargar más" : "Cargar más perfiles"}
            </button>}
            {discoveryPage.loading && <p role="status" className="text-sm text-muted-foreground">Buscando más perfiles…</p>}
          </div>
        </section>
      )}
      </div>}
    </>
  )
}

function EmptyFeed({ activeId, onReset }: { activeId: string; onReset: () => void }) {
  const activeMeta =
    activeId === GROUPS_FILTER_ID
      ? { label: "Grupos musicales" }
      : ([...ROLE_FAMILIES, ...MUSICIAN_ROLES].find((r) => r.id === activeId) ?? null)
  return (
    <div className="flex h-dvh w-full items-center justify-center px-6 pb-16 pt-48 lg:pl-72 lg:pt-24">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="max-w-sm text-center"
      >
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl border border-border bg-card/50 text-muted-foreground">
          <SearchX className="size-6" />
        </span>
        <h2 className="mt-4 font-display text-xl font-bold text-foreground">
          {activeMeta ? `Aún no hay publicaciones en ${activeMeta.label}` : "Aún no hay contenido aquí"}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Prueba con otro filtro o vuelve al feed completo.
        </p>
        <button
          type="button"
          onClick={onReset}
          className="mt-4 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
        >
          Ver todo
        </button>
      </motion.div>
    </div>
  )
}
