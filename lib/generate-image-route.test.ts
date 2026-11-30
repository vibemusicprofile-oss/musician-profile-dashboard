import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { contexto, limite } = vi.hoisted(() => ({ contexto: vi.fn(), limite: vi.fn() }))
vi.mock("@/lib/server-auth", () => ({ getAuthenticatedContext: contexto }))
vi.mock("@/lib/rate-limit", async importOriginal => ({
  ...await importOriginal<typeof import("./rate-limit")>(),
  checkAuthenticatedRateLimit: limite,
}))

import { POST } from "../app/api/generate-image/route"

const MODELO = "proveedor/modelo-vigente"
const fetchMock = vi.fn()
const pedir = (cuerpo: unknown = { prompt: "escenario", output: "file" }) => POST(new Request(
  "https://example.test/api/generate-image",
  { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }))

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock)
  vi.stubEnv("TOGETHER_API_KEY", "clave-ficticia")
  vi.stubEnv("TOGETHER_IMAGE_MODEL", MODELO)
  vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.spyOn(console, "error").mockImplementation(() => {})
  vi.spyOn(console, "log").mockImplementation(() => {})
  contexto.mockResolvedValue({ user: { id: "usuario" }, supabase: {} })
  limite.mockResolvedValue({ permitido: true, restantes: 9, reintentarEn: 0 })
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.resetAllMocks() })

describe("generación de imágenes", () => {
  it.each([
    ["sin clave", "TOGETHER_API_KEY", ""],
    ["sin modelo", "TOGETHER_IMAGE_MODEL", "  "],
    ["con la variante gratuita retirada", "TOGETHER_IMAGE_MODEL", "black-forest-labs/FLUX.1-schnell-Free"],
    ["con schnell retirado", "TOGETHER_IMAGE_MODEL", "black-forest-labs/FLUX.1-schnell"],
  ])("queda apagada %s, sin consumir cupo ni salir a la red", async (_caso, variable, valor) => {
    vi.stubEnv(variable, valor)
    expect((await pedir()).status).toBe(503)
    expect(limite).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("con el cupo agotado no gasta en el proveedor", async () => {
    limite.mockResolvedValue({ permitido: false, restantes: 0, reintentarEn: 40 })
    expect((await pedir()).status).toBe(429)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("pide el modelo configurado y entrega un PNG válido", async () => {
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])
    fetchMock.mockResolvedValue(Response.json({ data: [{ b64_json: png.toString("base64") }] }))
    const respuesta = await pedir()
    expect(respuesta.status).toBe(200)
    expect(respuesta.headers.get("content-type")).toBe("image/png")
    expect(Buffer.from(await respuesta.arrayBuffer())).toEqual(png)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ model: MODELO, n: 1 })
  })

  it.each([
    ["rechazo del proveedor", () => Promise.resolve(new Response("contenido sensible", { status: 400 }))],
    ["tiempo agotado", () => Promise.reject(new DOMException("tardó", "TimeoutError"))],
    ["respuesta que no es JSON", () => Promise.resolve(new Response("<html>"))],
    ["respuesta sin imagen", () => Promise.resolve(Response.json({ data: [] }))],
    ["archivo que no es PNG", () => Promise.resolve(Response.json({ data: [{ b64_json: btoa("no soy un png") }] }))],
  ])("%s: responde un error genérico", async (_caso, respuestaProveedor) => {
    fetchMock.mockImplementation(respuestaProveedor)
    const respuesta = await pedir()
    expect(respuesta.status).toBe(500)
    expect(await respuesta.json()).toEqual({ error: "No se pudo generar la imagen." })
  })
})
