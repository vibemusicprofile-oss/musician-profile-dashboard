import { createBrowserPreference } from "@/lib/browser-preference"

// Estado de instalación de la app. El navegador emite `beforeinstallprompt`
// una vez y muy temprano, así que se escucha desde el layout y se guarda aquí
// hasta que una pantalla quiera ofrecerlo.

export type EventoDeInstalacion = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}
/** "navegador": hay diálogo nativo. "iphone": sólo se puede explicar cómo. */
export type ModoDeInstalacion = "navegador" | "iphone" | null

export const avisoInstalar = createBrowserPreference<"visible" | "descartado">(
  "vibe-aviso-instalar", "visible", (valor): valor is "visible" | "descartado" => valor === "visible" || valor === "descartado",
)

let evento: EventoDeInstalacion | null = null
const interesados = new Set<() => void>()
const avisar = () => interesados.forEach(notificar => notificar())

/** Los navegadores embebidos de Instagram o Facebook no pueden instalar nada. */
export function modoDeInstalacion({ hayDialogo, instalada, userAgent }: {
  hayDialogo: boolean; instalada: boolean; userAgent: string
}): ModoDeInstalacion {
  if (instalada) return null
  if (hayDialogo) return "navegador"
  return /iPhone|iPod/.test(userAgent) && /Safari\//.test(userAgent) ? "iphone" : null
}

export function escucharInstalacion(): () => void {
  const guardar = (nuevo: Event) => {
    // Evita la barra automática de Chrome: lo ofrecemos nosotros, con calma.
    nuevo.preventDefault()
    evento = nuevo as EventoDeInstalacion
    avisar()
  }
  const instalada = () => { evento = null; avisoInstalar.set("descartado"); avisar() }
  window.addEventListener("beforeinstallprompt", guardar)
  window.addEventListener("appinstalled", instalada)
  return () => {
    window.removeEventListener("beforeinstallprompt", guardar)
    window.removeEventListener("appinstalled", instalada)
  }
}

export function suscribirInstalacion(notificar: () => void): () => void {
  interesados.add(notificar)
  return () => { interesados.delete(notificar) }
}

export const leerModoDeInstalacion = (): ModoDeInstalacion => modoDeInstalacion({
  hayDialogo: evento !== null,
  instalada: window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true,
  userAgent: navigator.userAgent,
})

/** Abre el diálogo nativo. Cada evento sirve una sola vez. */
export async function instalarApp(): Promise<void> {
  const actual = evento
  if (!actual) return
  evento = null
  try {
    await actual.prompt()
    await actual.userChoice
  } finally { avisar() }
}
