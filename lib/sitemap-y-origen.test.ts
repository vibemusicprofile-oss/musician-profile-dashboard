import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { paginas, canciones, logError, gt } = vi.hoisted(() => ({
  paginas: [] as { data: unknown; error: unknown }[],
  canciones: [] as { data: unknown; error: unknown }[],
  logError: vi.fn(),
  gt: vi.fn(),
}))
vi.mock("@/lib/log", () => ({ logError, logWarn: vi.fn() }))
vi.mock("@/lib/supabase-server", () => ({
  createServerSupabase: () => ({
    from: (tabla: string) => {
      const consulta: Record<string, unknown> = {
        then: (resolver: (valor: unknown) => void) => resolver((tabla === "music_feed" ? canciones : paginas).shift() ?? { data: [], error: null }),
      }
      for (const metodo of ["select", "not", "order", "limit", "eq"]) consulta[metodo] = () => consulta
      consulta.gt = (...args: unknown[]) => { gt(...args); return consulta }
      return consulta
    },
  }),
}))

import sitemap from "../app/sitemap"
import { normalizarOrigen } from "./site"

const perfil = (username: string, is_suspended = false) => ({ username, is_suspended, profile_blocks: [{ id: 1 }] })
const rutas = async () => (await sitemap()).map(entrada => new URL(entrada.url).pathname)

beforeEach(() => { paginas.length = 0; canciones.length = 0 })
afterEach(() => vi.clearAllMocks())

describe("sitemap", () => {
  it("incluye perfiles publicados y excluye suspendidos", async () => {
    paginas.push({ data: [perfil("ana"), perfil("suspendida", true)], error: null })
    const salida = await rutas()
    expect(salida).toContain("/ana")
    expect(salida).not.toContain("/suspendida")
    expect(logError).not.toHaveBeenCalled()
  })

  it("recorre todas las páginas aunque el servidor recorte cada respuesta", async () => {
    paginas.push({ data: [perfil("ana")], error: null }, { data: [perfil("beto")], error: null })
    expect(await rutas()).toEqual(expect.arrayContaining(["/ana", "/beto"]))
    expect(gt.mock.calls).toEqual([["username", "ana"], ["username", "beto"]])
  })

  it("si la consulta devuelve error, sirve lo estático y lo registra", async () => {
    paginas.push({ data: null, error: { message: "caída" } })
    const salida = await rutas()
    expect(salida).toContain("/legal")
    expect(logError).toHaveBeenCalledOnce()
  })

  it("si falla una página intermedia, conserva lo leído y lo registra", async () => {
    paginas.push({ data: [perfil("ana")], error: null }, { data: null, error: { message: "caída" } })
    expect(await rutas()).toContain("/ana")
    expect(logError).toHaveBeenCalledOnce()
  })

  it("lista las canciones, y si fallan conserva los perfiles", async () => {
    paginas.push({ data: [perfil("ana")], error: null })
    canciones.push({ data: [{ id: "c1" }], error: null })
    expect(await rutas()).toEqual(expect.arrayContaining(["/ana", "/cancion/c1", "/musica", "/eventos"]))
    paginas.push({ data: [perfil("ana")], error: null })
    canciones.push({ data: null, error: { message: "caída" } })
    expect(await rutas()).toContain("/ana")
    expect(logError).toHaveBeenCalledOnce()
  })
})

describe("origen del sitio", () => {
  it.each([
    ["https://vibe.example/", "https://vibe.example"],
    ["https://vibe.example//", "https://vibe.example"],
    [" https://vibe.example/ruta?x=1 ", "https://vibe.example"],
    ["http://vibe.example", "https://vibe.example"],
    ["http://127.0.0.1:3070/", "http://127.0.0.1:3070"],
    ["http://localhost:3000", "http://localhost:3000"],
  ])("normaliza %s", (entrada, esperado) => expect(normalizarOrigen(entrada)).toBe(esperado))

  it.each([undefined, "", "vibe.example", "javascript:alert(1)", "ftp://vibe.example", "https://u:p@vibe.example"])(
    "rechaza %s", entrada => expect(normalizarOrigen(entrada)).toBe("http://localhost:3000"))
})
