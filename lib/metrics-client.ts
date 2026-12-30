import { supabase } from "@/lib/supabase"

/** Escucha contada: medio minuto, o la mitad si la canción es más corta. */
export function listenThreshold(duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? Math.min(30, duration / 2) : 30
}

/** Quien pidió no ser medido (señal del navegador) no cuenta, tampoco en totales. */
function optedOut(): boolean {
  const signals = navigator as Navigator & { globalPrivacyControl?: boolean }
  return signals.globalPrivacyControl === true || navigator.doNotTrack === "1"
}

export async function sendMetric(tipo: "escucha" | "visita", valor: string): Promise<void> {
  try {
    if (optedOut()) return
    const { data } = await supabase.auth.getSession()
    await fetch("/api/metrica", {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
      },
      body: JSON.stringify({ tipo, valor }),
    })
  } catch { /* Una estadística perdida no se le muestra a nadie. */ }
}
