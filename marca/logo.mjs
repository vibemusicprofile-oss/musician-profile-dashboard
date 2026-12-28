// Geometría de la marca. El ícono son las 7 barras de public/icon.svg, sin
// cambios. Las letras se dibujan aquí, con el mismo trazo redondeado de las
// barras: no dependen de ninguna tipografía ni de su licencia, y quedan
// editables en cualquier programa vectorial.

export const COLOR = {
  negro: "#0A0A0A",
  rojo: "#F04433",
  rojoProfundo: "#C92A1B",
  marfil: "#F6F3EF",
  grafito: "#24221F",
  piedra: "#A8A29B",
}

// x, y, ancho y alto de cada barra en un lienzo de 100 × 100.
const BARRAS = [
  [20.08, 30.96, 40.8], [29.26, 40.48, 31.28], [38.44, 50, 21.76], [46.94, 58.16, 13.6],
  [55.44, 50, 21.76], [64.62, 40.48, 31.28], [73.8, 30.96, 40.8],
]
const ANCHO_BARRA = 6.12
// Caja real del dibujo: sirve para alinear y para medir el área de seguridad.
export const CAJA_ICONO = { x: 20.08, y: 30.96, w: 59.84, h: 40.8 }

export function barras(color, acento) {
  return BARRAS.map(([x, y, h], i) =>
    `<rect x="${x}" y="${y}" width="${ANCHO_BARRA}" height="${h}" rx="3.06" fill="${i === 3 ? acento : color}"/>`).join("")
}

/** Ícono completo. `fondo` null = sólo las barras. */
export function icono({ color, acento, fondo = null, radio = 22 }) {
  return `${fondo ? `<rect width="100" height="100" rx="${radio}" fill="${fondo}"/>` : ""}${barras(color, acento)}`
}

// Letras: altura de x = 100, la base está en y = 100. [ancho, trazos, punto]
const GROSOR = 21
const LETRAS = {
  v: [92, "M0 0L46 100L92 0"],
  i: [0, "M0 0V100", [0, -42]],
  b: [100, "M0 -55V100M0 50A50 50 0 1 0 100 50A50 50 0 1 0 0 50"],
  o: [100, "M0 50A50 50 0 1 0 100 50A50 50 0 1 0 0 50"],
  c: [86, "M86 15A50 50 0 1 0 86 85"],
  e: [100, "M3 50H100A50 50 0 1 0 86 85"],
  n: [84, "M0 0V100M0 42A42 42 0 0 1 84 42V100"],
  a: [100, "M100 0V100M100 50A50 50 0 1 0 0 50A50 50 0 1 0 100 50"],
  r: [46, "M0 0V100M0 46A46 46 0 0 1 46 0"],
  s: [70, "M67 13C58 4 47 0 36 0C18 0 5 9 5 25C5 42 20 46 37 50C55 54 68 59 68 75C68 91 54 100 36 100C22 100 10 96 2 87"],
  u: [84, "M0 0V58A42 42 0 0 0 84 58M84 0V100"],
}
const ESPACIO = 43
const ASTA_DERECHA = "ainu"
const ASTA_IZQUIERDA = "binru"

/** Palabra en trazos. Devuelve el dibujo y su caja, con el grosor incluido. */
export function palabra(nombre, color, acento) {
  let x = 0
  let trazos = ""
  let puntos = ""
  let arriba = 0
  let anterior = ""
  for (const letra of nombre.toLowerCase()) {
    // Dos astas seguidas se ven más juntas que dos curvas: se compensa.
    if (anterior) x += ESPACIO + (ASTA_DERECHA.includes(anterior) ? 8 : -3) + (ASTA_IZQUIERDA.includes(letra) ? 8 : -3)
    anterior = letra
    const glifo = LETRAS[letra]
    if (!glifo) throw new Error(`Falta dibujar la letra "${letra}" en marca/logo.mjs`)
    const [ancho, d, punto] = glifo
    trazos += `<path transform="translate(${x} 0)" d="${d}"/>`
    if (punto) {
      puntos += `<circle cx="${x + punto[0]}" cy="${punto[1]}" r="${GROSOR * 0.62}" fill="${acento}"/>`
      arriba = Math.min(arriba, punto[1] - GROSOR * 0.62 + GROSOR / 2)
    }
    if (letra === "b") arriba = Math.min(arriba, -55)
    x += ancho
  }
  const medio = GROSOR / 2
  return {
    svg: `<g fill="none" stroke="${color}" stroke-width="${GROSOR}" stroke-linecap="round" stroke-linejoin="round">${trazos}</g>${puntos}`,
    caja: { x: -medio, y: arriba - medio, w: x + GROSOR, h: 100 - arriba + GROSOR },
  }
}

const n = valor => Number(valor.toFixed(2))
const colocar = (svg, caja, x, y, escala) =>
  `<g transform="translate(${n(x - caja.x * escala)} ${n(y - caja.y * escala)}) scale(${n(escala * 1000) / 1000})">${svg}</g>`

/**
 * Logotipos. El margen ya incluye el área de seguridad: el alto de la barra
 * central del ícono (un tercio del alto total del dibujo).
 */
export function logotipo(version, { nombre, color, acento, fondo = null }) {
  const iconoSvg = barras(color, acento)
  const texto = palabra(nombre, color, acento)
  let ancho, alto, dibujo, margen
  if (version === "horizontal") {
    const hIcono = 120
    const eIcono = hIcono / CAJA_ICONO.h
    const eTexto = 0.82
    const wIcono = CAJA_ICONO.w * eIcono
    const separacion = 52
    margen = hIcono / 3
    // Las barras y las letras comparten la misma base.
    const base = Math.max(hIcono, texto.caja.h * eTexto)
    ancho = wIcono + separacion + texto.caja.w * eTexto
    alto = base
    dibujo = colocar(iconoSvg, CAJA_ICONO, margen, margen + base - hIcono, eIcono)
      + colocar(texto.svg, texto.caja, margen + wIcono + separacion, margen + base - texto.caja.h * eTexto, eTexto)
  } else if (version === "vertical") {
    const hIcono = 190
    const eIcono = hIcono / CAJA_ICONO.h
    const wIcono = CAJA_ICONO.w * eIcono
    const eTexto = 0.6
    const wTexto = texto.caja.w * eTexto
    const separacion = 62
    margen = hIcono / 3
    ancho = Math.max(wIcono, wTexto)
    alto = hIcono + separacion + texto.caja.h * eTexto
    dibujo = colocar(iconoSvg, CAJA_ICONO, margen + (ancho - wIcono) / 2, margen, eIcono)
      + colocar(texto.svg, texto.caja, margen + (ancho - wTexto) / 2, margen + hIcono + separacion, eTexto)
  } else if (version === "palabra") {
    margen = 40
    ancho = texto.caja.w
    alto = texto.caja.h
    dibujo = colocar(texto.svg, texto.caja, margen, margen, 1)
  } else if (version === "icono") {
    return { ancho: 100, alto: 100, svg: documento(100, 100, icono({ color, acento, fondo }), nombre) }
  } else throw new Error(`Versión desconocida: ${version}`)
  const W = n(ancho + margen * 2)
  const H = n(alto + margen * 2)
  return {
    ancho: W, alto: H,
    svg: documento(W, H, `${fondo ? `<rect width="${W}" height="${H}" fill="${fondo}"/>` : ""}${dibujo}`, nombre),
  }
}

function documento(w, h, contenido, titulo) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${titulo}"><title>${titulo}</title>${contenido}</svg>`
}

// Versiones cromáticas: nombre de archivo → colores. `muestra` es sólo el
// fondo con el que se enseña; los archivos se exportan transparentes.
export const CROMATICAS = {
  "color-sobre-oscuro": { color: COLOR.marfil, acento: COLOR.rojo, muestra: COLOR.negro },
  "color-sobre-claro": { color: COLOR.negro, acento: COLOR.rojo, muestra: COLOR.marfil },
  "negro": { color: "#000000", acento: "#000000", muestra: "#FFFFFF" },
  "blanco": { color: "#FFFFFF", acento: "#FFFFFF", muestra: COLOR.grafito },
  "sobre-rojo": { color: COLOR.negro, acento: COLOR.marfil, muestra: COLOR.rojo },
}
