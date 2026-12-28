"use client"

import { useEffect } from "react"
import { escucharInstalacion } from "@/lib/app-instalable"

/** Registra public/sw.js en producción. Sin soporte, o si falla, la web sigue igual. */
export function RegistroServiceWorker() {
  useEffect(escucharInstalacion, [])
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    if (process.env.NODE_ENV !== "production") {
      // `next start` y `next dev` comparten puerto en local: el de producción
      // no debe quedarse atendiendo al servidor de desarrollo.
      void navigator.serviceWorker.getRegistrations()
        .then(todos => Promise.all(todos.map(registro => registro.unregister()))).catch(() => {})
      return
    }
    // La versión en la URL hace que cada despliegue instale el suyo.
    const version = encodeURIComponent(process.env.APP_VERSION ?? "")
    void navigator.serviceWorker.register(`/sw.js?v=${version}`, { scope: "/", updateViaCache: "none" }).catch(() => {})
  }, [])
  return null
}
