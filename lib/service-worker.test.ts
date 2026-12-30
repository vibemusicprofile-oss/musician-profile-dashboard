import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import { describe, expect, it, vi } from "vitest"

const ORIGEN = "https://vibe.test"
const CODIGO = readFileSync("public/sw.js", "utf8")

type Respuesta = { status: number; type: string; redirected: boolean; headers: Headers; clone: () => Respuesta }
const respuesta = (cache: string, extra: Partial<Respuesta> = {}): Respuesta => {
  const base: Respuesta = { status: 200, type: "basic", redirected: false, headers: new Headers({ "Cache-Control": cache }), clone: () => base, ...extra }
  return base
}

/** Ejecuta public/sw.js tal cual, con un almacén en memoria. */
function instalar(red: () => Promise<Respuesta>, version = "abc") {
  const oyentes = new Map<string, (event: unknown) => void>()
  const almacenes = new Map<string, Map<string, unknown>>()
  const clave = (peticion: { url: string } | string) => new URL(typeof peticion === "string" ? peticion : peticion.url, ORIGEN).href
  const abrir = async (nombre: string) => {
    const datos = almacenes.get(nombre) ?? new Map<string, unknown>()
    almacenes.set(nombre, datos)
    return {
      add: async (peticion: { url: string }) => { datos.set(clave(peticion), "sin conexión") },
      match: async (peticion: { url: string } | string) => datos.get(clave(peticion)),
      put: async (peticion: { url: string }, valor: unknown) => { datos.set(clave(peticion), valor) },
      keys: async () => [...datos.keys()].map(url => ({ url })),
      delete: async (peticion: { url: string }) => datos.delete(clave(peticion)),
    }
  }
  const fetch = vi.fn(red)
  runInNewContext(CODIGO, {
    self: { location: { href: `${ORIGEN}/sw.js?v=${version}`, origin: ORIGEN }, addEventListener: (tipo: string, fn: (event: unknown) => void) => oyentes.set(tipo, fn) },
    caches: { open: abrir, keys: async () => [...almacenes.keys()], delete: async (nombre: string) => almacenes.delete(nombre) },
    Request: class { url: string; constructor(url: string) { this.url = new URL(url, ORIGEN).href } },
    Response: { error: () => "error de red" },
    URL, fetch, setTimeout: (seguir: () => void) => seguir(),
  })
  async function emitir(tipo: string, datos: object = {}) {
    const esperas: Promise<unknown>[] = []
    let contestada: Promise<unknown> | undefined
    oyentes.get(tipo)!({ ...datos, waitUntil: (p: Promise<unknown>) => esperas.push(p), respondWith: (p: Promise<unknown>) => { contestada = p } })
    const resultado = await contestada
    await Promise.all(esperas)
    return { interceptada: contestada !== undefined, resultado }
  }
  const pedir = (ruta: string, extra: object = {}) =>
    emitir("fetch", { request: { url: new URL(ruta, ORIGEN).href, method: "GET", mode: "cors", headers: new Headers(), ...extra } })
  const guardado = () => [...almacenes.values()].flatMap(datos => [...datos.keys()])
  return { emitir, pedir, guardado, almacenes, abrir, fetch }
}

const INMUTABLE = "public,max-age=31536000,immutable"

describe("service worker", () => {
  it.each([
    ["una ruta de API", "/api/health", {}],
    ["una API abierta como página", "/api/account/export", { mode: "navigate" }],
    ["un medio privado", "/api/media/audio/tema.mp3", { mode: "no-cors" }],
    ["los datos de navegación de Next", "/perfil/mensajes?_rsc=abc", {}],
    ["una imagen pública", "/icon-192.png", { mode: "no-cors" }],
    ["Supabase", "https://ejemplo.supabase.co/rest/v1/profiles", {}],
    ["un audio de otro origen", "https://ejemplo.r2.dev/audio/tema.mp3", { mode: "no-cors" }],
    ["un envío", "/_next/static/chunks/a.js", { method: "POST" }],
    ["un tramo de archivo", "/_next/static/media/a.mp4", { headers: new Headers({ range: "bytes=0-1" }) }],
  ])("no toca %s", async (_caso, ruta, extra) => {
    const sw = instalar(async () => respuesta(INMUTABLE))
    expect((await sw.pedir(ruta, extra)).interceptada).toBe(false)
    expect(sw.guardado()).toEqual([])
  })

  it("entrega las páginas desde la red y no las guarda aunque se declaren inmutables", async () => {
    const pagina = respuesta(INMUTABLE)
    const sw = instalar(async () => pagina)
    expect((await sw.pedir("/perfil/mensajes", { mode: "navigate" })).resultado).toBe(pagina)
    expect(sw.guardado()).toEqual([])
  })

  it("insiste cuando Cloudflare corta la página, sin insistir para siempre", async () => {
    const cortada = respuesta("no-store", { status: 503 }), buena = respuesta("no-store")
    const intentos = [cortada, buena]
    const sw = instalar(async () => intentos.shift()!)
    expect((await sw.pedir("/musica", { mode: "navigate" })).resultado).toBe(buena)
    const caido = instalar(async () => cortada)
    expect((await caido.pedir("/musica", { mode: "navigate" })).resultado).toBe(cortada)
    expect(caido.fetch).toHaveBeenCalledTimes(3)
    const propio = instalar(async () => respuesta("no-store", { status: 503, headers: new Headers({ "Retry-After": "60" }) }))
    await propio.pedir("/musica", { mode: "navigate" })
    expect(propio.fetch).toHaveBeenCalledTimes(1)
  })

  it("sin red muestra sólo la página sin conexión", async () => {
    const sw = instalar(async () => { throw new TypeError("sin red") })
    await sw.emitir("install")
    expect((await sw.pedir("/dashboard", { mode: "navigate" })).resultado).toBe("sin conexión")
    expect(sw.guardado()).toEqual([`${ORIGEN}/sin-conexion.html`])
  })

  it("reutiliza un archivo con huella sin volver a pedirlo", async () => {
    const sw = instalar(async () => respuesta(INMUTABLE))
    await sw.pedir("/_next/static/chunks/a1b2.js")
    await sw.pedir("/_next/static/chunks/a1b2.js")
    expect(sw.fetch).toHaveBeenCalledTimes(1)
  })

  it.each([
    ["sin declararse inmutable", respuesta("no-store")],
    ["con error", respuesta(INMUTABLE, { status: 404 })],
    ["tras una redirección", respuesta(INMUTABLE, { redirected: true })],
    ["opaca", respuesta(INMUTABLE, { type: "opaque" })],
  ])("no guarda una respuesta %s", async (_caso, valor) => {
    const sw = instalar(async () => valor)
    expect((await sw.pedir("/_next/static/chunks/a.js")).resultado).toBe(valor)
    expect(sw.guardado()).toEqual([])
  })

  it("al activarse borra sólo los almacenes de versiones anteriores", async () => {
    const sw = instalar(async () => respuesta(INMUTABLE), "nueva")
    await sw.abrir("vibe-app-vieja")
    await sw.abrir("ajeno")
    await sw.emitir("install")
    await sw.emitir("activate")
    expect([...sw.almacenes.keys()].sort()).toEqual(["ajeno", "vibe-app-nueva"])
  })

  it("no crece sin límite y conserva la página sin conexión", async () => {
    const sw = instalar(async () => respuesta(INMUTABLE))
    await sw.emitir("install")
    for (let i = 0; i < 205; i++) await sw.pedir(`/_next/static/chunks/${i}.js`)
    expect(sw.guardado()).toHaveLength(201)
    expect(sw.guardado()).toContain(`${ORIGEN}/sin-conexion.html`)
    expect(sw.guardado()).not.toContain(`${ORIGEN}/_next/static/chunks/0.js`)
  })
})
