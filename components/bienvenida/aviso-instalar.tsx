"use client"

import { useSyncExternalStore } from "react"
import { avisoInstalar, instalarApp, leerModoDeInstalacion, suscribirInstalacion } from "@/lib/app-instalable"
import { SITE_NAME } from "@/lib/site"

const ACCION = "min-h-11 rounded-lg px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary"

/** Sólo aparece si este navegador puede instalar la app y no se descartó antes. */
export function AvisoInstalar() {
  const modo = useSyncExternalStore(suscribirInstalacion, leerModoDeInstalacion, () => null)
  const estado = useSyncExternalStore(avisoInstalar.subscribe, avisoInstalar.getSnapshot, avisoInstalar.getServerSnapshot)
  if (!modo || estado === "descartado") return null

  return (
    <aside aria-label="Instalar la app" className="mx-auto mb-6 flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border border-border bg-card px-4 py-3">
      <p className="min-w-0 flex-1 basis-60 text-sm leading-relaxed">
        {modo === "navegador" ? `Ten ${SITE_NAME} en tu pantalla de inicio, sin pasar por el navegador.`
          : `Para tener ${SITE_NAME} en tu iPhone, abre el menú Compartir y elige «Agregar a inicio».`}
      </p>
      <div className="flex gap-1">
        {modo === "navegador" && <button type="button" onClick={() => void instalarApp().catch(() => {})}
          className={`${ACCION} bg-primary text-primary-foreground`}>Instalar</button>}
        <button type="button" onClick={() => avisoInstalar.set("descartado")}
          className={`${ACCION} text-muted-foreground hover:text-foreground`}>No mostrar más</button>
      </div>
    </aside>
  )
}
