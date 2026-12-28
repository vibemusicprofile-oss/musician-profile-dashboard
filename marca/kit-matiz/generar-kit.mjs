// Generador del kit de marca "Vibe Matiz" (nombre provisional, parametrizable).
// Uso:  node generar-kit.mjs --nombre "Vibe Matiz" [--salida ./salida]
// Produce: colores.json, colores-imprenta.pdf, catalogo-de-marca.pdf
// Los colores se leen de la tabla TOKENS (valores copiados tal cual de app/globals.css
// y public/icon.svg del repositorio) y se convierten con culori; nada se inventa.

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { PDFDocument, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix, degrees } from "pdf-lib"
import fontkit from "@pdf-lib/fontkit"
import { parse, converter, formatHex, clampRgb, interpolate, differenceCiede2000, inGamut, toGamut } from "culori"
const mapGamut = toGamut("rgb", "oklch") // reduce croma (CSS Color 4) en vez de recortar canales

const AQUI = path.dirname(fileURLToPath(import.meta.url))
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > -1 ? process.argv[i + 1] : d }
const NOMBRE = (arg("nombre", "Vibe Matiz") || "").trim()
if (!NOMBRE) throw new Error("--nombre no puede estar vacío")
const SALIDA = path.resolve(AQUI, arg("salida", "salida"))
fs.mkdirSync(SALIDA, { recursive: true })
const FECHA = new Date().toISOString().slice(0, 10)
const REPO = "vimbral-revision-privada"

/* ───────────────────────── Colores ───────────────────────── */
// [id, nombre, valor CSS original, origen archivo:línea, uso]
const TOKENS = [
  ["escarlata", "Escarlata (acento principal, tema oscuro)", "oklch(0.635 0.29 26)", "app/globals.css:66", "--primary en :root; barra central y subrayado del logotipo"],
  ["escarlata-icono", "Escarlata del ícono", "#F04433", "public/icon.svg:10", "barra central del monograma en icon.svg"],
  ["escarlata-claro", "Escarlata (acento principal, tema claro)", "oklch(0.575 0.24 20)", "app/globals.css:112", "--primary en .light"],
  ["negro-escenario", "Negro escenario (fondo oscuro)", "oklch(0.09 0.002 60)", "app/globals.css:57", "--background en :root"],
  ["negro-icono", "Negro del ícono", "#0a0a0a", "public/icon.svg:6", "fondo del monograma; también themeColor (app/layout.tsx:52)"],
  ["superficie", "Superficie de tarjeta (oscuro)", "oklch(0.13 0.004 60)", "app/globals.css:60", "--card en :root"],
  ["borde", "Borde (oscuro)", "oklch(0.22 0.006 60)", "app/globals.css:78", "--border en :root"],
  ["blanco-calido", "Blanco cálido (texto sobre oscuro)", "oklch(0.96 0.004 80)", "app/globals.css:58", "--foreground en :root; inicio del degradado del logotipo"],
  ["gris-calido", "Gris cálido (texto secundario)", "#a8a29b", "app/globals.css:72", "--muted-foreground en :root"],
  ["ambar", "Ámbar (acento de gráficos)", "oklch(0.7 0.13 90)", "app/globals.css:83", "--chart-2 en :root"],
  ["alerta", "Alerta / destructivo (oscuro)", "#ff6b5c", "app/globals.css:76", "--destructive en :root"],
  ["fondo-claro", "Fondo claro", "oklch(0.98 0.004 60)", "app/globals.css:104", "--background en .light"],
  ["texto-claro", "Texto sobre claro", "oklch(0.18 0.01 60)", "app/globals.css:105", "--foreground en .light"],
  ["acento-morado", "Acento opcional: morado (oscuro)", "oklch(0.7 0.2 305)", "app/globals.css:153", "--primary en .accent-morado"],
  ["acento-azul", "Acento opcional: azul (oscuro)", "oklch(0.68 0.17 255)", "app/globals.css:178", "--primary en .accent-azul"],
  ["acento-verde", "Acento opcional: verde (oscuro)", "oklch(0.72 0.21 150)", "app/globals.css:203", "--primary en .accent-verde"],
]

const toRgb = converter("rgb")
const toLab = converter("lab")
const deltaE = differenceCiede2000()

function cmyk(r, g, b) { // fórmula estándar, sin perfil ICC
  const k = 1 - Math.max(r, g, b)
  if (k >= 1) return [0, 0, 0, 100]
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k].map((v) => Math.round(v * 100))
}

// Tabla Pantone: paquete npm "pantone-colors" 1.0.3 (MIT), datos de pantone-colours.com
const pantoneRaw = (await import("pantone-colors")).default
const PANTONE = Object.entries(pantoneRaw).map(([n, hex]) => ({ nombre: `PANTONE ${n} C`, hex, lab: toLab(parse(hex)) }))
const PANTONE_FUENTE = {
  paquete: "pantone-colors@1.0.3 (npm, licencia MIT)",
  repositorio: "https://github.com/tranvansang/pantone-colors",
  datos_de: "https://www.pantone-colours.com/",
  entradas: PANTONE.length,
  limitaciones: [
    "Tabla de terceros con valores sRGB aproximados; no es una tabla oficial de Pantone.",
    "El paquete no declara si los valores son Coated o Uncoated; se asumen Coated (sufijo C) por coincidencia parcial con valores publicados (p. ej. 186 = #CE1126), pero 185 y 485 difieren de los oficiales.",
    "Solo contiene referencias numéricas (907 entradas): no incluye Black C, Warm Red C, ni los grises Cool/Warm Gray. Los negros y grises tendrán equivalentes lejanos.",
    "Pantone es marca registrada de Pantone LLC. Verificar siempre contra una guía física.",
  ],
}

const COLORES = TOKENS.map(([id, nombre, css, origen, uso]) => {
  const c = parse(css)
  const dentro = inGamut("rgb")(c)
  const cl = clampRgb(toRgb(mapGamut(c)))
  const hex = formatHex(cl).toUpperCase()
  const [R, G, B] = [cl.r, cl.g, cl.b].map((v) => Math.round(v * 255))
  const lab = toLab(cl)
  let mejor = null
  for (const p of PANTONE) {
    const d = deltaE(lab, p.lab)
    if (!mejor || d < mejor.d) mejor = { d, p }
  }
  const de = Math.round(mejor.d * 10) / 10
  return {
    id, nombre, uso, css_original: css, origen,
    fuera_de_gamut_srgb: !dentro,
    hex, rgb: [R, G, B],
    cmyk_pct: cmyk(cl.r, cl.g, cl.b),
    pantone_mas_cercano: {
      nombre: mejor.p.nombre, hex_aprox: mejor.p.hex.toUpperCase(), delta_e_2000: de,
      confianza: de <= 2 ? "cercano" : de <= 5 ? "aproximado" : "lejano: solo referencial",
    },
  }
})

const AVISO = "Requiere prueba de imprenta"
const AVISO_LARGO = "Los valores CMYK son una conversión matemática desde sRGB (K = 1 - max(R,G,B); C, M, Y = (1 - canal - K) / (1 - K)) sin perfil ICC: no representan una separación de color real. Los Pantone son el vecino más cercano por distancia CIEDE2000 (dE00) contra una tabla de terceros y también requieren verificación. Solicita una prueba de color certificada a la imprenta antes de producir."

fs.writeFileSync(path.join(SALIDA, "colores.json"), JSON.stringify({
  marca: NOMBRE, nombre_provisional: true, generado: FECHA, origen_repositorio: REPO,
  aviso: AVISO, nota_cmyk: AVISO_LARGO,
  formula_cmyk: "K = 1 - max(R,G,B); C = (1-R-K)/(1-K); M = (1-G-K)/(1-K); Y = (1-B-K)/(1-K) (R,G,B en 0-1). Sin perfil ICC.",
  conversion_oklch_a_srgb: "culori; los valores fuera del gamut sRGB se llevan al gamut reduciendo el croma en oklch (toGamut). Ver fuera_de_gamut_srgb.",
  tabla_pantone: PANTONE_FUENTE, colores: COLORES,
}, null, 2))

/* ───────────────────────── PDF base ───────────────────────── */
const NM = path.join(AQUI, "node_modules/@fontsource")
const FUENTES_DEF = {
  display: [`${NM}/unbounded/files/unbounded-latin-800-normal.woff`],
  displayRegular: [`${NM}/unbounded/files/unbounded-latin-500-normal.woff`],
  sans: [`${NM}/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff`],
  sansMedium: [`${NM}/plus-jakarta-sans/files/plus-jakarta-sans-latin-600-normal.woff`],
  sansBold: [`${NM}/plus-jakarta-sans/files/plus-jakarta-sans-latin-800-normal.woff`],
  mono: [`${NM}/geist-mono/files/geist-mono-latin-400-normal.woff`],
}
const W = 595.28, H = 841.89, M = 48

const C = (id) => { const c = COLORES.find((x) => x.id === id); return rgb(c.rgb[0] / 255, c.rgb[1] / 255, c.rgb[2] / 255) }
const CH = (id) => COLORES.find((x) => x.id === id).hex
const rgbOf = (css) => { const c = clampRgb(toRgb(mapGamut(parse(css)))); return rgb(c.r, c.g, c.b) }
const oklabMix = (a, b, t) => { const o = clampRgb(toRgb(mapGamut(interpolate([parse(a), parse(b)], "oklab")(t)))); return rgb(o.r, o.g, o.b) }

async function nuevoDoc() {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const f = {}, chk = {}
  for (const [k, [p]] of Object.entries(FUENTES_DEF)) {
    const buf = fs.readFileSync(p)
    f[k] = await doc.embedFont(buf, { subset: true })
    chk[k] = fontkit.create(buf)
  }
  return { doc, f, chk }
}

function ctx({ doc, f, chk }, marca) {
  const pages = []
  const nueva = () => { const p = doc.addPage([W, H]); pages.push(p); return p }
  const check = (fk_, s) => { for (const ch of s) { if (ch === "\n") continue; if (!chk[fk_].hasGlyphForCodePoint(ch.codePointAt(0))) throw new Error(`Glifo ausente en ${fk_}: U+${ch.codePointAt(0).toString(16)} en "${s}"`) } }
  const T = (p, s, x, yTop, { font = "sans", size = 10, color = rgb(0, 0, 0), maxW, lh = 1.4, align = "left" } = {}) => {
    check(font, s)
    const lines = maxW ? wrap(f[font], size, s, maxW) : [s]
    lines.forEach((ln, i) => {
      let xx = x
      if (align === "center") xx = x - f[font].widthOfTextAtSize(ln, size) / 2
      if (align === "right") xx = x - f[font].widthOfTextAtSize(ln, size)
      p.drawText(ln, { x: xx, y: H - yTop - size * 0.8 - i * size * lh, size, font: f[font], color })
    })
    return lines.length * size * lh
  }
  const wrap = (font, size, s, maxW) => {
    const out = []
    for (const par of s.split("\n")) {
      let cur = ""
      for (const w of par.split(" ")) {
        const t = cur ? cur + " " + w : w
        if (font.widthOfTextAtSize(t, size) > maxW && cur) { out.push(cur); cur = w } else cur = t
      }
      out.push(cur)
    }
    return out
  }
  const rect = (p, x, yTop, w, h, { fill, stroke, sw = 0.7, dash } = {}) =>
    p.drawRectangle({ x, y: H - yTop - h, width: w, height: h, color: fill, borderColor: stroke, borderWidth: stroke ? sw : 0, borderDashArray: dash })
  const rr = (x, y, w, h, r) => `M ${x + r} ${y} h ${w - 2 * r} a ${r} ${r} 0 0 1 ${r} ${r} v ${h - 2 * r} a ${r} ${r} 0 0 1 ${-r} ${r} h ${-(w - 2 * r)} a ${r} ${r} 0 0 1 ${-r} ${-r} v ${-(h - 2 * r)} a ${r} ${r} 0 0 1 ${r} ${-r} z`
  const rrect = (p, x, yTop, w, h, r, color, stroke) => p.drawSvgPath(rr(0, 0, w, h, Math.min(r, w / 2, h / 2)), { x, y: H - yTop, color, borderColor: stroke, borderWidth: stroke ? 0.7 : 0 })
  const line = (p, x1, y1, x2, y2, color, t = 0.7, dash) => p.drawLine({ start: { x: x1, y: H - y1 }, end: { x: x2, y: H - y2 }, color, thickness: t, dashArray: dash })

  // Pulso (PulseUnderline de components/logo.tsx, viewBox 64x12). Devuelve ancho.
  const PULSO = [[0, 4, 4, 4, 2], [8, 1, 4, 10, 2], [16, 3, 4, 6, 2], [24, 0, 4, 12, 2], [32, 4, 4, 4, 2], [40, 2, 4, 8, 2], [48, 5, 4, 2, 1], [56, 3, 4, 6, 2]]
  const pulso = (p, x, yTop, alto, color) => {
    const s = alto / 12
    for (const [bx, by, bw, bh, br] of PULSO) p.drawSvgPath(rr(0, 0, bw, bh, br), { x: x + bx * s, y: H - (yTop + by * s), scale: s, color })
    return 64 * s
  }
  // Logotipo: texto en Unbounded 800 con degradado foreground(40%) -> primary(100%) aplicado por letra (oklab) + pulso.
  const wordSize = (maxW) => Math.min(60, (maxW / f.display.widthOfTextAtSize(marca, 100)) * 100)
  const logotipo = (p, x, yTop, size, fg) => {
    check("display", marca)
    const wTot = f.display.widthOfTextAtSize(marca, size)
    const prim = CH("escarlata")
    for (let i = 0; i < marca.length; i++) {
      const pre = f.display.widthOfTextAtSize(marca.slice(0, i), size)
      const cw = f.display.widthOfTextAtSize(marca[i], size)
      const t = (pre + cw / 2) / wTot
      const k = t <= 0.4 ? 0 : (t - 0.4) / 0.6
      p.drawText(marca[i], { x: x + pre, y: H - yTop - size * 0.8, size, font: f.display, color: oklabMix(fg, prim, k) })
    }
    const alto = 0.32 * size
    pulso(p, x + 0.1 * size * 0.5, yTop + size * 1.0 + 0.1 * size, alto, C("escarlata"))
    return { w: wTot, h: size * 1.0 + 0.1 * size + alto }
  }
  // Monograma (7 barras en "v"; geometría de public/icon.svg, derivada de LogoMark).
  const BARRAS = [[20.08, 30.96, 6.12, 40.8], [29.26, 40.48, 6.12, 31.28], [38.44, 50, 6.12, 21.76], [46.94, 58.16, 6.12, 13.6], [55.44, 50, 6.12, 21.76], [64.62, 40.48, 6.12, 31.28], [73.8, 30.96, 6.12, 40.8]]
  const monograma = (p, x, yTop, lado, { fondo = true, positivo = false } = {}) => {
    const s = lado / 100
    if (fondo) p.drawSvgPath(rr(0, 0, 100, 100, 22), { x, y: H - yTop, scale: s, color: positivo ? C("blanco-calido") : C("negro-icono"), borderColor: positivo ? C("borde") : undefined, borderWidth: positivo ? 0.5 : 0 })
    BARRAS.forEach(([bx, by, bw, bh], i) => {
      const col = i === 3 ? C("escarlata-icono") : positivo ? C("negro-icono") : rgb(1, 1, 1)
      p.drawSvgPath(rr(0, 0, bw, bh, bw / 2), { x: x + bx * s, y: H - (yTop + by * s), scale: s, color: col })
    })
  }
  const marcaOk = (p, x, yTop, ok) => { // chulo / equis dibujados en vector
    const col = ok ? rgbOf("oklch(0.5 0.15 150)") : rgbOf("oklch(0.55 0.22 25)")
    p.drawCircle({ x, y: H - yTop, size: 8, color: col })
    const w = rgb(1, 1, 1)
    if (ok) { line(p, x - 3.5, yTop, x - 1, yTop + 2.5, w, 1.4); line(p, x - 1, yTop + 2.5, x + 3.5, yTop - 2.5, w, 1.4) }
    else { line(p, x - 2.8, yTop - 2.8, x + 2.8, yTop + 2.8, w, 1.4); line(p, x - 2.8, yTop + 2.8, x + 2.8, yTop - 2.8, w, 1.4) }
  }
  const pie = (p, n, total, oscuro) => {
    const col = oscuro ? C("gris-calido") : C("gris-calido")
    line(p, M, H - 40, W - M, H - 40, oscuro ? C("borde") : rgbOf("oklch(0.88 0.006 60)"), 0.5)
    T(p, `${marca} · Catálogo de marca (nombre provisional)`, M, H - 34, { size: 7.5, color: col })
    T(p, `${n} / ${total}`, W - M, H - 34, { size: 7.5, color: col, align: "right" })
  }
  return { doc, f, T, rect, rr, rrect, line, pulso, logotipo, monograma, marcaOk, pie, nueva, pages, wordSize, wrap, pushGraphicsState, popGraphicsState, concatTransformationMatrix }
}

async function pdfColores() {
  const b = await nuevoDoc()
  const k = ctx(b, NOMBRE)
  const { T, rect, line, nueva, doc } = k
  const claro = rgbOf("oklch(0.98 0.004 60)"), tinta = rgbOf("oklch(0.18 0.01 60)"), sec = rgbOf("oklch(0.45 0.01 60)")
  const filasPorPag = 8
  const total = Math.ceil(COLORES.length / filasPorPag)
  for (let pg = 0; pg < total; pg++) {
    const p = nueva()
    rect(p, 0, 0, W, H, { fill: claro })
    T(p, `${NOMBRE} · Colores para imprenta`, M, 40, { font: "display", size: 15, color: tinta })
    T(p, `Generado ${FECHA} · desde ${REPO} · nombre provisional`, M, 62, { size: 8.5, color: sec })
    // Aviso visible
    rect(p, M, 80, W - 2 * M, 66, { fill: rgbOf("oklch(0.93 0.03 20)"), stroke: C("escarlata-claro"), sw: 1.2 })
    T(p, AVISO.toUpperCase(), M + 10, 87, { font: "sansBold", size: 11, color: C("escarlata-claro") })
    T(p, AVISO_LARGO, M + 10, 103, { size: 7.6, color: tinta, maxW: W - 2 * M - 20, lh: 1.32 })
    let y = 160
    T(p, "Muestra", M, y, { font: "sansMedium", size: 7, color: sec })
    T(p, "Color y origen", M + 62, y, { font: "sansMedium", size: 7, color: sec })
    T(p, "HEX / RGB", M + 238, y, { font: "sansMedium", size: 7, color: sec })
    T(p, "CMYK % (sin ICC)", M + 312, y, { font: "sansMedium", size: 7, color: sec })
    T(p, "Pantone aprox. (CIEDE2000)", M + 392, y, { font: "sansMedium", size: 7, color: sec })
    y += 14
    for (const c of COLORES.slice(pg * filasPorPag, (pg + 1) * filasPorPag)) {
      line(p, M, y, W - M, y, rgbOf("oklch(0.88 0.006 60)"), 0.5)
      const col = rgb(c.rgb[0] / 255, c.rgb[1] / 255, c.rgb[2] / 255)
      rect(p, M, y + 8, 24, 44, { fill: col, stroke: rgbOf("oklch(0.7 0.01 60)"), sw: 0.4 })
      const pc = rgbOf(c.pantone_mas_cercano.hex_aprox)
      rect(p, M + 28, y + 8, 24, 44, { fill: pc, stroke: rgbOf("oklch(0.7 0.01 60)"), sw: 0.4 })
      T(p, c.nombre, M + 62, y + 8, { font: "sansBold", size: 8.5, color: tinta, maxW: 168, lh: 1.2 })
      T(p, c.origen + (c.fuera_de_gamut_srgb ? " · fuera de gamut (ajustado)" : ""), M + 62, y + 29, { size: 6.6, color: sec, maxW: 168, lh: 1.25 })
      T(p, c.css_original, M + 62, y + 44, { font: "mono", size: 6.4, color: sec })
      T(p, c.hex, M + 238, y + 8, { font: "mono", size: 9, color: tinta })
      T(p, `${c.rgb[0]}, ${c.rgb[1]}, ${c.rgb[2]}`, M + 238, y + 22, { font: "mono", size: 7.5, color: sec })
      T(p, `C ${c.cmyk_pct[0]}  M ${c.cmyk_pct[1]}\nY ${c.cmyk_pct[2]}  K ${c.cmyk_pct[3]}`, M + 312, y + 8, { font: "mono", size: 8, color: tinta, lh: 1.5 })
      T(p, c.pantone_mas_cercano.nombre, M + 392, y + 8, { font: "sansBold", size: 8.5, color: tinta })
      T(p, `${c.pantone_mas_cercano.hex_aprox} · dE00 = ${c.pantone_mas_cercano.delta_e_2000}`, M + 392, y + 21, { font: "mono", size: 7, color: sec })
      T(p, c.pantone_mas_cercano.confianza, M + 392, y + 33, { size: 7.2, color: c.pantone_mas_cercano.delta_e_2000 > 5 ? C("escarlata-claro") : sec })
      y += 60
    }
    if (pg === total - 1) {
      y += 6
      T(p, "Cómo leer esta tabla", M, y, { font: "sansBold", size: 8.5, color: tinta })
      y += 14
      const notas = [
        "Muestra: el recuadro izquierdo es el color de marca (sRGB); el derecho, el Pantone aproximado de la tabla.",
        `Tabla Pantone: ${PANTONE_FUENTE.paquete}, datos de pantone-colours.com. ${PANTONE_FUENTE.limitaciones.join(" ")}`,
        "Confianza: cercano (dE00 de 2 o menos), aproximado (hasta 5), lejano (más de 5: usar solo como pista, no como especificación). Los negros y grises cálidos suelen caer en este último caso porque la tabla no incluye Black C ni los Gray.",
        "Los colores en oklch fuera del gamut sRGB (como el escarlata principal) se llevan al gamut sRGB reduciendo el croma; en imprenta el escarlata vivo puede verse más apagado que en pantalla.",
      ]
      for (const n of notas) y += T(p, "- " + n, M, y, { size: 7.4, color: tinta, maxW: W - 2 * M, lh: 1.3 }) + 3
    }
    line(p, M, H - 40, W - M, H - 40, rgbOf("oklch(0.88 0.006 60)"), 0.5)
    T(p, `${AVISO}. Conversión CMYK matemática sin perfil ICC.`, M, H - 34, { size: 7.5, color: C("escarlata-claro") })
    T(p, `${pg + 1} / ${total}`, W - M, H - 34, { size: 7.5, color: sec, align: "right" })
  }
  doc.setTitle(`${NOMBRE} · Colores para imprenta`)
  doc.setProducer("generar-kit.mjs")
  fs.writeFileSync(path.join(SALIDA, "colores-imprenta.pdf"), await doc.save())
}
await pdfColores()

/* ───────────────────── catalogo-de-marca.pdf ───────────────────── */
async function pdfCatalogo() {
  const b = await nuevoDoc()
  const k = ctx(b, NOMBRE)
  const { T, rect, rrect, line, nueva, doc, logotipo, monograma, pulso, pie, wordSize, f, pages, pushGraphicsState, popGraphicsState, concatTransformationMatrix } = k
  const oscuro = C("negro-icono"), claro = C("fondo-claro"), tinta = C("texto-claro"), sec = rgbOf("oklch(0.45 0.01 60)")
  const hair = rgbOf("oklch(0.88 0.006 60)")
  const TOTAL = 10
  const claroPag = (titulo, sub) => {
    const p = nueva()
    rect(p, 0, 0, W, H, { fill: claro })
    T(p, titulo, M, 44, { font: "display", size: 17, color: tinta })
    if (sub) T(p, sub, M, 72, { size: 9.5, color: sec, maxW: W - 2 * M, lh: 1.45 })
    pie(p, pages.length, TOTAL, false)
    return p
  }
  const lienzoOscuro = (p, x, y, w, h) => rect(p, x, y, w, h, { fill: oscuro })
  const lienzoClaro = (p, x, y, w, h) => rect(p, x, y, w, h, { fill: claro, stroke: hair })
  const fgOsc = CH("blanco-calido"), fgCla = CH("texto-claro")

  // 1. Portada
  {
    const p = nueva()
    rect(p, 0, 0, W, H, { fill: oscuro })
    // halo de escenario: círculos concéntricos del escarlata muy diluido sobre el negro (vector)
    for (let i = 10; i >= 1; i--) p.drawCircle({ x: W / 2, y: H - 330, size: i * 34, color: oklabMix(CH("negro-icono"), CH("escarlata"), (11 - i) * 0.012) })
    const size = wordSize(W - 2 * M - 40) * 0.95
    const wtot = f.display.widthOfTextAtSize(NOMBRE, size)
    logotipo(p, (W - wtot) / 2, 300, size, fgOsc)
    T(p, "Catálogo de marca", W / 2, 420, { font: "displayRegular", size: 13, color: C("blanco-calido"), align: "center" })
    T(p, "Identidad visual · Versión 1 · " + FECHA, W / 2, 442, { size: 9, color: C("gris-calido"), align: "center" })
    rrect(p, W / 2 - 78, 760, 156, 26, 13, undefined, C("escarlata"))
    T(p, "NOMBRE PROVISIONAL", W / 2, 768, { font: "sansBold", size: 8, color: C("escarlata"), align: "center" })
    T(p, "Sujeto a cambio: este documento se regenera con otro nombre sin tocar el resto de la identidad.", W / 2, 800, { size: 7.5, color: C("gris-calido"), align: "center" })
  }

  // 2. Logotipo
  {
    const p = claroPag("Logotipo", `El logotipo de ${NOMBRE} es una sola palabra con un subrayado que es su firma sonora: un pulso de ecualizador de ocho barras. Se dibuja en la tipografía de la casa con un degradado que "se enciende" hacia el color primario.`)
    lienzoOscuro(p, M, 120, W - 2 * M, 150)
    const s = Math.min(34, wordSize(W - 2 * M - 80))
    const w = f.display.widthOfTextAtSize(NOMBRE, s)
    logotipo(p, M + (W - 2 * M - w) / 2, 168, s, fgOsc)
    lienzoClaro(p, M, 284, W - 2 * M, 150)
    logotipo(p, M + (W - 2 * M - w) / 2, 332, s, fgCla)
    T(p, "Sobre fondo oscuro (predeterminado)", M + 8, 126, { size: 7.5, color: C("gris-calido") })
    T(p, "Sobre fondo claro", M + 8, 290, { size: 7.5, color: sec })
    let y = 452
    T(p, "Construcción", M, y, { font: "sansBold", size: 10.5, color: tinta }); y += 18
    const spec = [
      `Palabra: "${NOMBRE}" en Unbounded ExtraBold (800), tracking ajustado (tracking-tight en components/logo.tsx).`,
      `Degradado horizontal: ${CH("blanco-calido")} (blanco cálido en oscuro) o ${CH("texto-claro")} (texto en claro) hasta el 40% del ancho; luego avanza hasta el escarlata ${CH("escarlata")} en el borde final.`,
      "Subrayado de pulso: 8 barras redondeadas (lienzo de 64 x 12 unidades) alineado a la izquierda bajo la palabra; su altura es 0,32 veces el tamaño de la letra. Color: escarlata.",
      "En la interfaz el pulso lleva un resplandor suave (drop-shadow del primario al 65%); en este catálogo se omite porque no tiene equivalente vectorial limpio.",
      "En este PDF el degradado se aplica letra por letra (interpolación oklab entre los dos extremos); en la web es un degradado continuo.",
    ]
    for (const t of spec) y += T(p, "- " + t, M, y, { size: 8.6, color: tinta, maxW: W - 2 * M, lh: 1.4 }) + 5
    T(p, "Fuente: components/logo.tsx (Logo, PulseUnderline).", M, y + 4, { font: "mono", size: 7, color: sec })
  }

  // 3. Monograma
  {
    const p = claroPag("Monograma", "Siete barras de ecualizador, de más altas en los extremos a la más baja en el centro: a la vez una v y una onda de sonido. Es la misma marca de favicon, avatar y sellos cuadrados; la barra central es el acento.")
    lienzoClaro(p, M, 125, 240, 240)
    monograma(p, M + 40, 165, 160)
    T(p, "Versión principal: fondo negro del ícono", M, 372, { size: 7.5, color: sec })
    lienzoClaro(p, W - M - 240, 125, 240, 240)
    monograma(p, W - M - 200, 165, 160, { positivo: true })
    T(p, "Versión positiva (sobre claro)", W - M - 240, 372, { size: 7.5, color: sec })
    // cuadrícula de construcción
    const gx = M, gy = 410, gs = 150
    rect(p, gx, gy, gs, gs, { fill: C("negro-icono") })
    for (let i = 1; i < 10; i++) { line(p, gx + i * gs / 10, gy, gx + i * gs / 10, gy + gs, rgbOf("oklch(0.3 0.006 60)"), 0.3); line(p, gx, gy + i * gs / 10, gx + gs, gy + i * gs / 10, rgbOf("oklch(0.3 0.006 60)"), 0.3) }
    monograma(p, gx, gy, gs)
    let y = 410
    const x2 = M + 180
    T(p, "Geometría (lienzo de 100 x 100)", x2, y, { font: "sansBold", size: 10.5, color: tinta }); y += 18
    const spec = [
      "Fondo: cuadrado redondeado, radio 22 (22%), color " + CH("negro-icono") + ".",
      "Barras: ancho 6,12; extremos redondeados por completo (radio 3,06); base común en y = 71,76.",
      "Alturas de izquierda a derecha: 40,8 · 31,28 · 21,76 · 13,6 · 21,76 · 31,28 · 40,8. Separación entre barras: 9,18 (8,5 en la barra central).",
      "Colores: barras blancas y barra central en " + CH("escarlata-icono") + " (public/icon.svg). Dentro de la aplicación, LogoMark pinta la barra central con el primario del tema y añade un halo del primario en la parte superior.",
      "Las barras forman una v: si el nombre definitivo no comienza con V, hay que decidir si el monograma se conserva como símbolo sin letra o se rediseña (ver 'Nombre provisional').",
    ]
    for (const t of spec) y += T(p, "- " + t, x2, y, { size: 8.4, color: tinta, maxW: W - M - x2, lh: 1.4 }) + 5
    T(p, "Fuentes: public/icon.svg, components/logo.tsx (LogoMark).", x2, y + 4, { font: "mono", size: 7, color: sec })
  }

  // 4. Áreas de respeto
  {
    const p = claroPag("Áreas de respeto", "Ningún texto, borde ni imagen debe invadir el espacio libre que rodea a la marca. Son reglas propuestas a partir de la construcción del logotipo; el código no las impone.")
    const s = 40
    const wtot = f.display.widthOfTextAtSize(NOMBRE, s)
    const capH = s * 0.7 // altura aproximada de la mayúscula como unidad x
    const lw = wtot, lh = s * 1.0 + 0.1 * s + 0.32 * s
    rect(p, M, 120, W - 2 * M, 250, { fill: oscuro })
    const ox = M + (W - 2 * M - lw) / 2, oy = 120 + (250 - lh) / 2
    rect(p, ox - capH, oy - capH, lw + 2 * capH, lh + 2 * capH, { stroke: C("escarlata"), sw: 0.8, dash: [4, 3] })
    rect(p, ox, oy, lw, lh, { stroke: C("gris-calido"), sw: 0.4 })
    logotipo(p, ox, oy, s, fgOsc)
    T(p, "x", ox - capH / 2, oy + lh / 2 - 4, { font: "mono", size: 9, color: C("escarlata"), align: "center" })
    T(p, "x", ox + lw + capH / 2, oy + lh / 2 - 4, { font: "mono", size: 9, color: C("escarlata"), align: "center" })
    T(p, "x", ox + lw / 2, oy - capH / 2 - 4, { font: "mono", size: 9, color: C("escarlata"), align: "center" })
    T(p, "x", ox + lw / 2, oy + lh + capH / 2 - 4, { font: "mono", size: 9, color: C("escarlata"), align: "center" })
    // monograma
    rect(p, M, 390, 250, 230, { fill: claro, stroke: hair })
    const ms = 100, mx = M + 75, my = 390 + 65, q = ms * 0.25
    rect(p, mx - q, my - q, ms + 2 * q, ms + 2 * q, { stroke: C("escarlata-claro"), sw: 0.8, dash: [4, 3] })
    monograma(p, mx, my, ms)
    T(p, "x", mx - q / 2, my + ms / 2 - 4, { font: "mono", size: 9, color: C("escarlata-claro"), align: "center" })
    let y = 390
    const xr = M + 280
    T(p, "Reglas", xr, y, { font: "sansBold", size: 10.5, color: tinta }); y += 18
    const reglas = [
      "Logotipo: x = altura de la mayúscula (aprox. 0,7 veces el tamaño de la letra). Espacio libre de x por los cuatro lados.",
      "Monograma: x = 25% del lado del cuadrado. En un recorte circular (avatar), el cuadrado completo debe quedar dentro del círculo.",
      "Dentro de una barra de navegación el logotipo puede acercarse a x/2 de otros elementos solo si ambos comparten línea base y no hay otro texto en ese espacio.",
      "El resplandor del pulso no cuenta como parte de la marca: no se reserva espacio para él.",
    ]
    for (const t of reglas) y += T(p, "- " + t, xr, y, { size: 8.4, color: tinta, maxW: W - M - xr, lh: 1.4 }) + 5
    T(p, "Propuesta de diseño; no figura en el código.", M, 640, { size: 8, color: sec })
  }

  // 5. Tamaños mínimos (muestras a tamaño real)
  {
    const p = claroPag("Tamaños mínimos", "Por debajo de estos tamaños el pulso y los extremos redondeados de las barras se pierden. Las muestras de esta página están a tamaño real si imprimes al 100%.")
    const mm = 72 / 25.4
    const filas = [
      ["Logotipo en pantalla", "Tamaño de letra mínimo 16 px (el código lo usa a 20 px, text-xl)."],
      ["Logotipo impreso", "Ancho mínimo de 25 mm (según el nombre; verificar que el subrayado conserve al menos 8 barras legibles)."],
      ["Monograma en pantalla", "16 px de lado (favicon: hay íconos de 32 x 32 en public/); en la interfaz se usa de 28 a 40 px."],
      ["Monograma impreso", "8 mm de lado."],
    ]
    let y = 120
    for (const [a, b2] of filas) { T(p, a, M, y, { font: "sansBold", size: 9.5, color: tinta }); y += 14; y += T(p, b2, M, y, { size: 8.6, color: tinta, maxW: W - 2 * M }) + 10 }
    y += 6
    rect(p, M, y, W - 2 * M, 300, { fill: oscuro })
    T(p, "Muestras sobre fondo oscuro", M + 10, y + 8, { size: 7.5, color: C("gris-calido") })
    // logotipo a 25 mm de ancho: tamaño de letra tal que el ancho sea 25mm
    const sMin = (25 * mm / f.display.widthOfTextAtSize(NOMBRE, 100)) * 100
    const muestras = [[sMin, "25 mm de ancho"], [20 * 0.75, "20 px"], [16 * 0.75, "16 px (mínimo en pantalla)"], [26, "26 pt (referencia)"]]
    let yy = y + 30
    for (const [s, et] of muestras) { logotipo(p, M + 16, yy, s, fgOsc); T(p, et, M + 220, yy + s * 0.2, { size: 7.5, color: C("gris-calido") }); yy += s * 1.45 + 14 }
    let xx = M + 16
    yy = yy + 6
    for (const [l, et] of [[28, "28 px"], [40, "40 px"], [8 * mm, "8 mm"], [16 * 0.75, "16 px"]]) {
      monograma(p, xx, yy, l); T(p, et, xx, yy + l + 4, { size: 7, color: C("gris-calido") }); xx += Math.max(l, 36) + 30
    }
    T(p, "Los mínimos son propuestas de diseño verificables visualmente; no están definidos en el código.", M, y + 310, { size: 8, color: sec })
  }

  // 6. Paleta
  {
    const p = claroPag("Paleta", "Valores tomados de los tokens del tema (app/globals.css) y del ícono. El tema oscuro es el predeterminado; el claro es opcional. El usuario puede elegir otro acento (morado, azul, verde) en su perfil.")
    const grupos = [
      ["Marca", ["escarlata", "escarlata-icono", "escarlata-claro"]],
      ["Neutros oscuros", ["negro-escenario", "negro-icono", "superficie", "borde", "blanco-calido", "gris-calido"]],
      ["Neutros claros", ["fondo-claro", "texto-claro"]],
      ["Apoyo y acentos opcionales", ["ambar", "alerta", "acento-morado", "acento-azul", "acento-verde"]],
    ]
    let y = 112
    for (const [g, ids] of grupos) {
      T(p, g, M, y, { font: "sansBold", size: 9.5, color: tinta }); y += 15
      const cw = 120, gap = 8
      ids.forEach((id, i) => {
        const c = COLORES.find((x) => x.id === id)
        const cx = M + (i % 4) * (cw + gap), cy = y + Math.floor(i / 4) * 88
        rect(p, cx, cy, cw, 40, { fill: C(id), stroke: hair, sw: 0.5 })
        T(p, c.nombre, cx, cy + 44, { size: 6.8, font: "sansMedium", color: tinta, maxW: cw, lh: 1.2 })
        T(p, `${c.hex}  RGB ${c.rgb.join(" ")}`, cx, cy + 66, { font: "mono", size: 6.2, color: sec })
      })
      y += Math.ceil(ids.length / 4) * 88 + 8
    }
    T(p, "CMYK y Pantone aproximado: ver colores-imprenta.pdf (conversión matemática sin perfil ICC; requiere prueba de imprenta). El escarlata principal está fuera del gamut sRGB y se ajusta al gamut al convertirlo.", M, y, { size: 8, color: C("escarlata-claro"), maxW: W - 2 * M, lh: 1.4 })
  }

  // 7. Tipografía
  {
    const p = claroPag("Tipografía", "Las tres familias se cargan en app/layout.tsx con next/font/google y se asignan a variables en app/globals.css.")
    const fam = [
      ["Unbounded", "display", "font-display (--font-unbounded)", "Logotipo y titulares. Peso 800 en el logotipo.", "Música en escena 123"],
      ["Plus Jakarta Sans", "sansMedium", "font-sans (--font-jakarta)", "Texto de interfaz y lectura: es la fuente base del body.", "Tu música, tu escenario. Canción, año, ñandú."],
      ["Geist Mono", "mono", "font-mono (--font-geist-mono)", "Datos técnicos, códigos y valores.", "#F04433  0.635 0.29 26"],
    ]
    let y = 112
    for (const [n, fk_, v, rol, ej] of fam) {
      rect(p, M, y, W - 2 * M, 150, { fill: rgb(1, 1, 1), stroke: hair })
      T(p, n, M + 14, y + 12, { font: "sansBold", size: 10.5, color: tinta })
      T(p, v + " · " + rol, M + 14, y + 29, { size: 8, color: sec, maxW: W - 2 * M - 28 })
      T(p, ej, M + 14, y + 56, { font: fk_, size: fk_ === "display" ? 22 : 18, color: tinta, maxW: W - 2 * M - 28 })
      T(p, "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ  abcdefghijklmnñopqrstuvwxyz\n0123456789  áéíóúü ¿?¡! ()[]{}  - _ · / % $ #", M + 14, y + 100, { font: fk_ === "display" ? "sans" : fk_, size: 8.4, color: tinta, maxW: W - 2 * M - 28, lh: 1.5 })
      y += 166
    }
    y += 4
    T(p, "Las tres cubren el latín completo con tildes, eñe y signos de apertura. Las muestras de este catálogo usan los archivos reales de las fuentes (paquetes @fontsource, subconjunto latino) embebidos en el PDF.", M, y, { size: 8.4, color: tinta, maxW: W - 2 * M, lh: 1.4 })
    T(p, "Fuentes: app/layout.tsx:15-17, app/globals.css:7-9.", M, y + 34, { font: "mono", size: 7, color: sec })
  }

  // 8. Usos correctos / incorrectos
  {
    const p = claroPag("Usos correctos e incorrectos", "Mantén el logotipo tal como está construido. Estas variaciones están dibujadas aquí solo para mostrar qué evitar.")
    const cw = (W - 2 * M - 16) / 2, ch = 78
    const s = Math.min(15, wordSize(cw - 40) * 0.55)
    const casos = [
      [true, "Sobre fondo oscuro del tema", (x, y) => { rect(p, x, y, cw, ch, { fill: oscuro }); logotipo(p, x + 16, y + 20, s, fgOsc) }],
      [true, "Sobre fondo claro del tema", (x, y) => { rect(p, x, y, cw, ch, { fill: claro, stroke: hair }); logotipo(p, x + 16, y + 20, s, fgCla) }],
      [true, "Monograma en su cuadrado", (x, y) => { rect(p, x, y, cw, ch, { fill: claro, stroke: hair }); monograma(p, x + 16, y + 12, 54) }],
      [true, "Con otro acento elegido por el usuario", (x, y) => { rect(p, x, y, cw, ch, { fill: oscuro }); const w = f.display.widthOfTextAtSize(NOMBRE, s); for (let i = 0; i < NOMBRE.length; i++) { const pre = f.display.widthOfTextAtSize(NOMBRE.slice(0, i), s); const t = (pre + f.display.widthOfTextAtSize(NOMBRE[i], s) / 2) / w; p.drawText(NOMBRE[i], { x: x + 16 + pre, y: H - (y + 20) - s * 0.8, size: s, font: f.display, color: oklabMixLocal(fgOsc, CH("acento-azul"), t <= 0.4 ? 0 : (t - 0.4) / 0.6) }) } pulso(p, x + 16.4, y + 20 + s * 1.1, 0.32 * s, C("acento-azul")) }],
      [false, "Estirar o comprimir", (x, y) => { rect(p, x, y, cw, ch, { fill: oscuro }); p.pushOperators(pushGraphicsState(), concatTransformationMatrix(1.6, 0, 0, 0.6, x + 16, H - (y + 28))); p.drawText(NOMBRE, { x: 0, y: 0, size: s, font: f.display, color: C("blanco-calido") }); p.pushOperators(popGraphicsState()) }],
      [false, "Cambiar los colores de la marca", (x, y) => { rect(p, x, y, cw, ch, { fill: oscuro }); p.drawText(NOMBRE, { x: x + 16, y: H - (y + 20) - s * 0.8, size: s, font: f.display, color: rgbOf("oklch(0.72 0.21 150)") }); pulso(p, x + 16.4, y + 20 + s * 1.1, 0.32 * s, rgbOf("oklch(0.7 0.2 305)")) }],
      [false, "Quitar el pulso o cambiar la tipografía", (x, y) => { rect(p, x, y, cw, ch, { fill: oscuro }); p.drawText(NOMBRE, { x: x + 16, y: H - (y + 24) - s * 0.8, size: s, font: f.sansBold, color: C("blanco-calido") }) }],
      [false, "Poco contraste con el fondo", (x, y) => { rect(p, x, y, cw, ch, { fill: C("escarlata") }); logotipo(p, x + 16, y + 20, s, fgOsc) }],
      [false, "Rotar, sombrear o contornear", (x, y) => { rect(p, x, y, cw, ch, { fill: oscuro }); p.drawText(NOMBRE, { x: x + 20, y: H - (y + 44), size: s, font: f.display, color: C("gris-calido"), rotate: degrees(8) }); p.drawText(NOMBRE, { x: x + 18.6, y: H - (y + 44) + 1.5, size: s, font: f.display, color: C("blanco-calido"), rotate: degrees(8) }) }],
    ]
    function oklabMixLocal(a, b2, t) { const o = clampRgb(toRgb(interpolate([parse(a), parse(b2)], "oklab")(t))); return rgb(o.r, o.g, o.b) }
    let y = 112
    for (let i = 0; i < casos.length; i++) {
      const col = i % 2, row = Math.floor(i / 2)
      const x = M + col * (cw + 16), yy = y + row * (ch + 40)
      casos[i][2](x, yy)
      k.marcaOk(p, x + cw - 14, yy + 14, casos[i][0])
      T(p, casos[i][1], x, yy + ch + 6, { size: 8.2, font: "sansMedium", color: tinta, maxW: cw })
    }
    const yN = y + Math.ceil(casos.length / 2) * (ch + 40) + 2
    T(p, "Regla general: no añadir efectos, no recolorear fuera del tema o de los acentos disponibles, no redibujar las barras y no ponerlo sobre fondos que reduzcan el contraste. El resplandor del pulso es un efecto de interfaz del tema, no un elemento del logotipo impreso.", M, yN, { size: 8.4, color: tinta, maxW: W - 2 * M, lh: 1.4 })
  }

  // 9. Aplicaciones en interfaz (descripción)
  {
    const p = claroPag("Aplicaciones en interfaz", "Descripción de dónde y cómo aparece la marca en la aplicación. No incluye capturas.")
    const items = [
      ["Encabezado del feed y páginas internas", "El componente Logo (palabra + pulso) abre el feed, Explorar, la creación y vista de grupos y el layout de las páginas legales. Es un enlace al feed principal (etiqueta accesible \"Ir al feed principal\")."],
      ["Pantallas de acceso y error", "LogoMark (monograma cuadrado) aparece centrado, de 40 px, en inicio de sesión, recuperación y nueva contraseña; en la página 404 se muestra a 40 px con opacidad reducida."],
      ["Editor", "En el encabezado del editor se usa solo el monograma, de 28 px (Logo con showWordmark en falso)."],
      ["Favicon y metadatos", "public/icon.svg es el monograma sobre " + CH("negro-icono") + "; hay íconos de 32 px para claro y oscuro y un apple-icon. El themeColor del navegador es " + CH("negro-icono") + "."],
      ["Tema", "Oscuro por defecto con acento escarlata; el claro es opcional y reduce la luminosidad del primario (" + CH("escarlata-claro") + "). Hay tres acentos alternativos seleccionables: morado, azul y verde."],
      ["Superficies", "Paneles de vidrio y bordes con degradado derivados del primario mediante color-mix; las escenas \"Vibe Matiz\" usan capas con profundidad por interacción, disco giratorio y luz de escenario, con opción para pausar el movimiento."],
      ["Etiquetas accesibles", "La navegación de secciones se etiqueta con el nombre de la marca; al cambiar el nombre hay que revisar esas etiquetas y los textos en español de la aplicación."],
    ]
    let y = 112
    for (const [a, b2] of items) {
      T(p, a, M, y, { font: "sansBold", size: 9.5, color: tinta }); y += 14
      y += T(p, b2, M, y, { size: 8.7, color: tinta, maxW: W - 2 * M, lh: 1.45 }) + 12
    }
    T(p, "Fuentes: components/logo.tsx, app/**/page.tsx, components/editor-header.tsx, components/feed/FeedHeader.tsx, app/layout.tsx, app/globals.css.", M, y, { font: "mono", size: 6.8, color: sec, maxW: W - 2 * M })
  }

  // 10. Nombre provisional
  {
    const p = claroPag("Nombre provisional", `"${NOMBRE}" es un nombre de trabajo. Todo este kit sale de un script; para usar otro nombre se regenera, no se edita a mano.`)
    let y = 112
    T(p, "Cómo regenerar", M, y, { font: "sansBold", size: 10.5, color: tinta }); y += 18
    rect(p, M, y, W - 2 * M, 54, { fill: oscuro })
    T(p, `node generar-kit.mjs --nombre "Nuevo nombre"\nnode generar-kit.mjs --nombre "Nuevo nombre" --salida ./salida-nuevo`, M + 12, y + 10, { font: "mono", size: 8.4, color: C("blanco-calido"), lh: 1.7 })
    y += 70
    const bloques = [
      ["Qué cambia con el nombre", "El logotipo (la palabra y su ancho: el script reduce el tamaño de letra para que quepa), los textos de portada, pies de página y títulos de los PDF. También cambian las muestras de tamaños mínimos, porque dependen del ancho de la palabra."],
      ["Qué no cambia", "El monograma de siete barras, la paleta, las tipografías y las reglas de uso. Los tamaños mínimos del logotipo deben reconfirmarse a ojo con el nombre nuevo."],
      ["Qué hay que decidir si el nombre no empieza con V", "El monograma forma una v. Con otra inicial puede conservarse como símbolo sin letra (la onda de sonido) o rediseñarse; esa decisión es de diseño y no la toma el script."],
      ["En la aplicación", "El nombre visible sale de lib/site.ts (SITE_NAME) y el componente components/logo.tsx. Cambiarlo allí es un trabajo aparte del kit; el script no modifica el repositorio."],
      ["Antes de adoptar un nombre", "Este catálogo no incluye búsqueda de marcas registradas, dominios ni disponibilidad en redes. Eso debe revisarse antes de imprimir o publicar."],
      ["Requisitos del script", "Node.js 20 o superior y las dependencias de package.json (pdf-lib, @pdf-lib/fontkit, culori, pantone-colors y paquetes @fontsource). Se instalan con npm install dentro de esta carpeta."],
    ]
    for (const [a, b2] of bloques) {
      T(p, a, M, y, { font: "sansBold", size: 9.5, color: tinta }); y += 14
      y += T(p, b2, M, y, { size: 8.7, color: tinta, maxW: W - 2 * M, lh: 1.45 }) + 12
    }
  }

  doc.setTitle(`${NOMBRE} · Catálogo de marca`)
  doc.setProducer("generar-kit.mjs")
  if (pages.length !== TOTAL) throw new Error(`Se esperaban ${TOTAL} páginas y hay ${pages.length}`)
  fs.writeFileSync(path.join(SALIDA, "catalogo-de-marca.pdf"), await doc.save())
}
await pdfCatalogo()
console.log("OK ->", SALIDA)
