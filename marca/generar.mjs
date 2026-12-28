// Genera el kit de marca completo para un nombre:
//   node marca/generar.mjs --nombre Vocenario --salida marca/entregables [--capturas carpeta]
// Necesita las tipografías que Next deja en .next/dev después de `next dev`.
// `--capturas` es opcional (m-perfil.png, m-tienda.png, d-perfil.png) y sólo se
// usa en los mockups. Si cambia el nombre, se vuelve a correr y sale todo.
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"
import { COLOR, CROMATICAS, CAJA_ICONO, barras, icono, logotipo } from "./logo.mjs"

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const opcion = (clave, defecto) => {
  const i = process.argv.indexOf(`--${clave}`)
  return i > 0 ? process.argv[i + 1] : defecto
}
const nombre = opcion("nombre", "Vocenario")
const LEMA = "Tu música, tu escenario"
const salida = path.resolve(raiz, opcion("salida", "marca/entregables"), nombre)
const capturas = opcion("capturas", "")
const claves = nombre.toLowerCase()

// ── Tipografías ────────────────────────────────────────────────────────────
const carpetaCss = path.join(raiz, ".next/dev/static/chunks")
function tipografia(archivo, familia, pesos) {
  const css = readdirSync(carpetaCss).find(f => f.includes(`internal_font_google_${archivo}`) && f.endsWith(".css"))
  if (!css) throw new Error(`No encuentro ${familia}: abre la app una vez con next dev`)
  const url = readFileSync(path.join(carpetaCss, css), "utf8").match(/url\("([^"]*-s\.p\.[^"]*)"\)/)[1]
  const datos = readFileSync(path.resolve(carpetaCss, url)).toString("base64")
  return `@font-face{font-family:"${familia}";font-weight:${pesos};src:url(data:font/woff2;base64,${datos}) format("woff2")}`
}
const FUENTES = tipografia("unbounded", "Unbounded", "200 900")
  + tipografia("plus_jakarta_sans", "Plus Jakarta Sans", "200 800")

// ── Utilidades de dibujo ───────────────────────────────────────────────────
const escapar = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;")
function texto(contenido, x, y, { t = 32, c = COLOR.marfil, f = "Plus Jakarta Sans", w = 500, ancla = "start", salto = 1.25 } = {}) {
  const lineas = [].concat(contenido)
  return `<text x="${x}" y="${y}" font-family="${f}, sans-serif" font-size="${t}" font-weight="${w}" fill="${c}" text-anchor="${ancla}">`
    + lineas.map((l, i) => `<tspan x="${x}" dy="${i ? t * salto : 0}">${escapar(l || "&nbsp;").replace("&amp;nbsp;", "&#160;")}</tspan>`).join("") + "</text>"
}
const titulo = (contenido, x, y, o = {}) => texto(contenido, x, y, { f: "Unbounded", w: 700, salto: 1.15, ...o })
const rect = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`
const doc = (w, h, contenido, unidad = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}${unidad}" height="${h}${unidad}" viewBox="0 0 ${w} ${h}">${contenido}</svg>`

/** Logotipo colocado dentro de una caja, centrado en ella. */
function logo(version, cromatica, x, y, w, h) {
  const l = logotipo(version, { nombre, ...CROMATICAS[cromatica] })
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${l.ancho} ${l.alto}">${l.svg.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>`
}
/** Sólo las barras, ajustadas a un ancho. */
function simbolo(x, y, w, color, acento) {
  const e = w / CAJA_ICONO.w
  return `<g transform="translate(${x - CAJA_ICONO.x * e} ${y - CAJA_ICONO.y * e}) scale(${e})">${barras(color, acento)}</g>`
}
/** Recurso gráfico: la V del ícono repetida como una onda que cruza la pieza. */
function onda(x, y, w, alto, { paso = 26, grosor = 12, color = COLOR.grafito, acento = COLOR.rojo } = {}) {
  const perfil = [1, 0.76, 0.53, 0.33, 0.53, 0.76]
  let s = ""
  for (let i = 0; i * paso + grosor <= w; i++) {
    const h = alto * perfil[i % 6]
    s += rect(x + i * paso, y + alto - h, grosor, h, i % 6 === 3 ? acento : color, `rx="${grosor / 2}"`)
  }
  return s
}
const imagen = (archivo, x, y, w, h, clip) => {
  const ruta = capturas && path.join(capturas, archivo)
  if (!ruta || !existsSync(ruta)) return ""
  return `<image href="data:image/png;base64,${readFileSync(ruta).toString("base64")}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMin slice" clip-path="url(#${clip})"/>`
}

// ── Exportación ────────────────────────────────────────────────────────────
const navegador = await chromium.launch()
const escritos = []
const ruta = (...partes) => {
  const archivo = path.join(salida, ...partes)
  mkdirSync(path.dirname(archivo), { recursive: true })
  escritos.push(path.relative(salida, archivo))
  return archivo
}
async function png(svg, w, h, archivo, transparente = true) {
  const pagina = await navegador.newPage({ viewport: { width: Math.round(w), height: Math.round(h) } })
  await pagina.setContent(`<style>${FUENTES}*{margin:0}body{overflow:hidden}body>svg{display:block;width:${w}px;height:${h}px}</style>${svg}`)
  await pagina.evaluate(() => document.fonts.ready)
  await pagina.screenshot({ path: archivo, omitBackground: transparente })
  await pagina.close()
}
async function pdf(svgs, w, h, archivo, unidad = "px") {
  const pagina = await navegador.newPage()
  await pagina.setContent(`<style>${FUENTES}@page{size:${w}${unidad} ${h}${unidad};margin:0}*{margin:0}
    .p{width:${w}${unidad};height:${h}${unidad};overflow:hidden;break-after:page}.p:last-child{break-after:auto}
    .p>svg{display:block;width:100%;height:100%}</style>${svgs.map(s => `<div class="p">${s}</div>`).join("")}`)
  await pagina.evaluate(() => document.fonts.ready)
  await pagina.pdf({ path: archivo, width: `${w}${unidad}`, height: `${h}${unidad}`, printBackground: true })
  await pagina.close()
}
async function pieza(carpeta, id, w, h, contenido, { vectorial = true } = {}) {
  const svg = doc(w, h, contenido)
  if (vectorial) writeFileSync(ruta(carpeta, "editables-svg", `${id}.svg`), svg)
  await png(svg, w, h, ruta(carpeta, `${id}.png`), false)
}

// ── 1. Logotipos ───────────────────────────────────────────────────────────
const VERSIONES = { horizontal: "principal-horizontal", vertical: "secundario-vertical", palabra: "secundario-palabra" }
for (const [version, etiqueta] of Object.entries(VERSIONES)) {
  for (const [cromatica, colores] of Object.entries(CROMATICAS)) {
    const l = logotipo(version, { nombre, ...colores })
    const base = `${claves}-${etiqueta}-${cromatica}`
    writeFileSync(ruta("01-logotipo", "svg", `${base}.svg`), l.svg)
    await pdf([l.svg], l.ancho, l.alto, ruta("01-logotipo", "pdf", `${base}.pdf`))
    const ancho = version === "vertical" ? 1200 : 2000
    await png(l.svg, ancho, Math.round((ancho * l.alto) / l.ancho), ruta("01-logotipo", "png", `${base}.png`))
  }
}
for (const [cromatica, { color, acento }] of Object.entries(CROMATICAS)) {
  const m = 12
  const svg = doc(CAJA_ICONO.w + m * 2, CAJA_ICONO.h + m * 2, simbolo(m, m, CAJA_ICONO.w, color, acento))
  writeFileSync(ruta("01-logotipo", "svg", `simbolo-${cromatica}.svg`), svg)
  await png(svg, 1200, Math.round((1200 * (CAJA_ICONO.h + m * 2)) / (CAJA_ICONO.w + m * 2)), ruta("01-logotipo", "png", `simbolo-${cromatica}.png`))
}

// ── 2. Íconos de app y web ─────────────────────────────────────────────────
const cuadro = (radio, escala = 1) => doc(100, 100,
  `${rect(0, 0, 100, 100, COLOR.negro, `rx="${radio}"`)}<g transform="translate(50 50) scale(${escala}) translate(-50 -51.36)">${barras("#FFFFFF", COLOR.rojo)}</g>`)
const redondeado = doc(100, 100, icono({ color: "#FFFFFF", acento: COLOR.rojo, fondo: COLOR.negro }))
writeFileSync(ruta("02-iconos-app", "icono-redondeado.svg"), redondeado)
writeFileSync(ruta("02-iconos-app", "icono-cuadrado.svg"), cuadro(0))
for (const t of [16, 32, 48, 180, 192, 512]) await png(redondeado, t, t, ruta("02-iconos-app", `web-${t}.png`))
await png(cuadro(0), 1024, 1024, ruta("02-iconos-app", "app-store-1024-sin-transparencia.png"), false)
await png(cuadro(0), 512, 512, ruta("02-iconos-app", "google-play-512.png"), false)
await png(cuadro(0, 0.82), 512, 512, ruta("02-iconos-app", "android-maskable-512.png"), false)

// ── 3. Redes sociales ──────────────────────────────────────────────────────
const fondo = (w, h) => rect(0, 0, w, h, COLOR.negro)
const REDES = "03-redes"
// Se recorta en círculo: el símbolo ocupa poco más de la mitad.
await pieza(REDES, "foto-de-perfil-1080", 1080, 1080, fondo(1080, 1080) + simbolo(250, 342, 580, COLOR.marfil, COLOR.rojo))
await pieza(REDES, "facebook-portada-1640x720", 1640, 720, fondo(1640, 720)
  + onda(0, 520, 1640, 200) + logo("horizontal", "color-sobre-oscuro", 420, 120, 800, 220)
  + texto(LEMA, 820, 410, { t: 40, ancla: "middle" }))
// YouTube muestra en todos los dispositivos sólo el centro de 1235 × 338.
await pieza(REDES, "youtube-banner-2560x1440", 2560, 1440, fondo(2560, 1440)
  + onda(0, 1100, 2560, 340, { paso: 40, grosor: 18 }) + logo("horizontal", "color-sobre-oscuro", 830, 565, 900, 210)
  + texto(LEMA, 1280, 845, { t: 46, ancla: "middle" }))
await pieza(REDES, "youtube-marca-de-agua-150", 150, 150, fondo(150, 150) + simbolo(28, 43, 94, COLOR.marfil, COLOR.rojo))
await pieza(REDES, "plantilla-youtube-miniatura-1280x720", 1280, 720, fondo(1280, 720)
  + rect(700, 0, 580, 720, COLOR.grafito) + texto("Foto del artista", 990, 370, { t: 30, c: COLOR.piedra, ancla: "middle" })
  + titulo(["Título", "del video"], 70, 270, { t: 92 }) + rect(70, 430, 120, 12, COLOR.rojo, 'rx="6"')
  + simbolo(70, 580, 110, COLOR.marfil, COLOR.rojo))
const pie = (w, h) => logo("horizontal", "color-sobre-oscuro", 40, h - 170, 420, 120)
  + texto("@usuario", w - 80, h - 98, { t: 30, c: COLOR.piedra, ancla: "end" })
await pieza(REDES, "plantilla-post-artista-1080x1350", 1080, 1350, fondo(1080, 1350)
  + rect(80, 80, 920, 760, COLOR.grafito, 'rx="48"') + texto("Foto del artista", 540, 470, { t: 34, c: COLOR.piedra, ancla: "middle" })
  + titulo("Nombre artístico", 80, 960, { t: 62 }) + texto("Rol · Ciudad · Género", 80, 1030, { t: 38, c: COLOR.piedra })
  + texto("Escucha su perfil en el enlace", 80, 1110, { t: 34, c: COLOR.rojo, w: 700 }) + pie(1080, 1350))
await pieza(REDES, "plantilla-post-lanzamiento-1080x1350", 1080, 1350, rect(0, 0, 1080, 1350, COLOR.rojo)
  + `<circle cx="540" cy="470" r="360" fill="${COLOR.negro}"/><circle cx="540" cy="470" r="270" fill="none" stroke="${COLOR.grafito}" stroke-width="3"/><circle cx="540" cy="470" r="200" fill="none" stroke="${COLOR.grafito}" stroke-width="3"/><circle cx="540" cy="470" r="125" fill="${COLOR.marfil}"/>`
  + texto("Portada", 540, 482, { t: 32, c: COLOR.negro, ancla: "middle" })
  + titulo("Título del tema", 80, 970, { t: 66, c: COLOR.negro }) + texto("Nombre artístico · Fecha de salida", 80, 1040, { t: 38, c: COLOR.negro, w: 600 })
  + logo("horizontal", "sobre-rojo", 40, 1180, 420, 120))
await pieza(REDES, "plantilla-post-consejo-1080x1350", 1080, 1350, rect(0, 0, 1080, 1350, COLOR.marfil)
  + texto("Consejo", 80, 150, { t: 36, c: COLOR.rojoProfundo, w: 700 })
  + titulo(["Escribe aquí", "una idea útil", "y concreta"], 80, 300, { t: 82, c: COLOR.negro })
  + texto(["Explícala en dos o tres líneas, con un", "ejemplo que se pueda aplicar hoy."], 80, 680, { t: 42, c: COLOR.grafito })
  + onda(80, 900, 920, 190, { color: "#D9D3CB" }) + logo("horizontal", "color-sobre-claro", 40, 1180, 420, 120))
// Historias y verticales: libres los 250 px de arriba y los 340 de abajo.
const vertical = (a, b) => fondo(1080, 1920) + rect(80, 300, 920, 780, COLOR.grafito, 'rx="48"')
  + texto("Foto o video", 540, 700, { t: 36, c: COLOR.piedra, ancla: "middle" })
  + titulo(a, 80, 1210, { t: 74 }) + texto(b, 80, 1400, { t: 42, c: COLOR.piedra }) + simbolo(80, 1460, 120, COLOR.marfil, COLOR.rojo)
await pieza(REDES, "plantilla-historia-1080x1920", 1080, 1920, vertical(["Mensaje", "principal"], "Detalle breve"))
await pieza(REDES, "plantilla-tiktok-reel-portada-1080x1920", 1080, 1920, vertical(["Título", "del video"], "Serie o tema"))

// ── 4. Tiendas ─────────────────────────────────────────────────────────────
await pieza("04-tiendas", "google-play-grafico-1024x500", 1024, 500, fondo(1024, 500)
  + onda(0, 380, 1024, 120, { paso: 22, grosor: 10 }) + logo("horizontal", "color-sobre-oscuro", 172, 90, 680, 180)
  + texto(LEMA, 512, 320, { t: 32, ancla: "middle" }))

// ── 5. Papelería (milímetros; las tarjetas llevan 3 mm de sangrado) ────────
const PAP = "05-papeleria"
async function impreso(id, w, h, caras) {
  const svgs = caras.map(c => doc(w, h, c, "mm"))
  svgs.forEach((s, i) => writeFileSync(ruta(PAP, "editables-svg", `${id}${caras.length > 1 ? `-${i + 1}` : ""}.svg`), s))
  await pdf(svgs, w, h, ruta(PAP, `${id}.pdf`), "mm")
}
await impreso("tarjeta-91x61mm-con-sangrado", 91, 61, [
  rect(0, 0, 91, 61, COLOR.negro) + logo("vertical", "color-sobre-oscuro", 23, 10, 45, 41),
  rect(0, 0, 91, 61, COLOR.marfil) + titulo("Nombre y apellido", 9, 20, { t: 4.6, c: COLOR.negro })
    + texto("Cargo", 9, 26, { t: 3, c: COLOR.rojoProfundo, w: 700 })
    + texto(["correo@dominio", "Teléfono", "dominio"], 9, 41, { t: 2.8, c: COLOR.grafito, salto: 1.5 })
    + simbolo(66, 42, 16, COLOR.negro, COLOR.rojo),
])
await impreso("hoja-membretada-a4", 210, 297, [rect(0, 0, 210, 297, "#FFFFFF")
  + logo("horizontal", "color-sobre-claro", 14, 10, 62, 20)
  + texto("Razón social · RUC · dirección · correo · dominio", 20, 284, { t: 2.8, c: COLOR.grafito })
  + rect(20, 277, 18, 1, COLOR.rojo, 'rx="0.5"')])
await impreso("sobre-dl-220x110mm", 220, 110, [rect(0, 0, 220, 110, "#FFFFFF")
  + logo("horizontal", "color-sobre-claro", 8, 8, 62, 20)
  + texto("Remitente · dirección", 14, 100, { t: 2.8, c: COLOR.grafito })])
await impreso("credencial-86x124mm-con-sangrado", 92, 130, [rect(0, 0, 92, 130, COLOR.negro)
  + `<rect x="38" y="9" width="16" height="4" rx="2" fill="${COLOR.marfil}"/>` + logo("horizontal", "color-sobre-oscuro", 14, 20, 64, 20)
  + titulo("Nombre", 46, 70, { t: 8, ancla: "middle" }) + texto("Rol en el evento", 46, 79, { t: 4, c: COLOR.piedra, ancla: "middle" })
  + onda(0, 104, 92, 26, { paso: 4, grosor: 1.9 })])
writeFileSync(ruta(PAP, "firma-de-correo.html"), `<!doctype html><meta charset="utf-8"><title>Firma</title>
<table cellpadding="0" cellspacing="0" style="font-family:Arial,sans-serif;font-size:14px;color:${COLOR.negro}"><tr>
<td style="border-left:4px solid ${COLOR.rojo};padding-left:14px"><strong>Nombre y apellido</strong><br>Cargo · ${nombre}<br>
<span style="color:#5f5a55">correo@dominio · dominio</span></td></tr></table>\n`)

// ── 6. Aplicaciones y mockups (dibujados; no son fotos de productos reales) ─
const MOCK = "06-aplicaciones-y-mockups"
const telefono = (x, y, w, archivo, id) => {
  const h = w * 2.1
  return `<clipPath id="${id}"><rect x="${x + 12}" y="${y + 12}" width="${w - 24}" height="${h - 24}" rx="38"/></clipPath>`
    + rect(x, y, w, h, "#2E2B28", 'rx="50"') + rect(x + 12, y + 12, w - 24, h - 24, COLOR.negro, 'rx="38"')
    + imagen(archivo, x + 12, y + 12, w - 24, h - 24, id)
}
await pieza(MOCK, "app-en-telefono", 1600, 1200, rect(0, 0, 1600, 1200, COLOR.rojo)
  + telefono(330, 90, 440, "m-perfil.png", "t1") + telefono(830, 190, 440, "m-tienda.png", "t2"), { vectorial: false })
const polera = `<path d="M560 250L700 190C740 250 860 250 900 190L1040 250L1180 440L1060 520L1010 460V1010H590V460L540 520L420 440Z" fill="${COLOR.negro}"/>`
await pieza(MOCK, "polera", 1600, 1200, rect(0, 0, 1600, 1200, "#DCD6CE") + polera + simbolo(690, 430, 220, COLOR.marfil, COLOR.rojo))
await pieza(MOCK, "bolsa-de-tela", 1600, 1200, rect(0, 0, 1600, 1200, COLOR.grafito)
  + `<path d="M640 420V270C640 130 960 130 960 270V420" fill="none" stroke="${COLOR.marfil}" stroke-width="26"/>`
  + rect(500, 390, 600, 660, COLOR.marfil, 'rx="10"') + logo("vertical", "color-sobre-claro", 600, 500, 400, 420))
await pieza(MOCK, "senaletica-escenario", 1600, 1200, rect(0, 0, 1600, 1200, "#DCD6CE")
  + rect(250, 130, 1100, 300, COLOR.negro, 'rx="24"') + logo("horizontal", "color-sobre-oscuro", 400, 180, 800, 200)
  + [["Escenario", COLOR.rojo, COLOR.negro], ["Camerinos", COLOR.negro, COLOR.marfil], ["Ingreso", COLOR.marfil, COLOR.negro]].map(([t, f, c], i) =>
    rect(250 + i * 380, 520, 340, 480, f, 'rx="24"') + simbolo(350 + i * 380, 620, 140, c, f === COLOR.rojo ? COLOR.marfil : COLOR.rojo)
    + titulo(t, 420 + i * 380, 890, { t: 36, c, ancla: "middle" })).join(""))
await pieza(MOCK, "vinilo-funda-y-etiqueta", 1600, 1200, rect(0, 0, 1600, 1200, COLOR.rojoProfundo)
  + `<circle cx="1010" cy="600" r="400" fill="${COLOR.negro}"/>` + [330, 280, 230].map(r => `<circle cx="1010" cy="600" r="${r}" fill="none" stroke="${COLOR.grafito}" stroke-width="3"/>`).join("")
  + `<circle cx="1010" cy="600" r="150" fill="${COLOR.marfil}"/>` + simbolo(1060, 560, 80, COLOR.negro, COLOR.rojo)
  + rect(190, 200, 800, 800, COLOR.grafito, 'rx="8"') + onda(190, 640, 800, 360, { paso: 40, grosor: 18, color: COLOR.marfil })
  + titulo(["Título", "del álbum"], 250, 330, { t: 72 }))
await pieza(MOCK, "stickers", 1600, 1200, rect(0, 0, 1600, 1200, "#DCD6CE")
  + `<circle cx="430" cy="420" r="250" fill="${COLOR.negro}"/>` + simbolo(280, 320, 300, COLOR.marfil, COLOR.rojo)
  + rect(780, 220, 640, 260, COLOR.rojo, 'rx="130"') + logo("horizontal", "sobre-rojo", 820, 260, 560, 180)
  + rect(230, 780, 700, 240, COLOR.marfil, 'rx="32"') + logo("palabra", "color-sobre-claro", 280, 820, 600, 160)
  + rect(1040, 620, 400, 400, COLOR.negro, 'rx="88"') + simbolo(1120, 740, 240, COLOR.marfil, COLOR.rojo))
await pieza(MOCK, "etiqueta-para-merch", 900, 1400, rect(0, 0, 900, 1400, COLOR.marfil)
  + `<circle cx="450" cy="130" r="34" fill="#DCD6CE"/>` + logo("vertical", "color-sobre-claro", 180, 240, 540, 480)
  + titulo("Nombre del producto", 450, 900, { t: 40, c: COLOR.negro, ancla: "middle" })
  + texto("Artista · talla · precio", 450, 970, { t: 34, c: COLOR.grafito, ancla: "middle" }) + onda(0, 1200, 900, 200, { color: COLOR.negro }))

// ── 7. Manual de marca ─────────────────────────────────────────────────────
const W = 1600
const H = 900
let numero = 0
function pagina(tituloPagina, contenido, claro = false) {
  numero++
  const c = claro ? COLOR.negro : COLOR.marfil
  return doc(W, H, rect(0, 0, W, H, claro ? COLOR.marfil : COLOR.negro)
    + titulo(tituloPagina, 100, 150, { t: 50, c }) + contenido
    + texto(`${nombre} · Manual de marca · propuesta`, 100, 850, { t: 18, c: claro ? "#5f5a55" : COLOR.piedra })
    + texto(String(numero + 1), 1500, 850, { t: 18, c: claro ? "#5f5a55" : COLOR.piedra, ancla: "end" }))
}
const parrafo = (lineas, x, y, c = COLOR.marfil, t = 26) => texto(lineas, x, y, { t, c, salto: 1.5 })
const tarjetaLogo = (cromatica, x, y, w, h, etiqueta, version = "horizontal") =>
  rect(x, y, w, h, CROMATICAS[cromatica].muestra, `rx="20" stroke="#B9B2A9" stroke-width="1"`)
  + logo(version, cromatica, x + w * 0.1, y + h * 0.12, w * 0.8, h * 0.76)
  + texto(etiqueta, x, y + h + 32, { t: 20, c: "#3b3733" })

const principal = logotipo("horizontal", { nombre, ...CROMATICAS["color-sobre-claro"] })
// El margen del archivo ES el área de seguridad (la barra central).
const anchoSeg = 1000
const eSeg = anchoSeg / principal.ancho
const altoSeg = principal.alto * eSeg
const mSeg = 40 * eSeg
const incorrecto = (i, dibujo, etiqueta) => {
  const x = 100 + (i % 3) * 480
  const y = 220 + Math.floor(i / 3) * 300
  return rect(x, y, 440, 210, "#FFFFFF", 'rx="20" stroke="#B9B2A9"') + dibujo(x, y)
    + `<path d="M${x + 398} ${y + 18}l22 22m0-22l-22 22" stroke="${COLOR.rojoProfundo}" stroke-width="6" stroke-linecap="round"/>`
    + texto(etiqueta, x, y + 244, { t: 20, c: "#3b3733" })
}
const muestras = [
  ["Negro escenario", COLOR.negro, "10 · 10 · 10", COLOR.marfil, "Fondo principal"],
  ["Rojo", COLOR.rojo, "240 · 68 · 51", COLOR.negro, "Acento, con texto negro"],
  ["Marfil", COLOR.marfil, "246 · 243 · 239", COLOR.negro, "Texto y fondo claro"],
  ["Rojo profundo", COLOR.rojoProfundo, "201 · 42 · 27", "#FFFFFF", "Acento sobre claro"],
  ["Grafito", COLOR.grafito, "36 · 34 · 31", COLOR.marfil, "Superficies"],
  ["Piedra", COLOR.piedra, "168 · 162 · 155", COLOR.negro, "Texto secundario"],
]
const paginas = [
  doc(W, H, rect(0, 0, W, H, COLOR.negro) + onda(0, 640, W, 260, { paso: 40, grosor: 18 })
    + logo("horizontal", "color-sobre-oscuro", 350, 200, 900, 240)
    + texto("Manual de marca · propuesta, sujeta a la búsqueda de antecedentes en Indecopi", 800, 520, { t: 26, ancla: "middle", c: COLOR.piedra })),
  pagina("La idea", parrafo([
    "El símbolo es una V hecha con siete barras de sonido. Son simétricas y la del",
    "centro, la más corta, está encendida en rojo: es el punto donde empieza a sonar.",
    "", "La palabra usa el mismo trazo redondeado de las barras. Si el nombre lleva una i,",
    "su punto repite el rojo del centro.",
    "", `Lema: “${LEMA}”.`], 100, 260) + simbolo(1180, 560, 300, COLOR.marfil, COLOR.rojo)),
  pagina("Logotipo y versiones", [["horizontal", "Principal: es la primera opción"], ["vertical", "Vertical: espacios cuadrados"], ["palabra", "Palabra: si el símbolo ya está cerca"]]
    .map(([v, e], i) => tarjetaLogo("color-sobre-claro", 100 + i * 480, 260, 440, 380, e, v)).join(""), true),
  pagina("Versiones cromáticas", [["color-sobre-oscuro", "Color sobre oscuro"], ["color-sobre-claro", "Color sobre claro"], ["sobre-rojo", "Sobre rojo"], ["negro", "Una tinta, negro"], ["blanco", "Una tinta, blanco"]]
    .map(([c, e], i) => tarjetaLogo(c, 100 + (i % 3) * 480, 220 + Math.floor(i / 3) * 300, 440, 210, e)).join(""), true),
  pagina("Área de seguridad", `<svg x="300" y="250" width="${anchoSeg}" height="${altoSeg}" viewBox="0 0 ${principal.ancho} ${principal.alto}">${principal.svg.replace(/^<svg[^>]*>|<\/svg>$/g, "")}</svg>`
    + `<rect x="300" y="250" width="${anchoSeg}" height="${altoSeg}" fill="none" stroke="${COLOR.rojo}" stroke-width="3" stroke-dasharray="12 10"/>`
    + `<rect x="${300 + mSeg}" y="${250 + mSeg}" width="${anchoSeg - mSeg * 2}" height="${altoSeg - mSeg * 2}" fill="none" stroke="#B9B2A9" stroke-width="2"/>`
    + parrafo(["El margen mínimo es el alto de la barra roja del centro, un tercio del alto del", "símbolo. Dentro de la línea punteada no va ningún otro elemento. Los archivos", "del logotipo horizontal ya incluyen este margen."], 100, 690, COLOR.negro, 24), true),
  pagina("Tamaño mínimo", [["Horizontal", "120 px de ancho", "32 mm impreso"], ["Vertical", "72 px de ancho", "20 mm impreso"], ["Símbolo", "16 px de ancho", "5 mm impreso"]]
    .map(([a, b, c], i) => rect(100 + i * 480, 260, 440, 320, COLOR.grafito, 'rx="20"') + titulo(a, 140 + i * 480, 350, { t: 34 })
      + parrafo([b, c], 140 + i * 480, 430)).join("")
    + parrafo(["Por debajo de estas medidas, usa sólo el símbolo. Imprime una prueba antes de", "producir: el resultado cambia según el material."], 100, 680)),
  pagina("Usos correctos", [["color-sobre-oscuro", "Fondo liso y oscuro"], ["color-sobre-claro", "Fondo liso y claro"], ["sobre-rojo", "Negro sobre rojo"]]
    .map(([c, e], i) => tarjetaLogo(c, 100 + i * 480, 230, 440, 260, e)).join("")
    + parrafo(["Usa los archivos originales y elige la versión según el contraste del fondo.", "Sobre una foto, pon el logotipo en una zona lisa o dentro de un bloque de color."], 100, 640, COLOR.negro), true),
  pagina("Usos incorrectos", [
    [(x, y) => `<g transform="translate(${x + 40} ${y + 75}) scale(1 .5)">${logo("horizontal", "color-sobre-claro", 0, 0, 360, 120)}</g>`, "No lo deformes"],
    [(x, y) => `<g transform="rotate(-12 ${x + 220} ${y + 105})">${logo("horizontal", "color-sobre-claro", x + 50, y + 45, 340, 120)}</g>`, "No lo inclines"],
    [(x, y) => simbolo(x + 150, y + 55, 140, "#2F6BFF", "#19C37D"), "No cambies los colores"],
    [(x, y) => rect(x + 1, y + 1, 438, 208, COLOR.negro, 'rx="20"') + logo("horizontal", "color-sobre-claro", x + 50, y + 45, 340, 120), "No lo uses sin contraste"],
    [(x, y) => `<g opacity=".25" transform="translate(8 8)">${logo("horizontal", "negro", x + 50, y + 45, 340, 120)}</g>${logo("horizontal", "color-sobre-claro", x + 50, y + 45, 340, 120)}`, "No agregues sombras ni efectos"],
    [(x, y) => `<g transform="rotate(180 ${x + 220} ${y + 105})">${simbolo(x + 150, y + 55, 140, COLOR.negro, COLOR.rojo)}</g>`, "No gires ni reordenes las barras"],
  ].map(([d, e], i) => incorrecto(i, d, e)).join(""), true),
  pagina("Colores", muestras.map(([n, hex, rgb, c, uso], i) => {
    const x = 100 + (i % 3) * 480
    const y = 210 + Math.floor(i / 3) * 300
    return rect(x, y, 440, 270, hex, 'rx="20" stroke="#5f5a55"') + titulo(n, x + 30, y + 65, { t: 26, c })
      + texto([hex, `RGB ${rgb}`, uso], x + 30, y + 125, { t: 22, c, salto: 1.6 })
  }).join("")),
  pagina("Color y contraste", parrafo([
    "Sobre el rojo, el texto va en negro. El blanco no llega al contraste AA de 4,5:1.",
    "Sobre fondos claros, los textos rojos usan rojo profundo.",
    "El rojo señala una sola cosa por pieza: la acción o el dato más importante.",
    "", "Para imprimir, pide a la imprenta la conversión a CMYK o Pantone con una prueba",
    "física. Este manual no define esos valores porque aún no se han comprobado."], 100, 260)
    + rect(100, 640, 440, 110, COLOR.rojo, 'rx="20"') + texto("Escuchar ahora", 320, 706, { t: 30, c: COLOR.negro, w: 700, ancla: "middle" })),
  pagina("Tipografías", titulo("Unbounded", 100, 310, { t: 84 }) + parrafo(["Títulos cortos. Peso 700. No la uses en párrafos."], 100, 370, COLOR.piedra)
    + texto("Plus Jakarta Sans", 100, 530, { t: 84, w: 700 }) + parrafo(["Textos, botones y datos. Pesos 500 y 700. Interlineado de 1,5 en párrafos."], 100, 590, COLOR.piedra)
    + parrafo(["Ninguna de las dos reemplaza a las letras del logotipo, que están dibujadas aparte.", "Revisa la licencia de cada tipografía antes de distribuir sus archivos."], 100, 710)),
  pagina("Recursos gráficos", parrafo(["La onda repite las barras del símbolo. Va en un borde de la pieza, sin tapar el", "texto, y siempre conserva el ritmo: una barra roja cada seis."], 100, 240, COLOR.negro)
    + onda(100, 360, 1400, 170, { color: "#CFC8BF" })
    + parrafo(["Fotos: artistas reales, con permiso, en ensayo, estudio o escenario.", "Íconos: de línea, con puntas redondeadas.", "Movimiento: las barras suben desde la base, en 600 ms o menos. Con movimiento reducido,", "se muestran quietas."], 100, 620, COLOR.negro, 24), true),
  pagina("Voz", parrafo([
    "Hablamos de tú, en español claro y sin prometer fama ni resultados.",
    "", "Sí: “Publica tu música y recibe consultas en un solo lugar.”",
    "No: “Revoluciona tu carrera y hazte viral.”",
    "", "Sí: “No pudimos subir el audio. Revisa tu conexión y vuelve a intentarlo.”",
    "No: “¡Ups! Algo salió mal.”"], 100, 260)),
  pagina("Aplicaciones", simbolo(160, 330, 260, COLOR.negro, COLOR.rojo) + rect(560, 240, 440, 440, COLOR.rojo, 'rx="20"') + logo("vertical", "sobre-rojo", 610, 280, 340, 360)
    + rect(1060, 240, 440, 440, COLOR.negro, 'rx="20"') + logo("horizontal", "color-sobre-oscuro", 1090, 360, 380, 120) + onda(1060, 580, 440, 100, { paso: 22, grosor: 10 })
    + parrafo(["Los archivos para redes, papelería, tiendas y merch están en las carpetas del kit."], 100, 770, COLOR.negro, 24), true),
]
await pdf(paginas, W, H, ruta("07-manual-de-marca", `${claves}-manual-de-marca.pdf`))
for (const i of paginas.keys()) await png(paginas[i], W, H, ruta("07-manual-de-marca", "vistas-previas", `pagina-${String(i + 1).padStart(2, "0")}.png`), false)

await navegador.close()
writeFileSync(path.join(salida, "INDICE.txt"), `Kit de marca: ${nombre} (propuesta)\n\n${escritos.sort().join("\n")}\n`)
console.log(`${escritos.length} archivos en ${salida}`)
