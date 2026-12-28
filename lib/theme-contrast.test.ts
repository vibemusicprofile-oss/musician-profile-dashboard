import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// El rojo anterior con texto blanco quedaba en 3,9:1 y las pruebas de axe
// tenían que excluir el contraste. Aquí se comprueban los pares de la paleta.

const css = readFileSync("app/globals.css", "utf8").replace(/\r\n/g, "\n")

function variables(selector: string): Record<string, string> {
  const inicio = css.indexOf(`\n${selector} {\n`)
  if (inicio < 0) throw new Error(`No existe ${selector}`)
  const bloque = css.slice(inicio, css.indexOf("\n}", inicio))
  return Object.fromEntries([...bloque.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]))
}

/** RGB lineal, recortado al rango que puede mostrar una pantalla sRGB. */
function rgbLineal(color: string): number[] {
  const hex = color.match(/^#([0-9a-f]{6})$/i)
  if (hex) {
    return [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16) / 255)
      .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  }
  const oklch = color.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)
  if (!oklch) throw new Error(`Color no reconocido: ${color}`)
  const [L, C, h] = oklch.slice(1).map(Number)
  const a = C * Math.cos((h * Math.PI) / 180)
  const b = C * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(v => Math.min(1, Math.max(0, v)))
}

function contraste(uno: string, otro: string): number {
  const [x, y] = [uno, otro].map(color => {
    const [r, g, b] = rgbLineal(color)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }).sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

const oscuro = variables(":root")
const claro = { ...oscuro, ...variables(".light") }
const temas: [string, Record<string, string>][] = [["oscuro", oscuro], ["claro", claro]]
for (const acento of ["morado", "azul", "verde"]) {
  temas.push([`oscuro ${acento}`, { ...oscuro, ...variables(`.accent-${acento}`) }])
  temas.push([`claro ${acento}`, { ...claro, ...variables(`.light .accent-${acento},\n.light.accent-${acento}`) }])
}

describe.each(temas)("contraste AA, tema %s", (_nombre, tema) => {
  it.each([
    ["primary-foreground", "primary"],
    ["primary", "background"],
    ["primary", "card"],
    ["foreground", "background"],
    ["foreground", "card"],
    ["muted-foreground", "background"],
    ["muted-foreground", "card"],
    ["muted-foreground", "secondary"],
    ["accent-foreground", "accent"],
    ["destructive", "background"],
  ])("%s sobre %s llega a 4,5:1", (texto, fondo) => {
    expect(contraste(tema[texto], tema[fondo])).toBeGreaterThanOrEqual(4.5)
  })
})

it("el borde de los campos se distingue del fondo en el tema oscuro (3:1)", () => {
  expect(contraste(oscuro.input, oscuro.background)).toBeGreaterThanOrEqual(3)
})
