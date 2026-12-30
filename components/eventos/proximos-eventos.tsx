"use client"

import { useEffect, useState } from "react"
import { EventoCard } from "@/components/eventos/evento-card"
import { EVENTOS_EN_PERFIL, proximosEventosDePerfil, type Evento } from "@/lib/eventos"
import { supabase } from "@/lib/supabase"

/**
 * Sección del perfil público: los próximos cinco eventos del artista. No pinta
 * nada mientras carga, si no hay eventos o si la lectura falla: una agenda que
 * no se pudo leer no debe verse como "este artista no toca".
 */
export function ProximosEventos({ profileId, username }: { profileId: string; username: string }) {
  const [eventos, setEventos] = useState<Evento[]>([])
  useEffect(() => {
    const control = new AbortController()
    proximosEventosDePerfil(supabase, profileId, EVENTOS_EN_PERFIL, control.signal)
      .then(lista => { if (!control.signal.aborted) setEventos(lista) })
      .catch(() => { if (!control.signal.aborted) setEventos([]) })
    return () => control.abort()
  }, [profileId])

  if (eventos.length === 0) return null
  return (
    <section aria-labelledby={`proximos-eventos-${username}`} className="mx-auto w-full max-w-3xl px-4 py-6">
      <h2 id={`proximos-eventos-${username}`} className="text-lg font-semibold">Próximos eventos</h2>
      <ul className="mt-3 grid grid-cols-1 gap-3">
        {eventos.map(e => <EventoCard key={e.id} evento={e} />)}
      </ul>
    </section>
  )
}
