import { describe, expect, it } from "vitest"
import { availableProviders, isEmailCode, normalizeEmailCode, parseAuthProviders } from "./auth-providers"
import { safeInternalPath } from "./safe-redirect"

describe("proveedores de acceso", () => {
  it("sin configuración no ofrece ninguno", () => {
    expect(parseAuthProviders(undefined)).toEqual([])
    expect(parseAuthProviders("")).toEqual([])
  })
  it("acepta sólo los conocidos, sin repetir y en el orden dado", () => {
    expect(parseAuthProviders(" Spotify,google,google, github ,toString")).toEqual(["spotify", "google"])
  })
})

describe("proveedores habilitados en Supabase", () => {
  it("muestra sólo lo que está configurado y además habilitado", () => {
    expect(availableProviders(["google", "spotify"], { external: { google: true, spotify: false, facebook: true } })).toEqual(["google"])
  })
  it("ante una respuesta inesperada no muestra ninguno", () => {
    for (const settings of [null, {}, { external: null }, "x"]) expect(availableProviders(["google"], settings)).toEqual([])
  })
})

describe("código por correo", () => {
  it("admite el código pegado con espacios y rechaza lo que no es un código", () => {
    expect(normalizeEmailCode(" 123 456 ")).toBe("123456")
    expect(isEmailCode("123456")).toBe(true)
    expect(isEmailCode("12345")).toBe(false)
    expect(isEmailCode("12345a")).toBe(false)
  })
})

describe("destino tras el acceso", () => {
  it("conserva rutas internas", () => {
    expect(safeInternalPath("/perfil/config?a=1#x")).toBe("/perfil/config?a=1#x")
  })
  it("descarta todo lo que pueda salir del sitio", () => {
    for (const value of [null, "", "https://otro.pe", "//otro.pe", "/\\otro.pe", "/ruta\n", "javascript:alert(1)"]) {
      expect(safeInternalPath(value)).toBe("/dashboard")
    }
  })
})
