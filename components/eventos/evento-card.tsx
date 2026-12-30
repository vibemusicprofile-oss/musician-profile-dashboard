import Link from "@/components/link"
import { MapPin, Ticket, Users } from "lucide-react"
import { insigniaFecha, textoHora, textoLugar, type Evento } from "@/lib/eventos"

// Sin hooks: la usan el listado del servidor, el del cliente y el perfil público.

export function EventoCard({ evento: e }: { evento: Evento }) {
  const { dia, mes } = insigniaFecha(e.iniciaAt, e.zona)
  const cancelado = e.estado === "cancelado"
  return (
    <li className="vimbral-layer vimbral-surface relative flex gap-4 rounded-2xl border border-border bg-card/50 p-4 focus-within:outline-2 focus-within:outline-primary">
      <time dateTime={e.iniciaAt} aria-hidden="true"
        className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl border border-border bg-secondary text-center leading-none">
        <span className="text-xl font-bold">{dia}</span>
        <span className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">{mes}</span>
      </time>
      <div className="min-w-0 flex-1 space-y-1.5">
        <h3 className="text-base font-semibold leading-snug">
          {/* El enlace cubre la tarjeta entera; el foco se ve en el borde. */}
          <Link href={`/eventos/${e.id}`} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
            {e.titulo}
          </Link>
        </h3>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {e.autor.esGrupo && <Users role="img" aria-label="Grupo musical" className="size-4 shrink-0" />}
          <span className="truncate">{e.autor.nombre}</span>
        </p>
        <dl className="grid gap-1 text-xs text-muted-foreground">
          <div><dt className="sr-only">Hora</dt><dd><time dateTime={e.iniciaAt}>{textoHora(e.iniciaAt, e.zona)}</time></dd></div>
          <div className="flex items-center gap-1.5"><dt className="sr-only">Lugar</dt><MapPin aria-hidden="true" className="size-3.5 shrink-0" /><dd className="truncate">{textoLugar(e)}</dd></div>
          {e.precio && <div className="flex items-center gap-1.5"><dt className="sr-only">Precio</dt><Ticket aria-hidden="true" className="size-3.5 shrink-0" /><dd className="truncate">{e.precio}</dd></div>}
        </dl>
        {cancelado && <p className="inline-block rounded-full bg-foreground px-2.5 py-0.5 text-xs font-semibold text-background">Cancelado</p>}
      </div>
    </li>
  )
}
