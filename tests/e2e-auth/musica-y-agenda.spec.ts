import { test, expect, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { borrarUsuarioE2E, crearUsuarioE2E, descartarConsentimiento, exigirSupabaseLocal, iniciarSesion, type UsuarioE2E } from "./fixtures/sesion"

// 0086 y 0087 en la interfaz, con la sesión real de la artista.

async function clienteDe(usuario: UsuarioE2E): Promise<SupabaseClient> {
  const { url, anonKey } = exigirSupabaseLocal()
  const cliente = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await cliente.auth.signInWithPassword({ email: usuario.email, password: usuario.password })
  if (error) throw new Error("No se pudo iniciar la sesión ficticia")
  return cliente
}
async function sinViolaciones(page: Page) {
  const { violations } = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()
  expect(violations.map(v => ({ id: v.id, nodos: v.nodes.map(n => n.target) }))).toEqual([])
}

test.describe("música, listas, estadísticas y agenda", () => {
  let ana: UsuarioE2E, beto: UsuarioE2E, pistas: string[]
  test.beforeEach(async () => {
    ana = await crearUsuarioE2E()
    const { data, error } = await (await clienteDe(ana)).from("music_feed").insert(["Canción Uno", "Canción Dos"].map((title, i) => ({
      profile_id: ana.profileId, title, audio_url: `https://ejemplo.local/audio/${ana.username}-${i}.mp3`,
    }))).select("id, title")
    if (error) throw error
    beto = await crearUsuarioE2E()
    const seguir = await (await clienteDe(beto)).rpc("set_follow", { p_profile_id: ana.profileId, p_follow: true })
    if (seguir.error) throw seguir.error
    pistas = ["Canción Uno", "Canción Dos"].map(title => data.find(p => p.title === title)!.id)
  })
  test.afterEach(async () => { await borrarUsuarioE2E(ana); await borrarUsuarioE2E(beto) })

  test("agrega la letra, guarda en una lista, la ordena y la publica", async ({ page, browser }) => {
    await iniciarSesion(page, ana, `/cancion/${pistas[0]}`)
    await descartarConsentimiento(page)
    await page.getByRole("button", { name: "Agregar letra" }).click()
    await page.getByLabel("Letra de la canción").fill("Primer verso\nSegundo verso")
    await page.getByRole("button", { name: "Guardar letra" }).click()
    await expect(page.getByText("Segundo verso")).toBeVisible()
    await sinViolaciones(page)

    await page.getByRole("main").getByRole("button", { name: "Guardar Canción Uno en una lista" }).click()
    const dialogo = page.getByRole("dialog")
    await dialogo.getByLabel("Nombre de la lista nueva").fill("Para ensayar")
    await dialogo.getByRole("button", { name: "Crear" }).click()
    await expect(dialogo).toHaveCount(0)
    await page.getByRole("button", { name: "Guardar Canción Dos en una lista" }).click()
    await dialogo.getByRole("checkbox", { name: /Para ensayar/ }).check()
    await expect(dialogo.getByText("2 canciones")).toBeVisible()
    await dialogo.getByRole("button", { name: "Cerrar" }).click()
    await page.getByRole("button", { name: "Me gusta Canción Dos" }).click()
    await expect(page.getByRole("button", { name: "Me gusta Canción Dos" })).toHaveAttribute("aria-pressed", "true")

    await page.goto("/perfil/mi-musica")
    await expect(page.getByRole("region", { name: "Me gusta" }).getByRole("link", { name: "Canción Dos" })).toBeVisible()
    await sinViolaciones(page)
    await page.getByRole("link", { name: /Para ensayar/ }).click()
    await expect(page.getByRole("heading", { level: 1, name: "Para ensayar" })).toBeVisible()
    const lista = page.url()

    // Privada: sin sesión no se sabe ni que existe.
    const visitante = await (await browser.newContext()).newPage()
    await visitante.goto(lista)
    await expect(visitante.getByText("Esta lista no está disponible")).toBeVisible()

    await page.getByRole("button", { name: "Ordenar o quitar" }).click()
    await page.getByRole("button", { name: "Subir Canción Dos" }).click()
    await expect(page.getByRole("listitem").first()).toContainText("Canción Dos")
    await page.getByRole("button", { name: "Editar" }).click()
    await page.getByLabel(/^Pública/).check()
    await page.getByRole("button", { name: "Guardar", exact: true }).click()
    await expect(page.getByText("Lista pública")).toBeVisible()
    await sinViolaciones(page)

    await visitante.goto(lista)
    await expect(visitante.getByRole("listitem").first()).toContainText("Canción Dos")
    await expect(visitante.getByRole("button", { name: "Borrar" })).toHaveCount(0)
    await visitante.context().close()
  })

  test("publica un concierto y lo ve cualquiera; las estadísticas cargan", async ({ page, browser }) => {
    await iniciarSesion(page, ana, "/perfil/agenda")
    await descartarConsentimiento(page)
    await page.getByRole("button", { name: "Nuevo evento" }).click()
    const titulo = `Concierto ${ana.username}`
    await page.getByLabel("Título").fill(titulo)
    const fecha = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10)
    await page.getByLabel("Fecha").fill(fecha)
    await page.getByLabel("Hora de inicio").fill("20:30")
    await page.getByLabel("Lugar").fill("Sala de Prueba")
    await page.getByRole("textbox", { name: "Ciudad" }).fill("Lima")
    await sinViolaciones(page)
    await page.getByRole("button", { name: "Publicar", exact: true }).click()
    await expect(page.getByRole("main").getByText(titulo).first()).toBeVisible()

    const visitante = await (await browser.newContext()).newPage()
    await visitante.goto(`/eventos?q=${encodeURIComponent(titulo)}`)
    await visitante.getByRole("link", { name: new RegExp(titulo) }).first().click()
    await expect(visitante.getByRole("heading", { level: 1, name: titulo })).toBeVisible()
    await expect(visitante.getByText("Sala de Prueba").first()).toBeVisible()
    await visitante.context().close()

    // Quien ya la seguía se entera, y al verlo deja de estar pendiente.
    const seguidor = await (await browser.newContext()).newPage()
    await iniciarSesion(seguidor, beto, "/perfil/notificaciones")
    const novedad = seguidor.getByRole("region", { name: "Novedades de quienes sigues" }).getByRole("link", { name: new RegExp(titulo) })
    await expect(novedad).toContainText("Nueva")
    await sinViolaciones(seguidor)
    await seguidor.reload()
    await expect(novedad).toBeVisible()
    await expect(novedad).not.toContainText("Nueva")
    await seguidor.context().close()

    await page.goto("/perfil/estadisticas")
    await expect(page.getByRole("heading", { name: "Escuchas por día" })).toBeVisible()
    await expect(page.getByRole("rowheader", { name: "Canción Uno" })).toBeVisible()
    await page.getByRole("button", { name: /Visitas al perfil/ }).click()
    await expect(page.getByRole("heading", { name: "Visitas al perfil por día" })).toBeVisible()
    await page.getByRole("button", { name: "90 días" }).click()
    await expect(page.getByRole("button", { name: "90 días" })).toHaveAttribute("aria-pressed", "true")
    await sinViolaciones(page)
  })
})
