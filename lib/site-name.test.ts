import { afterEach, describe, expect, it, vi } from "vitest"

// SITE_NAME se calcula al importar el módulo: cada caso lo reimporta con su entorno.
async function cargarNombre(valor: string | undefined): Promise<string> {
  vi.resetModules()
  if (valor === undefined) vi.stubEnv("NEXT_PUBLIC_SITE_NAME", undefined as unknown as string)
  else vi.stubEnv("NEXT_PUBLIC_SITE_NAME", valor)
  return (await import("./site")).SITE_NAME
}

afterEach(() => vi.unstubAllEnvs())

describe("SITE_NAME", () => {
  it("usa Vibe Matiz si la variable no existe", async () => {
    expect(await cargarNombre(undefined)).toBe("Vibe Matiz")
  })

  it("usa Vibe Matiz si la variable está vacía o sólo tiene espacios", async () => {
    expect(await cargarNombre("")).toBe("Vibe Matiz")
    expect(await cargarNombre("   ")).toBe("Vibe Matiz")
  })

  it("toma el valor configurado, recortado", async () => {
    expect(await cargarNombre("  Otra Marca ")).toBe("Otra Marca")
  })
})
