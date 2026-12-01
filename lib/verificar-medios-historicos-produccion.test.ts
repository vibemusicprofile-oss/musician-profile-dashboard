import { describe, expect, it } from "vitest"
import {
  EXPECTED_OBJECT_COUNT,
  PRODUCTION_ORIGIN,
  parseInventory,
  verifyHistoricalInventory,
} from "../scripts/verificar-medios-historicos-produccion.mjs"

const inventory = Array.from({ length: EXPECTED_OBJECT_COUNT }, (_, index) =>
  index < 16 ? `images/opaque-${index}.png` : `audio/opaque-${index}.mp3`).join("\n")

describe("verificador privado de medios históricos", () => {
  it("mide denegación anónima de cada key y aplica proxy sólo a imágenes en el origen allowlisted", async () => {
    const requests: URL[] = []
    const fetchMock = async (input: URL | RequestInfo, init?: RequestInit) => {
      const url = new URL(input.toString())
      requests.push(url)
      expect(url.origin).toBe(PRODUCTION_ORIGIN)
      expect(init?.redirect).toBe("manual")
      return new Response(null, { status: 404 })
    }

    const result = await verifyHistoricalInventory(inventory, fetchMock)
    expect(result).toEqual({ objectCount: 32, checks: 48, failures: 0, ok: true })
    expect(requests.filter(url => url.pathname.startsWith("/api/media/")).length).toBe(32)
    expect(requests.filter(url => url.pathname === "/api/image-proxy").length).toBe(16)
    expect(requests.every(url => !url.hostname.includes("staging") && !url.hostname.includes("localhost"))).toBe(true)
  })

  it.each([
    [200, { "content-type": "text/html" }, "<!doctype html><title>Ok</title>"],
    [302, { location: "https://elsewhere.invalid/object" }, null],
    [500, {}, null],
    [503, {}, null],
  ])("falla cerrada ante status %s", async (status, headers, body) => {
    const fetchMock = async () => new Response(body, { status, headers })
    const result = await verifyHistoricalInventory(inventory, fetchMock)
    expect(result.ok).toBe(false)
    expect(result.failures).toBeGreaterThan(0)
  })

  it("falla cerrada ante fallo de transporte", async () => {
    const result = await verifyHistoricalInventory(inventory, async () => { throw new Error("offline") })
    expect(result.ok).toBe(false)
    expect(result.failures).toBe(48)
  })

  it("requiere exactamente 32 keys únicas y no acepta URLs ni query strings", () => {
    expect(() => parseInventory(inventory.split("\n").slice(1).join("\n"))).toThrow("conteo_invalido")
    expect(() => parseInventory(`${inventory}\nimages/extra.png`)).toThrow("conteo_invalido")
    const duplicated = inventory.split("\n")
    duplicated[duplicated.length - 1] = duplicated[0]
    expect(() => parseInventory(duplicated.join("\n"))).toThrow("duplicados")
    expect(() => parseInventory(inventory.replace("images/opaque-0.png", "https://arbitrary.invalid/a"))).toThrow("key_invalida")
    expect(() => parseInventory(inventory.replace("images/opaque-0.png", "images/opaque-0.png?next=x"))).toThrow("key_invalida")
  })
})
