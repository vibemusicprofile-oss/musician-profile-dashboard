import type { Metadata } from "next"
import Form from "next/form"
import Link from "@/components/link"
import { ExploreNav } from "@/components/explorar/explore-nav"
import { ArrowLeft, Search } from "lucide-react"
import { DirectoryResults } from "@/components/explorar/directory-results"
import { Logo } from "@/components/logo"
import { groupCategories, SERVICE_CATEGORIES } from "@/lib/catalog"
import {
  DIRECTORY_MODALITIES,
  discoverySeed,
  fetchDirectory,
  hasDirectoryFilters,
  parseDirectoryFilters,
  type DirectoryPage,
} from "@/lib/directory"
import { logWarn } from "@/lib/log"
import { GROUPS_FILTER_ID, ROLE_FAMILIES, rolesOfFamily } from "@/lib/musician-roles"
import { SITE_NAME } from "@/lib/site"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const TITULO = `Encontrar músicos y servicios — ${SITE_NAME}`
const DESCRIPCION = "Busca músicos, productores, profesores y grupos por nombre, ciudad, género o servicio."

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return {
    title: TITULO,
    description: DESCRIPCION,
    alternates: { canonical: "/explorar" },
    openGraph: { type: "website", title: TITULO, description: DESCRIPCION, url: "/explorar", siteName: SITE_NAME, locale: "es_PE" },
    // Las combinaciones de filtros son infinitas: se indexa la página, no cada una.
    ...(hasDirectoryFilters(parseDirectoryFilters(await searchParams)) ? { robots: { index: false, follow: true } } : {}),
  }
}

const CAMPO = "min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"

export default async function ExplorarPage({ searchParams }: Props) {
  const filters = parseDirectoryFilters(await searchParams)
  const seed = discoverySeed()
  let page: DirectoryPage | null = null
  try {
    page = await fetchDirectory(filters, seed)
  } catch {
    // Sin los filtros: son texto escrito por quien busca.
    logWarn("/explorar", "Directorio no disponible", { resultado: "error" })
  }
  // Al navegar a otra búsqueda, los campos y los resultados empiezan de cero.
  const key = JSON.stringify(filters)

  return (
    <main className="mx-auto min-h-dvh w-full max-w-6xl px-4 py-5 text-foreground sm:px-6">
      <header className="flex items-center justify-between gap-4">
        <Logo />
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-primary">
          <ArrowLeft aria-hidden="true" className="size-4" /> Volver a escuchar
        </Link>
      </header>
      <ExploreNav current="/explorar" />

      <h1 className="mt-8 font-display text-2xl font-bold tracking-tight sm:text-3xl">Encuentra músicos y servicios</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
        Escribe lo que necesitas o usa los filtros. Por ejemplo: productor de cumbia en Lima.
      </p>

      <Form prefetch={false} key={key} action="/explorar" role="search" aria-label="Directorio" className="mt-6 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Qué buscas</span>
            <input type="search" name="q" defaultValue={filters.q} maxLength={120} autoComplete="off"
              placeholder="Nombre, instrumento, servicio…" className={`${CAMPO} sm:min-h-12 sm:text-base`} />
          </label>
          <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-foreground px-6 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Search aria-hidden="true" className="size-4" /> Buscar
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-5">
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Ciudad o región</span>
            <input name="ciudad" defaultValue={filters.ciudad} maxLength={80} autoComplete="address-level1" placeholder="Lima" className={CAMPO} />
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Rol</span>
            <select name="rol" defaultValue={filters.rol} className={CAMPO}>
              <option value="">Todos</option>
              {ROLE_FAMILIES.map(familia => <optgroup key={familia.id} label={familia.label}>
                <option value={familia.id}>{`Todo: ${familia.label}`}</option>
                {rolesOfFamily(familia.id).map(rol => <option key={rol.id} value={rol.id}>{rol.label}</option>)}
              </optgroup>)}
              <option value={GROUPS_FILTER_ID}>Grupos musicales</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Género</span>
            <input name="genero" defaultValue={filters.genero} maxLength={60} autoComplete="off" placeholder="Rock, cumbia…" className={CAMPO} />
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Servicio</span>
            <select name="servicio" defaultValue={filters.servicio} className={CAMPO}>
              <option value="">Todos</option>
              {groupCategories(SERVICE_CATEGORIES).map(({ group, items }) => <optgroup key={group} label={group}>
                {items.map(categoria => <option key={categoria.id} value={categoria.id}>{categoria.label}</option>)}
              </optgroup>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            <span>Modalidad</span>
            <select name="modalidad" defaultValue={filters.modalidad} className={CAMPO}>
              <option value="">Todas</option>
              {DIRECTORY_MODALITIES.map(opcion => <option key={opcion.id} value={opcion.id}>{opcion.label}</option>)}
            </select>
          </label>
        </div>
      </Form>

      <DirectoryResults key={`${key}:${page ? "ok" : "error"}`} filters={filters} seed={seed} initial={page} />
    </main>
  )
}
