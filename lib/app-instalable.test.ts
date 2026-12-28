import { afterEach, describe, expect, it, vi } from "vitest"
import { modoDeInstalacion } from "./app-instalable"

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0"
const ANDROID = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36"
const modo = (userAgent: string, hayDialogo = false, instalada = false) => modoDeInstalacion({ userAgent, hayDialogo, instalada })

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

describe("aviso para instalar", () => {
  it("sólo se ofrece donde se puede instalar", () => {
    expect(modo(ANDROID, true)).toBe("navegador")
    expect(modo(ANDROID)).toBeNull()
    expect(modo(IPHONE)).toBe("iphone")
    expect(modo(INSTAGRAM)).toBeNull()
  })

  it("calla si ya se está usando instalada", () => {
    expect(modo(ANDROID, true, true)).toBeNull()
    expect(modo(IPHONE, false, true)).toBeNull()
  })

  it("guarda el evento del navegador, lo usa una sola vez y recuerda la instalación", async () => {
    const ventana = Object.assign(new EventTarget(), {
      matchMedia: () => ({ matches: false }),
      localStorage: { datos: new Map<string, string>(), getItem(k: string) { return this.datos.get(k) ?? null }, setItem(k: string, v: string) { this.datos.set(k, v) } },
    })
    vi.stubGlobal("window", ventana)
    vi.stubGlobal("navigator", { userAgent: ANDROID })
    const app = await import("./app-instalable")
    const parar = app.escucharInstalacion()
    const cambios = vi.fn()
    app.suscribirInstalacion(cambios)

    const prompt = vi.fn(async () => {})
    const evento = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: "dismissed" }) })
    ventana.dispatchEvent(evento)
    expect(evento.defaultPrevented).toBe(true)
    expect(app.leerModoDeInstalacion()).toBe("navegador")

    await app.instalarApp()
    await app.instalarApp()
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(app.leerModoDeInstalacion()).toBeNull()
    // Cerrar el diálogo nativo no equivale a «No mostrar más».
    expect(app.avisoInstalar.getSnapshot()).toBe("visible")

    ventana.dispatchEvent(new Event("appinstalled"))
    expect(app.avisoInstalar.getSnapshot()).toBe("descartado")
    expect(cambios).toHaveBeenCalledTimes(3)
    parar()
  })
})
