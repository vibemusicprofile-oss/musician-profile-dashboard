import Link from "@/components/link"
import { CalendarClock, MapPin, Ticket, Users } from "lucide-react"
import { AccionesEvento } from "@/components/eventos/acciones"
import { etiquetaModalidadEvento, haPasado, textoDia, textoHora, type Evento } from "@/lib/eventos"

// Sin hooks propios: la renderiza el servidor; las acciones son un componente cliente.

export function EventoDetalle({ evento: e }: { evento: Evento }) {
  const cancelado = e.estado === "cancelado"
  const pasado = !cancelado && haPasado(e)
  const direccion = [e.direccion, e.ciudad, e.pais].filter(Boolean).join(", ")
  return (
    <article aria-labelledby="evento-titulo" className="mt-8 grid gap-8 pb-16 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-secondary px-2.5 py-0.5 font-semibold">{etiquetaModalidadEvento(e.modalidad)}</span>
          {cancelado && <span className="rounded-full bg-foreground px-2.5 py-0.5 font-semibold text-background">Cancelado</span>}
          {pasado && <span className="rounded-full border border-border px-2.5 py-0.5">Ya ocurrió</span>}
        </div>
        <h1 id="evento-titulo" className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">{e.titulo}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          {e.autor.esGrupo && <Users role="img" aria-label="Grupo musical" className="size-4 shrink-0" />}
          <span>Organiza</span>
          <Link href={`/${e.autor.username}`} className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
            {e.autor.nombre}
          </Link>
        </p>
        {cancelado && (
          <p role="status" className="mt-4 rounded-xl border border-border bg-card/50 p-3 text-sm">
            Este evento fue cancelado. Si el artista lo reprograma, esta página mostrará la nueva fecha.
          </p>
        )}
        {e.descripcion && <>
          <h2 className="mt-6 text-base font-semibold">Sobre el evento</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{e.descripcion}</p>
        </>}
      </div>
      <aside aria-label="Fecha, lugar y entradas" className="space-y-4">
        <dl className="vimbral-layer vimbral-surface grid gap-3 rounded-2xl border border-border bg-card/50 p-4 text-sm">
          <div className="flex items-start gap-2"><CalendarClock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div><dt className="text-xs text-muted-foreground">Cuándo</dt>
              <dd className="font-semibold first-letter:uppercase"><time dateTime={e.iniciaAt}>{textoDia(e.iniciaAt, e.zona)}</time></dd>
              <dd><time dateTime={e.iniciaAt}>{textoHora(e.iniciaAt, e.zona)}</time></dd></div></div>
          <div className="flex items-start gap-2"><MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div><dt className="text-xs text-muted-foreground">{e.modalidad === "en_linea" ? "Plataforma" : "Lugar"}</dt>
              <dd className="font-semibold">{e.lugar}</dd>
              {e.modalidad !== "en_linea" && direccion && <dd>{direccion}</dd>}</div></div>
          {e.precio && <div className="flex items-start gap-2"><Ticket aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <div><dt className="text-xs text-muted-foreground">Precio</dt><dd className="font-semibold">{e.precio}</dd></div></div>}
        </dl>
        <AccionesEvento evento={e} />
      </aside>
    </article>
  )
}
