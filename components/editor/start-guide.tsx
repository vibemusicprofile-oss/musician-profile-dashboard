"use client"

import { Check } from "lucide-react"
import { EDITOR_TEMPLATES, guideSteps, type EditorTemplate, type GuideStepId } from "@/lib/editor-guide"
import type { Block } from "@/lib/blocks"

const TEXTOS: Record<GuideStepId, { title: string; hint: string; action?: string }> = {
  identity: { title: "Completa tu identidad", hint: "Nombre y foto de perfil.", action: "Ir a tu identidad" },
  sample: { title: "Sube una muestra", hint: "Una canción, una foto o un video de tu trabajo.", action: "Ir a tu muestra" },
  contact: { title: "Elige cómo contactarte", hint: "WhatsApp, Telegram o correo.", action: "Ir a tu contacto" },
  publish: { title: "Publica tu perfil", hint: "Tu borrador se guarda solo. Tu página cambia únicamente al publicar." },
}

/** Se muestra hasta la primera publicación. */
export function StartGuide({ blocks, canChooseTemplate, onTemplate, onSelectBlock, onAddSample, onDismiss }: {
  blocks: Block[]
  canChooseTemplate: boolean
  onTemplate: (template: EditorTemplate) => void
  onSelectBlock: (id: string) => void
  onAddSample: () => void
  onDismiss: () => void
}) {
  const steps = guideSteps(blocks, false)
  const done = steps.filter(step => step.done).length

  return (
    <section aria-labelledby="guia-titulo" className="mx-auto mb-6 max-w-5xl rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="guia-titulo" className="text-base font-semibold">Prepara tu primera publicación</h2>
        <div className="flex items-center gap-3">
          <p role="status" className="text-sm text-muted-foreground">{done} de {steps.length} pasos</p>
          <button type="button" onClick={onDismiss}
            className="min-h-11 rounded-lg px-3 text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
            Ocultar guía
          </button>
        </div>
      </div>

      {canChooseTemplate && (
        <div role="group" aria-labelledby="plantillas-titulo" className="mt-3">
          <h3 id="plantillas-titulo" className="text-sm font-medium">Empieza con una plantilla. Podrás cambiar todo después.</h3>
          <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {EDITOR_TEMPLATES.map(template => (
              <li key={template.id}>
                <button type="button" onClick={() => onTemplate(template)}
                  className="h-full w-full rounded-xl border border-border p-3 text-left hover:border-primary/60 hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary">
                  <span className="block text-sm font-semibold">{template.label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{template.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => {
          const text = TEXTOS[step.id]
          return (
            <li key={step.id} className="flex gap-3">
              <span aria-hidden="true" className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                step.done ? "bg-foreground text-background" : "border border-border"}`}>
                {step.done ? <Check className="size-4" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{text.title}<span className="sr-only">{step.done ? ": listo" : ": pendiente"}</span></p>
                <p className="text-xs leading-relaxed text-muted-foreground">{text.hint}</p>
                {text.action && !step.done && (
                  <button type="button"
                    onClick={() => step.blockId ? onSelectBlock(step.blockId) : step.id === "sample" && onAddSample()}
                    className="min-h-11 text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">
                    {text.action}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
