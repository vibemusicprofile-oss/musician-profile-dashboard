"use client"

import { useEffect } from "react"
import { sendMetric } from "@/lib/metrics-client"

const STAY_MS = 5_000

/** Cuenta la visita si la persona se queda unos segundos con la página a la vista. */
export function ProfileVisit({ username }: { username: string }) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      clearTimeout(timer)
      if (document.visibilityState !== "visible") return
      timer = setTimeout(() => {
        document.removeEventListener("visibilitychange", schedule)
        void sendMetric("visita", username)
      }, STAY_MS)
    }
    schedule()
    document.addEventListener("visibilitychange", schedule)
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", schedule) }
  }, [username])
  return null
}
