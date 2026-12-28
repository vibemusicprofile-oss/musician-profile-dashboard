import { describe, expect, it } from "vitest"
import { storeContact } from "./store-contact"

describe("contacto para ofertas sin enlace propio", () => {
  it("usa el canal que publicó el artista", () => {
    expect(storeContact("luna", { contactUrl: "luna@ejemplo.com" })).toEqual({ href: "mailto:luna@ejemplo.com", external: true })
    expect(storeContact("luna", { contactUrl: "+51 900 000 000" })).toEqual({ href: "https://wa.me/51900000000", external: true })
  })

  it.each([
    ["sin hero", undefined],
    ["sin contacto", {}],
    ["contacto vacío", { contactUrl: "  " }],
    ["tipo inesperado", { contactUrl: 5 }],
    ["esquema peligroso", { contactUrl: "javascript:alert(1)" }],
  ])("lleva al perfil: %s", (_caso, hero) => {
    expect(storeContact("luna", hero)).toEqual({ href: "/luna", external: false })
  })
})
