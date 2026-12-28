import { expect, test, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { aislarRedExterna } from "../e2e/fixtures/seed"
import { iniciarSesionFicticia, TOKEN_FICTICIO } from "../e2e/fixtures/sesion-ficticia"

test.beforeEach(async ({ page }) => { await aislarRedExterna(page) })

/** Espera a que el service worker esté activo y vuelve a cargar ya bajo su control. */
async function controlada(page: Page, ruta = "/legal") {
  await page.goto(ruta)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
}

/** Todo lo guardado en Cache Storage, con su tipo y su cuerpo. */
const guardado = (page: Page) => page.evaluate(async () => {
  const todo: { ruta: string; tipo: string; cuerpo: string }[] = []
  for (const nombre of await caches.keys()) {
    const almacen = await caches.open(nombre)
    for (const peticion of await almacen.keys()) {
      const respuesta = await almacen.match(peticion)
      const url = new URL(peticion.url)
      todo.push({
        ruta: url.origin === location.origin ? url.pathname : url.href,
        tipo: respuesta?.headers.get("content-type") ?? "", cuerpo: await respuesta?.text() ?? "",
      })
    }
  }
  return todo
})

test("el navegador la considera instalable, con sus accesos directos", async ({ page, request }) => {
  await controlada(page, "/")
  const cdp = await page.context().newCDPSession(page)
  const { errors, url } = await cdp.send("Page.getAppManifest")
  expect(errors).toEqual([])
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors")
  // El contexto de Playwright es de incógnito, donde Chrome nunca instala.
  expect(installabilityErrors.filter(error => error.errorId !== "in-incognito")).toEqual([])

  const manifiesto = await (await request.get(url)).json()
  expect(manifiesto).toMatchObject({ name: "Vibe", display: "standalone", start_url: "/", lang: "es" })
  expect(manifiesto.shortcuts.map((acceso: { url: string }) => acceso.url)).toEqual(["/", "/convocatorias", "/perfil/mensajes"])
  expect(manifiesto.icons.some((icono: { purpose: string }) => icono.purpose === "maskable")).toBe(true)
  for (const icono of manifiesto.icons) {
    const png = await (await request.get(icono.src)).body()
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icono.sizes)
  }
})

test("no guarda páginas con sesión, /api, medios ni datos de Supabase", async ({ page, context, baseURL }) => {
  await iniciarSesionFicticia(context, baseURL!)
  await controlada(page, "/perfil/mensajes")
  await expect(page).toHaveURL(/\/perfil\/mensajes$/)
  for (const ruta of ["/dashboard", "/perfil/dashboard", "/", "/artista_prueba"]) {
    const respuesta = await page.goto(ruta)
    expect(respuesta?.status()).toBe(200)
    expect(new URL(page.url()).pathname).toBe(ruta)
  }
  // Interesa que se pidan desde una página controlada, no qué contestan.
  const pedidas = await page.evaluate(async () => Promise.all([
    "/api/health", "/api/media/audio/privado.mp3", "/perfil/mensajes?_rsc=prueba", "/icon-192.png",
  ].map(ruta => fetch(ruta, { headers: ruta.includes("_rsc") ? { RSC: "1" } : {} }).then(r => r.status, () => 0))))
  expect(pedidas[0]).toBeGreaterThan(0)
  expect(pedidas[3]).toBe(200)

  const entradas = await guardado(page)
  const estaticos = entradas.filter(({ ruta }) => ruta.startsWith("/_next/static/"))
  expect(estaticos.length).toBeGreaterThan(5)
  expect(entradas.filter(entrada => !estaticos.includes(entrada)).map(({ ruta }) => ruta)).toEqual(["/sin-conexion.html"])
  expect(estaticos.filter(({ tipo }) => /html|json|x-component|audio|video/.test(tipo))).toEqual([])
  for (const { cuerpo } of entradas) {
    expect(cuerpo).not.toContain(TOKEN_FICTICIO)
    expect(cuerpo).not.toContain("ficticia@example.test")
  }
})

test("sin red explica qué pasa, no enseña lo privado y se recupera", async ({ page, context, baseURL }) => {
  await iniciarSesionFicticia(context, baseURL!)
  await controlada(page, "/perfil/mensajes")
  await context.setOffline(true)
  await page.goto("/perfil/mensajes")
  await expect(page.getByRole("heading", { name: "No tienes conexión" })).toBeVisible()
  await expect(page.getByText("Panel Artista")).toHaveCount(0)
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()
  expect(violations).toEqual([])
  await page.screenshot({ path: test.info().outputPath("sin-conexion.png") })

  await context.setOffline(false)
  await page.getByRole("link", { name: "Reintentar" }).click()
  await expect(page).toHaveURL(/\/perfil\/mensajes$/)
  await expect(page.getByText("Panel Artista")).toBeVisible()
})

test("una versión nueva espera su turno y borra lo de la anterior", async ({ page, context }) => {
  await controlada(page)
  // La página registra su versión al hidratarse; la «nueva» tiene que llegar después.
  await page.waitForLoadState("networkidle")
  const antes = await page.evaluate(() => caches.keys())
  expect(antes).toHaveLength(1)
  await page.evaluate(async () => {
    const registro = await navigator.serviceWorker.register("/sw.js?v=siguiente")
    while (!registro.waiting) await new Promise(resolve => setTimeout(resolve, 50))
  })
  // Con la app abierta sigue mandando la versión con la que cargó.
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).not.toContain("siguiente")
  expect(await page.evaluate(() => caches.keys())).toEqual(expect.arrayContaining([...antes, "vibe-app-siguiente"]))

  // Esta página no registra nada: deja ver qué versión quedó al mando.
  const otra = await context.newPage()
  await page.close()
  await expect.poll(async () => {
    // Se sale del sitio entre intentos: el relevo ocurre cuando nadie lo usa.
    await otra.goto("about:blank")
    await otra.waitForTimeout(300)
    await otra.goto("/sin-conexion.html")
    return otra.evaluate(() => caches.keys())
  }).toEqual(["vibe-app-siguiente"])
})
