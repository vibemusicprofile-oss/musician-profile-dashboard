import { test, expect, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { borrarUsuarioE2E, crearUsuarioE2E, descartarConsentimiento, exigirSupabaseLocal, iniciarSesion, type UsuarioE2E } from "./fixtures/sesion"

// 0084 en la interfaz: reportar un mensaje, bloquear desde el chat y cerrar una
// convocatoria reportada. Cada persona actúa con su propia sesión.

async function clienteDe(usuario: UsuarioE2E): Promise<SupabaseClient> {
  const { url, anonKey } = exigirSupabaseLocal()
  const cliente = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await cliente.auth.signInWithPassword({ email: usuario.email, password: usuario.password })
  if (error) throw new Error("No se pudo iniciar la sesión ficticia")
  return cliente
}
function moderador(): UsuarioE2E {
  const valor = JSON.parse(process.env.SUPABASE_TEST_MODERATOR_JSON ?? "null")
  if (!valor || !/^e2e-moderador-[0-9a-f]+@ejemplo[.]local$/.test(valor.email ?? "")) throw new Error("Falta el moderador local provisionado por el lanzador")
  return valor as UsuarioE2E
}
async function sinFallosDeAccesibilidad(page: Page, zona: string) {
  const { violations } = await new AxeBuilder({ page }).include(zona).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()
  expect(violations).toEqual([])
}

test.describe("moderación de la red", () => {
  let ana: UsuarioE2E, beto: UsuarioE2E
  test.beforeAll(async () => { ana = await crearUsuarioE2E(); beto = await crearUsuarioE2E() })
  test.afterAll(async () => { await borrarUsuarioE2E(ana); await borrarUsuarioE2E(beto) })

  test("se reporta un mensaje, se bloquea sin delatarlo y moderación ve sólo esa copia", async ({ page, browser }, testInfo) => {
    const suyo = await clienteDe(beto)
    const otro = `Mensaje que nadie reporta ${beto.username}`
    const texto = `Mensaje ficticio ofensivo ${beto.username}`
    for (const p_body of [otro, texto]) expect((await suyo.rpc("send_message", { p_profile_id: ana.profileId, p_body })).error).toBeNull()

    await iniciarSesion(page, ana, "/perfil/mensajes")
    await page.getByRole("navigation", { name: "Conversaciones" }).getByRole("button", { name: new RegExp(beto.displayName) }).click()
    const chat = page.getByRole("region", { name: `Conversación con ${beto.displayName}` })
    await expect(chat.getByText(texto)).toBeVisible()
    await sinFallosDeAccesibilidad(page, "main")
    // Nada se sale del ancho del chat, tampoco en móvil.
    expect(await chat.getByRole("log").evaluate(caja => caja.scrollWidth <= caja.clientWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath("chat.png") })

    await chat.getByRole("button", { name: `Reportar mensaje: ${texto}`.slice(0, 78) }).click()
    const dialogo = page.getByRole("dialog", { name: "Reportar mensaje" })
    await expect(dialogo.getByText("No podrá leer el resto de la conversación")).toBeVisible()
    await sinFallosDeAccesibilidad(page, "dialog")
    await dialogo.getByLabel("Detalles").fill("Reporte ficticio de un mensaje privado")
    await dialogo.getByRole("button", { name: "Enviar reporte" }).click()
    await expect(dialogo.getByText("Reporte recibido.")).toBeVisible()
    await dialogo.getByRole("button", { name: "Cerrar" }).last().click()

    page.once("dialog", aviso => aviso.accept())
    await chat.getByRole("button", { name: `Bloquear a ${beto.displayName}` }).click()
    await expect(chat.getByText("Bloqueaste a esta persona")).toBeVisible()
    await expect(chat.getByLabel("Escribe un mensaje")).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath("bloqueado.png") })

    // La otra persona conserva su pantalla de siempre.
    const ajeno = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: testInfo.project.use.baseURL })
    const pagina = await ajeno.newPage()
    await iniciarSesion(pagina, beto, `/perfil/mensajes?con=${ana.username}`)
    const suChat = pagina.getByRole("region", { name: `Conversación con ${ana.displayName}` })
    await expect(suChat.getByLabel("Escribe un mensaje")).toBeEnabled()
    await expect(pagina.locator("main")).not.toContainText(/bloque(ó|aste|ad)/i)
    await ajeno.close()

    page.once("dialog", aviso => aviso.accept())
    await chat.getByRole("button", { name: `Desbloquear a ${beto.displayName}` }).click()
    await expect(chat.getByLabel("Escribe un mensaje")).toBeEnabled()

    const revision = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: testInfo.project.use.baseURL })
    const cola = await revision.newPage()
    await iniciarSesion(cola, moderador(), "/admin/reportes")
    const fila = cola.getByRole("article").filter({ hasText: texto })
    await expect(fila.getByRole("region", { name: "Copia del contenido reportado" })).toContainText(texto)
    await expect(cola.locator("body")).not.toContainText(otro)
    await revision.close()
  })

  test("una convocatoria reportada se cierra desde la cola y su autor no puede reabrirla", async ({ page, request }, testInfo) => {
    const suyo = await clienteDe(beto)
    const titulo = `Bajista ficticio ${beto.username}`
    const { data: id, error } = await suyo.rpc("guardar_convocatoria", {
      p_id: null, p_profile_id: beto.profileId, p_titulo: titulo, p_descripcion: "Texto ficticio suficientemente largo para la convocatoria.",
      p_tipo: "show", p_roles: ["musicos"], p_ciudad: "Lima", p_modalidad: "presencial", p_pago: "a_convenir",
      p_monto: null, p_moneda: null, p_pago_unidad: null, p_fecha_limite: null,
    })
    expect(error).toBeNull()
    await page.goto(`/convocatorias/${id}`)
    // El HTML llega del servidor antes de que el botón responda y, en móvil, el
    // aviso de cookies aparece después y cubre el pie hasta responderlo.
    await expect(async () => {
      await descartarConsentimiento(page)
      await page.getByRole("button", { name: "Reportar" }).click({ timeout: 2_000 })
      await expect(page.getByRole("dialog", { name: "Reportar convocatoria" })).toBeVisible({ timeout: 2_000 })
    }).toPass()
    await page.keyboard.press("Escape")
    const quien = await clienteDe(ana)
    expect((await quien.from("content_reports").insert({
      reporter_user_id: ana.id, reported_profile_id: beto.profileId, target_type: "convocatoria", target_id: id,
      reason: "spam_o_estafa", details: "Reporte ficticio de una convocatoria",
    })).error).toBeNull()

    await iniciarSesion(page, moderador(), "/admin/reportes")
    const fila = page.getByRole("article").filter({ hasText: titulo })
    await fila.getByRole("textbox").fill("Inicio de revisión ficticia documentada")
    await fila.getByRole("button", { name: "Abrir revisión" }).click()
    await expect(page.getByRole("status").first()).toContainText("Decisión guardada")
    await page.getByRole("link", { name: "En revisión", exact: true }).click()
    await expect(fila).toContainText("Estado actual: abierta")
    await sinFallosDeAccesibilidad(page, "main")
    await page.screenshot({ path: testInfo.outputPath("cola.png"), fullPage: true })
    await fila.getByRole("textbox").fill("Convocatoria ficticia engañosa confirmada")
    page.once("dialog", aviso => aviso.accept())
    await fila.getByRole("button", { name: "Aceptar y cerrar la convocatoria" }).click()
    await expect(page.getByRole("status").first()).toContainText("Decisión guardada")
    expect(await (await request.get("/convocatorias")).text()).not.toContain(titulo)
    expect((await suyo.rpc("cambiar_estado_convocatoria", { p_id: id, p_estado: "abierta" })).error?.message).toBe("convocatoria_retirada")
  })
})
