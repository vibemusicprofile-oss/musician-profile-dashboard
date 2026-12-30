// Service worker de la app instalable. Hace dos cosas y ninguna más:
//   1. Si una navegación falla por falta de red, muestra /sin-conexion.html.
//      Si el servidor está saturado (503), la vuelve a pedir hasta dos veces.
//   2. Reutiliza los archivos de /_next/static que el servidor declara
//      inmutables (su nombre lleva la huella del contenido).
//
// Todo lo demás ni se intercepta ni se guarda: páginas (pueden llevar sesión),
// datos de navegación de Next, /api, audio, medios privados y otros orígenes
// como Supabase. Una ruta nueva queda fuera mientras no se agregue aquí.
//
// Actualización: la app lo registra como /sw.js?v=<versión>. Una versión nueva
// espera a que se cierren las pestañas de la anterior y recién entonces borra
// su almacén; por eso no hay skipWaiting. Ver docs/app-instalable.md.

const PREFIJO = "vibe-app-"
const ALMACEN = PREFIJO + (new URL(self.location.href).searchParams.get("v") || "sin-version")
const SIN_CONEXION = "/sin-conexion.html"
const MAXIMO = 200

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(ALMACEN).then((almacen) =>
      almacen.add(new Request(SIN_CONEXION, { cache: "reload", credentials: "omit" }))),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((claves) => Promise.all(
      claves.filter((clave) => clave.startsWith(PREFIJO) && clave !== ALMACEN).map((clave) => caches.delete(clave)),
    )),
  )
})

// Cloudflare corta con 503 la página que excede su tiempo de procesador; pedirla otra
// vez suele bastar. Un 503 con Retry-After es de la aplicación y se respeta.
async function navegar(peticion) {
  for (let intento = 0; ; intento++) {
    const respuesta = await fetch(peticion)
    if (respuesta.status !== 503 || respuesta.headers.has("Retry-After") || intento === 2) return respuesta
    await new Promise((seguir) => setTimeout(seguir, 300 * (intento + 1)))
  }
}

async function paginaSinConexion() {
  const almacen = await caches.open(ALMACEN)
  return (await almacen.match(SIN_CONEXION)) || Response.error()
}

function sePuedeGuardar(respuesta) {
  return respuesta.status === 200 && respuesta.type === "basic" && !respuesta.redirected &&
    /\bimmutable\b/.test(respuesta.headers.get("Cache-Control") || "")
}

async function guardar(peticion, respuesta) {
  const almacen = await caches.open(ALMACEN)
  await almacen.put(peticion, respuesta)
  const claves = (await almacen.keys()).filter((clave) => new URL(clave.url).pathname !== SIN_CONEXION)
  await Promise.all(claves.slice(0, Math.max(0, claves.length - MAXIMO)).map((clave) => almacen.delete(clave)))
}

async function archivoConHuella(event) {
  const almacen = await caches.open(ALMACEN)
  const guardado = await almacen.match(event.request)
  if (guardado) return guardado
  const respuesta = await fetch(event.request)
  // Un almacén lleno o bloqueado no debe impedir que el archivo llegue.
  if (sePuedeGuardar(respuesta)) event.waitUntil(guardar(event.request, respuesta.clone()).catch(() => {}))
  return respuesta
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return
  if (request.mode === "navigate") {
    event.respondWith(navegar(request).catch(paginaSinConexion))
  } else if (url.pathname.startsWith("/_next/static/") && !request.headers.has("range")) {
    event.respondWith(archivoConHuella(event))
  }
})
