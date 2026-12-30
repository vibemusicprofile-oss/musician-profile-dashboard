import Link from "@/components/link"

// Los cuatro espacios públicos donde se busca algo. El mismo menú en todos, para
// pasar de uno a otro sin volver al feed.
const SECCIONES = [
  { href: "/musica", label: "Música" },
  { href: "/explorar", label: "Músicos" },
  { href: "/eventos", label: "Eventos" },
  { href: "/convocatorias", label: "Convocatorias" },
] as const

export function ExploreNav({ current }: { current: (typeof SECCIONES)[number]["href"] }) {
  return (
    <nav aria-label="Explorar" className="mt-6 overflow-x-auto [scrollbar-width:none]">
      <ul className="flex w-max gap-2">
        {SECCIONES.map(({ href, label }) => (
          <li key={href}>
            <Link href={href} aria-current={href === current ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
