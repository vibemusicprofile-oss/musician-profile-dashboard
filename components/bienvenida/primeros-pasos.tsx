"use client"

import { useEffect, useState } from "react"
import Link from "@/components/link"
import { Check, ChevronRight } from "lucide-react"
import type { Block } from "@/lib/blocks"
import { FOLLOW_GOAL, welcomeSteps, type WelcomeFacts, type WelcomeStepId } from "@/lib/editor-guide"
import { bienvenidaOculta, leerDatosDeBienvenida, ocultarBienvenida } from "@/lib/bienvenida"
import { supabase } from "@/lib/supabase"

// Sin `href`, el paso se completa en el propio editor.
const PASOS: Record<WelcomeStepId, { titulo: string; ayuda: string; href?: string }> = {
  photo: { titulo: "Pon tu foto", ayuda: "Es lo primero que ven al buscarte." },
  role: { titulo: "Elige tu rol", ayuda: "Así apareces en el directorio.", href: "/perfil/config#musician-roles-label" },
  city: { titulo: "Indica tu ciudad", ayuda: "Para shows y colaboraciones cerca de ti." },
  song: { titulo: "Sube tu primera canción", ayuda: "Al publicar, también llega al feed." },
  follow: { titulo: "Sigue a tres músicos", ayuda: "Sus novedades aparecen en Siguiendo.", href: "/explorar" },
  evidence: { titulo: "Registra una huella", ayuda: "Deja constancia de la fecha de una canción publicada.", href: "/perfil/legal" },
}

const ENLACE = "flex min-h-14 w-full items-center gap-3 rounded-xl border border-border px-3 py-2 text-left hover:border-primary/60 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"

/** Lista de bienvenida del editor. Desaparece al completarla o al ocultarla. */
export function PrimerosPasos({ profileId, blocks, publishing, onSelectBlock, onAddSong, onBeforeNavigate }: {
  profileId: string
  blocks: Block[]
  publishing: boolean
  onSelectBlock: (id: string) => void
  onAddSong: () => void
  onBeforeNavigate: () => boolean
}) {
  const [cuenta, setCuenta] = useState<{ userId: string; datos: WelcomeFacts } | null>(null)

  useEffect(() => {
    // Publicar registra las huellas al final: se vuelve a leer cuando termina.
    if (publishing) return
    let vigente = true
    async function cargar() {
      const { data } = await supabase.auth.getUser()
      if (!vigente || !data.user || bienvenidaOculta(data.user)) return
      const datos = await leerDatosDeBienvenida(profileId)
      if (vigente) setCuenta({ userId: data.user.id, datos })
    }
    // Es una ayuda: si no se puede calcular, el editor sigue sin ella.
    void cargar().catch(() => {})
    return () => { vigente = false }
  }, [profileId, publishing])

  if (!cuenta) return null
  const pasos = welcomeSteps(blocks, cuenta.datos)
  const hechos = pasos.filter(paso => paso.done).length
  if (hechos === pasos.length) return null

  return (
    <section aria-labelledby="bienvenida-titulo" className="mx-auto mb-6 max-w-5xl rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="bienvenida-titulo" className="text-base font-semibold">Haz que te encuentren</h2>
        <div className="flex items-center gap-3">
          <p className="text-sm text-muted-foreground">{hechos} de {pasos.length} listos</p>
          <button type="button"
            onClick={() => { setCuenta(null); void ocultarBienvenida(cuenta.userId).catch(() => {}) }}
            className="min-h-11 rounded-lg px-2 text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
            No volver a mostrar
          </button>
        </div>
      </div>
      <ol className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
        {pasos.map(paso => {
          const { titulo, ayuda, href } = PASOS[paso.id]
          const avance = paso.id === "follow" && !paso.done && cuenta.datos.following > 0
            ? `Llevas ${cuenta.datos.following} de ${FOLLOW_GOAL}.` : ayuda
          const contenido = <>
            <span aria-hidden="true" className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
              paso.done ? "bg-foreground text-background" : "border border-border"}`}>
              {paso.done && <Check className="size-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{titulo}{paso.done && <span className="sr-only">: listo</span>}</span>
              {!paso.done && <span className="block text-xs leading-relaxed text-muted-foreground">{avance}</span>}
            </span>
            {!paso.done && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
          </>
          return (
            <li key={paso.id}>
              {paso.done ? <div className="flex min-h-9 items-center gap-3 px-3 sm:min-h-14">{contenido}</div>
                : href ? <Link href={href} className={ENLACE}
                    onNavigate={event => { if (!onBeforeNavigate()) event.preventDefault() }}>{contenido}</Link>
                : <button type="button" className={ENLACE}
                    onClick={() => paso.blockId ? onSelectBlock(paso.blockId) : paso.id === "song" && onAddSong()}>{contenido}</button>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
