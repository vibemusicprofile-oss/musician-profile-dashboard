// Piezas de motion, 3D/AR y creative coding a partir del mismo ícono:
//   node marca/experiencias.mjs --nombre Vocenario
// · logo-animado.svg      las barras suben desde la base (quieto con movimiento reducido)
// · icono-3d.glb          modelo 3D real, en metros, para visores 3D y de AR
// · experiencia-web.html  las barras responden al puntero, al teclado y a un tono
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { COLOR } from "./logo.mjs"

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const i = process.argv.indexOf("--nombre")
const nombre = i > 0 ? process.argv[i + 1] : "Vocenario"
const salida = path.join(raiz, "marca/entregables", nombre, "08-motion-3d-y-codigo")
mkdirSync(salida, { recursive: true })

// Las mismas barras de public/icon.svg: x y alto; todas apoyan en y = 71,76.
const BARRAS = [[20.08, 40.8], [29.26, 31.28], [38.44, 21.76], [46.94, 13.6], [55.44, 21.76], [64.62, 31.28], [73.8, 40.8]]
const ANCHO = 6.12
const BASE = 71.76

// ── Motion ─────────────────────────────────────────────────────────────────
// Empieza la barra roja y las demás suben hacia los lados: 600 ms en total.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="${nombre}"><title>${nombre}</title>
<style>
.b{transform-box:fill-box;transform-origin:50% 100%;animation:subir .36s cubic-bezier(.2,.8,.2,1) both}
@keyframes subir{from{transform:scaleY(.05)}}
@media (prefers-reduced-motion:reduce){.b{animation:none}}
</style>
<rect width="100" height="100" rx="22" fill="${COLOR.negro}"/>
${BARRAS.map(([x, h], n) => `<rect class="b" style="animation-delay:${Math.abs(n - 3) * 80}ms" x="${x}" y="${(BASE - h).toFixed(2)}" width="${ANCHO}" height="${h}" rx="3.06" fill="${n === 3 ? COLOR.rojo : "#FFFFFF"}"/>`).join("\n")}
</svg>
`
writeFileSync(path.join(salida, "logo-animado.svg"), svg)

// ── 3D / AR ────────────────────────────────────────────────────────────────
// Cada barra es una cápsula. El modelo mide 20 cm de ancho y se apoya en el
// piso (y = 0), para que en AR aparezca sobre la mesa y no atravesándola.
const ESCALA = 0.2 / (73.8 + ANCHO - 20.08)
const RADIO = (ANCHO / 2) * ESCALA
const GAJOS = 24
const ANILLOS = 8

function capsula(cx, alto) {
  const pos = []
  const nor = []
  const idx = []
  const perfil = []
  for (let a = 0; a <= ANILLOS; a++) {
    const t = -Math.PI / 2 + (a / ANILLOS) * (Math.PI / 2)
    perfil.push([Math.cos(t), Math.sin(t), RADIO])
  }
  for (let a = 0; a <= ANILLOS; a++) {
    const t = (a / ANILLOS) * (Math.PI / 2)
    perfil.push([Math.cos(t), Math.sin(t), alto - RADIO])
  }
  for (const [c, s, centro] of perfil) {
    for (let g = 0; g <= GAJOS; g++) {
      const f = (g / GAJOS) * Math.PI * 2
      const n = [c * Math.cos(f), s, c * Math.sin(f)]
      nor.push(...n)
      pos.push(cx + n[0] * RADIO, centro + n[1] * RADIO, n[2] * RADIO)
    }
  }
  const fila = GAJOS + 1
  for (let p = 0; p < perfil.length - 1; p++) {
    for (let g = 0; g < GAJOS; g++) {
      const a = p * fila + g
      // Antihorario visto desde afuera, como pide glTF.
      // En los polos un lado mide cero: ese triángulo no existe.
      if (p > 0) idx.push(a, a + fila, a + 1)
      if (p < perfil.length - 2) idx.push(a + 1, a + fila, a + fila + 1)
    }
  }
  return { pos, nor, idx }
}

function unir(piezas) {
  const r = { pos: [], nor: [], idx: [] }
  for (const p of piezas) {
    const base = r.pos.length / 3
    r.pos.push(...p.pos)
    r.nor.push(...p.nor)
    r.idx.push(...p.idx.map(v => v + base))
  }
  return r
}

const centroX = 50
const pieza = ([x, h]) => capsula((x + ANCHO / 2 - centroX) * ESCALA, h * ESCALA)
const mallas = [unir(BARRAS.filter((_, n) => n !== 3).map(pieza)), unir([pieza(BARRAS[3])])]

const trozos = []
const bufferViews = []
const accessors = []
let largo = 0
function agregar(datos, target, accesor) {
  const bytes = Buffer.from(datos.buffer)
  bufferViews.push({ buffer: 0, byteOffset: largo, byteLength: bytes.length, target })
  trozos.push(bytes)
  largo += bytes.length
  if (largo % 4) {
    const relleno = Buffer.alloc(4 - (largo % 4))
    trozos.push(relleno)
    largo += relleno.length
  }
  accessors.push({ bufferView: bufferViews.length - 1, ...accesor })
  return accessors.length - 1
}
const primitivas = mallas.map((m, material) => {
  const p = new Float32Array(m.pos)
  const eje = k => Array.from({ length: p.length / 3 }, (_, v) => p[v * 3 + k])
  const POSITION = agregar(p, 34962, {
    componentType: 5126, count: p.length / 3, type: "VEC3",
    min: [0, 1, 2].map(k => Math.min(...eje(k))), max: [0, 1, 2].map(k => Math.max(...eje(k))),
  })
  const NORMAL = agregar(new Float32Array(m.nor), 34962, { componentType: 5126, count: m.nor.length / 3, type: "VEC3" })
  const indices = agregar(new Uint16Array(m.idx), 34963, { componentType: 5123, count: m.idx.length, type: "SCALAR" })
  return { attributes: { POSITION, NORMAL }, indices, material }
})
// glTF guarda el color en espacio lineal, no en sRGB.
const lineal = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255)
  .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).concat(1)
const gltf = {
  asset: { version: "2.0", generator: "marca/experiencias.mjs" },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: nombre }],
  meshes: [{ name: "icono", primitives: primitivas }],
  materials: [["marfil", COLOR.marfil], ["rojo", COLOR.rojo]].map(([name, hex]) => ({
    name, pbrMetallicRoughness: { baseColorFactor: lineal(hex), metallicFactor: 0, roughnessFactor: 0.4 },
  })),
  accessors, bufferViews, buffers: [{ byteLength: largo }],
}
let json = Buffer.from(JSON.stringify(gltf))
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)])
const bin = Buffer.concat(trozos)
const entero = (...valores) => { const b = Buffer.alloc(valores.length * 4); valores.forEach((v, k) => b.writeUInt32LE(v, k * 4)); return b }
writeFileSync(path.join(salida, "icono-3d.glb"), Buffer.concat([
  entero(0x46546c67, 2, 12 + 8 + json.length + 8 + bin.length),
  entero(json.length, 0x4e4f534a), json,
  entero(bin.length, 0x004e4942), bin,
]))

// ── Creative coding ────────────────────────────────────────────────────────
writeFileSync(path.join(salida, "experiencia-web.html"), `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${nombre} · barras en vivo</title>
<style>
html,body{margin:0;height:100%;background:${COLOR.negro};color:${COLOR.marfil};font-family:system-ui,sans-serif}
main{min-height:100%;display:grid;place-content:center;justify-items:center;gap:28px;padding:24px;box-sizing:border-box}
#barras{display:flex;align-items:flex-end;gap:min(2.6vw,18px);height:min(52vh,420px)}
button.barra{width:min(9vw,56px);min-width:24px;border:0;border-radius:999px;padding:0;background:${COLOR.marfil};transform-origin:50% 100%;cursor:pointer;touch-action:manipulation}
button.barra:nth-child(4){background:${COLOR.rojo}}
button:focus-visible{outline:3px solid ${COLOR.rojo};outline-offset:4px}button.barra:nth-child(4):focus-visible{outline-color:${COLOR.marfil}}
#sonido{min-height:44px;padding:0 20px;border-radius:12px;border:1px solid #6b6661;background:transparent;color:inherit;font:600 16px system-ui}
p{margin:0;max-width:32rem;text-align:center;line-height:1.5;color:${COLOR.piedra}}
</style></head><body><main>
<div id="barras" role="group" aria-label="Siete barras que suenan"></div>
<button id="sonido" type="button" aria-pressed="false">Activar sonido</button>
<p>Mueve el puntero, toca una barra o usa las teclas del 1 al 7. No usa el micrófono ni envía datos.</p>
</main><script>
const altos=${JSON.stringify(BARRAS.map(([, h]) => Math.round((h / 40.8) * 100)))}
// Escala pentatónica: cualquier combinación de barras suena bien.
const notas=[220,261.63,293.66,329.63,392,440,523.25]
const quieto=matchMedia('(prefers-reduced-motion: reduce)')
const grupo=document.getElementById('barras'),boton=document.getElementById('sonido')
const energia=notas.map(()=>0)
let audio=null,activo=false,cuadro=0
const barras=altos.map((alto,n)=>{const b=document.createElement('button');b.type='button';b.className='barra';b.style.height=alto+'%'
b.setAttribute('aria-label','Nota '+(n+1));b.onclick=()=>tocar(n);grupo.append(b);return b})
function dibujar(){cuadro=0;let sigue=false
barras.forEach((b,n)=>{b.style.transform='scaleY('+(1+energia[n]*.35)+')';energia[n]*=.93;if(energia[n]>.004)sigue=true;else energia[n]=0})
if(sigue)cuadro=requestAnimationFrame(dibujar);else barras.forEach(b=>b.style.transform='')}
function mover(n,fuerza){if(quieto.matches)return
energia.forEach((e,k)=>{energia[k]=Math.max(e,fuerza*Math.exp(-((k-n)**2)/2))});if(!cuadro)cuadro=requestAnimationFrame(dibujar)}
function tocar(n){mover(n,1);if(!activo||!audio)return
const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.value=notas[n]
g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.18,t+.015);g.gain.exponentialRampToValueAtTime(.001,t+.9)
o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.95)}
grupo.addEventListener('pointermove',e=>{const r=grupo.getBoundingClientRect();mover((e.clientX-r.left)/r.width*7-.5,.6)})
addEventListener('keydown',e=>{const n=Number(e.key)-1;if(!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&n>=0&&n<7)tocar(n)})
boton.onclick=async()=>{activo=!activo;if(activo){audio=audio||new AudioContext();await audio.resume()}
boton.setAttribute('aria-pressed',String(activo));boton.textContent=activo?'Silenciar':'Activar sonido'}
</script></body></html>
`)
console.log(`3 archivos en ${salida}`)
