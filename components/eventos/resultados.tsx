"use client"

import { useEffect, useRef, useState } from "react"
import Link from "@/components/link"
import { CalendarX } from "lucide-react"
import { EventoCard } from "@/components/eventos/evento-card"
import { buscarEventos, hayFiltros, type FiltrosEventos, type PaginaEventos } from "@/lib/eventos"
import { supabase } from "@/lib/supabase"
import { useProfileBlocks } from "@/lib/use-profile-blocks"

const BOTON = "min-h-11 rounded-xl border border-border px-5 text-sm font-semibold hover:bg-accent disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"

/** `inicial` null = la primera página falló en el servidor. */
export function ResultadosEventos({ filtros, inicial }: { filtros: FiltrosEventos; inicial: PaginaEventos | null }) {
  const [pagina, setPagina] = useState(inicial)
  const [cargando, setCargando] = useState(false)
  const [fallo, setFallo] = useState(inicial === null)
  const pendiente = useRef<AbortController | null>(null)
  const { blockedIds, failed: bloqueosFallaron, ready, reload } = useProfileBlocks()
  useEffect(() => () => { pendiente.current?.abort(); pendiente.current = null }, [])

  async function cargarMas() {
    if (pendiente.current) return
    const control = new AbortController()
    pendiente.current = control
    setCargando(true)
    setFallo(false)
    try {
      // Con la sesión del navegador: la base aplica también los bloqueos que
      // el autor hizo, que el servidor (anónimo) no puede conocer.
      const siguiente = await buscarEventos(supabase, filtros, pagina?.cursor, control.signal)
      if (control.signal.aborted) return
      setPagina(previa => {
        const vistos = new Set(previa?.eventos.map(e => e.id))
        return {
          eventos: [...(previa?.eventos ?? []), ...siguiente.eventos.filter(e => !vistos.has(e.id))],
          cursor: siguiente.cursor ?? previa?.cursor ?? null,
          mas: siguiente.mas,
        }
      })
    } catch {
      if (!control.signal.aborted) setFallo(true)
    } finally {
      if (!control.signal.aborted) setCargando(false)
      if (pendiente.current === control) pendiente.current = null
    }
  }

  if (bloqueosFallaron && !ready) {
    return (
      <div role="alert" className="py-16 text-center text-sm">
        <p>No pudimos cargar tus bloqueos. Reintenta para ver la agenda con tus preferencias.</p>
        <button type="button" onClick={reload} className={`mt-4 ${BOTON}`}>Reintentar</button>
      </div>
    )
  }

  const lista = (pagina?.eventos ?? []).filter(e => !blockedIds.has(e.profileId))
  const filtrado = hayFiltros(filtros)

  return (
    <section aria-labelledby="resultados-titulo" aria-busy={cargando || !ready} className={`mt-8 pb-16 ${ready ? "" : "invisible"}`}>
      <div className="flex min-h-11 flex-wrap items-center gap-x-4">
        <h2 id="resultados-titulo" className="text-base font-semibold">{filtrado ? "Resultados" : "Próximos eventos"}</h2>
        {pagina && <p role="status" className="text-sm text-muted-foreground">
          {lista.length} {lista.length === 1 ? "evento" : "eventos"}{pagina.mas ? " por ahora" : ""}
        </p>}
        {filtrado && (
          <Link href="/eventos" className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
            Quitar filtros
          </Link>
        )}
      </div>

      {pagina && lista.length === 0 && !pagina.mas && !fallo && (
        <div className="mx-auto max-w-sm py-12 text-center">
          <CalendarX aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
          <h3 className="mt-3 text-lg font-semibold">{filtrado ? "No hay coincidencias" : "Aún no hay eventos por venir"}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {filtrado ? "Prueba con menos filtros u otra ciudad." : "Publica el primero: tus fechas aparecerán aquí y en tu perfil."}
          </p>
          <Link href="/perfil/agenda?nuevo=1" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-foreground px-5 text-sm font-semibold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            Publicar un evento
          </Link>
        </div>
      )}

      {lista.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map(e => <EventoCard key={e.id} evento={e} />)}
        </ul>
      )}

      <div className="mt-6 space-y-3 text-center">
        {fallo && <p role="alert" className="text-sm text-destructive">
          {pagina ? "No pudimos cargar más eventos. Los que ya ves siguen aquí." : "No pudimos cargar la agenda. Esto no significa que no haya eventos."}
        </p>}
        {(fallo || pagina?.mas) && (
          <button type="button" disabled={cargando} onClick={() => void cargarMas()} className={BOTON}>
            {cargando ? "Cargando…" : fallo ? "Reintentar" : "Cargar más eventos"}
          </button>
        )}
      </div>
    </section>
  )
}
