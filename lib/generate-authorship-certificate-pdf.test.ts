import { beforeEach, expect, it, vi } from "vitest"
const llamadas = vi.hoisted(() => ({ textos: [] as string[], imagenes: 0, enlaces: [] as string[], guardado: "" }))
vi.mock("jspdf", () => ({
  jsPDF: class {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } }
    text(t: string | string[]) { llamadas.textos.push(...(Array.isArray(t) ? t : [t])) }
    splitTextToSize(t: string) { return [t] }
    addImage() { llamadas.imagenes++ }
    link(_x: number, _y: number, _w: number, _h: number, o: { url: string }) { llamadas.enlaces.push(o.url) }
    save(nombre: string) { llamadas.guardado = nombre }
    setDrawColor() {} setLineWidth() {} rect() {} setTextColor() {} setFont() {} setFontSize() {}
    line() {} setFillColor() {} roundedRect() {}
  },
}))
import { certificateVerificationUrl, generateAuthorshipCertificatePdf } from "./generate-authorship-certificate-pdf"

const huella = "c".repeat(64)
const base = { artistName: "Artista Ficticia", songTitle: "Obra", fileHash: huella, registeredAt: "2026-12-28T07:30:00.000001Z" }
beforeEach(() => { llamadas.textos = []; llamadas.imagenes = 0; llamadas.enlaces = [] })

it("incluye número, huella de la entrada, enlace y QR de verificación", async () => {
  await generateAuthorshipCertificatePdf({ ...base, evidence: { seq: 42, entryHash: "d".repeat(64) } })
  const todo = llamadas.textos.join("\n")
  expect(todo).toContain("entrada N.º 42")
  expect(todo).toContain("d".repeat(64))
  expect(todo).toContain(certificateVerificationUrl(huella))
  expect(llamadas.enlaces).toEqual([certificateVerificationUrl(huella)])
  expect(llamadas.imagenes).toBe(1)
  expect(todo).toMatch(/No acredita identidad, autoría, titularidad/)
  expect(todo).toMatch(/INDECOPI, y no lo reemplaza/)
  expect(llamadas.guardado).toBe("constancia-huella-obra.pdf")
})

it("sin entrada en el libro sigue generando la constancia, sin QR", async () => {
  await generateAuthorshipCertificatePdf(base)
  expect(llamadas.imagenes).toBe(0)
  expect(llamadas.textos.join("\n")).not.toContain("Libro público")
})

it("el enlace sólo lleva la huella", () => {
  expect(certificateVerificationUrl(huella, "https://ejemplo.test")).toBe(`https://ejemplo.test/verificar?huella=${huella}`)
})
