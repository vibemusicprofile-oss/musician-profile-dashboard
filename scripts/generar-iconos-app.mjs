// Regenera los íconos de la app instalable desde public/icon.svg.
//   node scripts/generar-iconos-app.mjs
import { readFile, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"

// sharp llega con Next: se resuelve desde ahí para no sumar una dependencia.
const sharp = createRequire(createRequire(import.meta.url).resolve("next"))("sharp")
const svg = await readFile("public/icon.svg", "utf8")
// El maskable va a sangre: el sistema recorta su propia silueta. Las barras ya
// caben en la zona segura (círculo del 80 %), así que no cambian de tamaño.
const aSangre = svg.replace(' rx="22"', "")
if (aSangre === svg) throw new Error("icon.svg cambió: revisa el fondo del ícono maskable")

for (const [archivo, fuente, lado] of [
  ["icon-192.png", svg, 192],
  ["icon-512.png", svg, 512],
  ["icon-maskable-512.png", aSangre, 512],
]) {
  await writeFile(`public/${archivo}`, await sharp(Buffer.from(fuente), { density: 72 * lado / 180 * 2 })
    .resize(lado, lado).png({ compressionLevel: 9 }).toBuffer())
}
