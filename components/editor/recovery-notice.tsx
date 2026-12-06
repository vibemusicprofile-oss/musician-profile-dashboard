"use client"

import { useState } from "react"
import type { LocalDraft } from "@/lib/local-draft"

const BOTON = "min-h-11 rounded-xl px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"

/** Ofrece la copia local. Nada cambia hasta que la persona elige. */
export function RecoveryNotice({ draft, serverDraftChanged, catalogChanged, onRecover, onDiscard }: {
  draft: LocalDraft
  serverDraftChanged: boolean
  catalogChanged: boolean
  onRecover: () => void
  onDiscard: () => void
}) {
  const [confirmingDiscard, setConfirmingDiscard] = useState(false)
  const when = new Date(draft.savedAt).toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" })
  return (
    <section aria-labelledby="recuperar-titulo" className="mx-auto mb-6 max-w-5xl space-y-3 rounded-2xl border border-primary/50 bg-card p-4 sm:p-5">
      <h2 id="recuperar-titulo" className="text-base font-semibold">Encontramos cambios sin guardar</h2>
      <p className="text-sm leading-relaxed">
        Son del {when}, en este dispositivo. Si los recuperas, se guardarán en tu borrador y tu página pública
        seguirá igual hasta que publiques. Los archivos que no llegaste a publicar hay que elegirlos otra vez.
      </p>
      {serverDraftChanged && <p className="text-sm font-medium">
        Tu contenido guardado cambió después de esa copia. Al recuperarla reemplazarás los bloques que ves ahora.
      </p>}
      {catalogChanged && <p className="text-sm font-medium">
        Sólo se recuperarán los bloques: tus productos y servicios quedarán como están ahora.
      </p>}
      <div className="flex flex-wrap gap-2">
        {confirmingDiscard ? (
          <>
            <button type="button" onClick={onDiscard} className={`${BOTON} border border-destructive text-destructive`}>Sí, descartar la copia</button>
            <button type="button" onClick={() => setConfirmingDiscard(false)} className={`${BOTON} border border-border`}>Conservarla</button>
          </>
        ) : (
          <>
            <button type="button" onClick={onRecover} className={`${BOTON} bg-foreground text-background`}>Recuperar cambios</button>
            <button type="button" onClick={() => setConfirmingDiscard(true)} className={`${BOTON} border border-border`}>Descartar</button>
          </>
        )}
      </div>
    </section>
  )
}
