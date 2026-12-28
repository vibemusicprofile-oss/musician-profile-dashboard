import { createClient } from "@supabase/supabase-js"
import { expect, test, type Page } from "@playwright/test"
import {
  aislarR2,
  borrarUsuarioE2E,
  cerrarInspector,
  crearUsuarioE2E,
  descartarConsentimiento,
  exigirSupabaseLocal,
  iniciarSesion,
  tokenDeAcceso,
  type UsuarioE2E,
} from "./fixtures/sesion"

const AVISO = "Encontramos cambios sin guardar"

async function editorListo(page: Page) {
  await expect(page.locator('[data-bloque-de-lienzo="hero"]')).toBeVisible({ timeout: 30_000 })
}

/** Abre el banner y devuelve su campo de nombre. */
async function campoNombre(page: Page) {
  const campo = page.getByRole("textbox", { name: "Nombre del artista" })
  if (!await campo.isVisible().catch(() => false)) await page.locator('[data-bloque-de-lienzo="hero"]').click()
  await expect(campo).toBeVisible()
  return campo
}

async function escribirNombre(page: Page, nombre: string) {
  await (await campoNombre(page)).fill(nombre)
  await cerrarInspector(page)
}

const copiasLocales = (page: Page) => page.evaluate(() => new Promise<string>((resolve, reject) => {
  const apertura = indexedDB.open("vibe-borradores", 1)
  apertura.onupgradeneeded = () => apertura.result.createObjectStore("copias")
  apertura.onerror = () => reject(apertura.error)
  apertura.onsuccess = () => {
    const lectura = apertura.result.transaction("copias").objectStore("copias").getAll()
    lectura.onsuccess = () => { apertura.result.close(); resolve(JSON.stringify(lectura.result)) }
  }
}))

test.describe("primera sesión y recuperación", () => {
  let usuario: UsuarioE2E
  test.beforeEach(async ({ page }) => {
    usuario = await crearUsuarioE2E()
    await aislarR2(page)
    // Salir con cambios pendientes pregunta: aquí se simula el cierre forzado.
    page.on("dialog", dialogo => void dialogo.accept())
  })
  test.afterEach(async () => { await borrarUsuarioE2E(usuario) })

  test("elige una plantilla, la oferta desaparece al editar y la guía termina al publicar", async ({ page }) => {
    await iniciarSesion(page, usuario)
    await editorListo(page)
    const guia = page.getByRole("region", { name: "Prepara tu primera publicación" })
    await expect(guia.getByRole("status")).toHaveText("0 de 4 pasos")

    await cerrarInspector(page)
    await guia.getByRole("button", { name: /^Productor/ }).click()
    await cerrarInspector(page)
    await expect(page.locator('[data-bloque-de-lienzo="credits"]')).toBeVisible()
    await expect(page.getByText("Digital Ethereal")).toHaveCount(0)

    // Sin más cambios todavía se puede probar otra.
    await guia.getByRole("button", { name: /^Solista o banda/ }).click()
    await cerrarInspector(page)
    await expect(page.locator('[data-bloque-de-lienzo="credits"]')).toHaveCount(0)
    await expect(page.locator('[data-bloque-de-lienzo="single"]')).toBeVisible()

    await escribirNombre(page, "Artista con plantilla")
    await expect(guia.getByRole("button", { name: /^Productor/ })).toHaveCount(0)
    await expect(guia).toBeVisible()

    await page.getByRole("button", { name: /^publicar$/i }).filter({ visible: true }).click()
    await expect(page.getByText("Tu página pública está actualizada. No hay cambios sin publicar.")).toBeVisible({ timeout: 60_000 })
    await expect(guia).toHaveCount(0)
    await page.reload()
    await editorListo(page)
    await expect(guia).toHaveCount(0)
  })

  test("recupera el texto si la página se cerró antes de guardarse", async ({ page }) => {
    await iniciarSesion(page, usuario)
    await editorListo(page)
    const guardado = "**/rest/v1/rpc/save_profile_draft"
    await page.route(guardado, ruta => ruta.abort())
    await escribirNombre(page, "Nombre que casi se pierde")
    await expect.poll(() => copiasLocales(page)).toContain("Nombre que casi se pierde")
    await page.reload()
    await page.unroute(guardado)
    await editorListo(page)

    // Nada se aplica solo.
    const aviso = page.getByRole("region", { name: AVISO })
    await expect(aviso).toBeVisible()
    await expect(page.locator('[data-bloque-de-lienzo="hero"]')).not.toContainText("Nombre que casi se pierde")

    await cerrarInspector(page)
    await aviso.getByRole("button", { name: "Recuperar cambios" }).click()
    await cerrarInspector(page)
    await expect(page.locator('[data-bloque-de-lienzo="hero"]')).toContainText("Nombre que casi se pierde")
    await expect(page.getByText("Borrador guardado. Los cambios se hacen públicos al publicar.")).toBeVisible()
    await expect.poll(() => copiasLocales(page)).toBe("[]")

    await page.reload()
    await editorListo(page)
    await expect(page.locator('[data-bloque-de-lienzo="hero"]')).toContainText("Nombre que casi se pierde")
    await expect(page.getByRole("region", { name: AVISO })).toHaveCount(0)
  })

  test("un guardado normal no deja copia ni ofrece recuperar nada", async ({ page }) => {
    await iniciarSesion(page, usuario)
    await editorListo(page)
    await escribirNombre(page, "Guardado normal")
    await expect(page.getByText("Borrador guardado. Los cambios se hacen públicos al publicar.")).toBeVisible()
    await expect.poll(() => copiasLocales(page)).toBe("[]")
    await page.reload()
    await editorListo(page)
    await expect(page.getByRole("region", { name: AVISO })).toHaveCount(0)
  })
})

test("los campos nuevos tienen nombre accesible, también al mostrar un error", async ({ page }) => {
  const usuario = await crearUsuarioE2E()
  try {
    await aislarR2(page)
    page.on("dialog", dialogo => void dialogo.accept())
    await iniciarSesion(page, usuario)
    await editorListo(page)
    await campoNombre(page)
    await page.getByRole("combobox", { name: "Acción principal de tu perfil" }).selectOption("class")
    await cerrarInspector(page)
    await page.getByRole("region", { name: "Prepara tu primera publicación" })
      .getByRole("button", { name: "Ir a tu muestra" }).click()
    await page.getByRole("button", { name: /agregar pista/i }).click()
    const isrc = page.getByRole("textbox", { name: "Código ISRC (opcional)" })
    await isrc.fill("PE-A1B")
    await expect(page.getByText(/Un ISRC tiene 12 caracteres/)).toBeVisible()
    await expect(isrc).toHaveAttribute("aria-invalid", "true")
    await isrc.fill("pe-a1b-26-00001")
    await isrc.blur()
    await expect(isrc).toHaveValue("PEA1B2600001")
    await expect(page.getByText(/Un ISRC tiene 12 caracteres/)).toHaveCount(0)
  } finally {
    await borrarUsuarioE2E(usuario)
  }
})

test("editar sólo el nombre y volver a publicar conserva el comentario de una foto", async ({ page }) => {
  const artista = await crearUsuarioE2E()
  const visitante = await crearUsuarioE2E()
  try {
    const { url, anonKey } = exigirSupabaseLocal()
    const cliente = async (usuario?: UsuarioE2E) => createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      ...(usuario ? { global: { headers: { Authorization: `Bearer ${await tokenDeAcceso(usuario)}` } } } : {}),
    })
    const publicado = await (await cliente(artista)).rpc("publish_profile", {
      p_profile_id: artista.profileId, p_expected_version: null,
      p_blocks: [
        { block_type: "hero", position_index: 0, content: { name: "Antes" } },
        { block_type: "publicaciones", position_index: 1, content: { items: [
          { id: "pub-1700000000000", type: "image", url: "https://r2-publico-de-prueba.localhost/images/x/foto.png", caption: "Foto con historia" },
        ] } },
      ],
    })
    expect(publicado.error).toBeNull()

    const anonimo = await cliente()
    const buscarFoto = async () => {
      const { data, error } = await anonimo.rpc("publicaciones_publicas_pagina", { p_limite: 100 })
      expect(error).toBeNull()
      return (data as { profile_id: string; post_key: string; published_at: string }[])
        .find(fila => fila.profile_id === artista.profileId)
    }
    const antes = await buscarFoto()
    expect(antes).toBeTruthy()
    const comentario = await (await cliente(visitante)).from("feed_post_comments")
      .insert({ post_id: antes!.post_key, user_id: visitante.id, content: "Comentario que debe seguir aquí" })
    expect(comentario.error).toBeNull()

    await aislarR2(page)
    await iniciarSesion(page, artista)
    await editorListo(page)
    await escribirNombre(page, "Después")
    await page.getByRole("button", { name: /^publicar$/i }).filter({ visible: true }).click()
    await expect(page.getByText("Tu página pública está actualizada. No hay cambios sin publicar.")).toBeVisible({ timeout: 60_000 })

    // La dirección del archivo sí cambia (el editor la normaliza); la identidad
    // y la fecha de la publicación no.
    expect(await buscarFoto()).toMatchObject({ post_key: antes!.post_key, published_at: antes!.published_at })

    // Y lo que ve una persona en la portada, no sólo la base.
    await page.goto("/")
    await descartarConsentimiento(page)
    await expect(page.getByText("Foto con historia").first()).toBeVisible({ timeout: 30_000 })
    const texto = page.getByText("Comentario que debe seguir aquí").filter({ visible: true })
    const abrir = page.getByRole("button", { name: /comentarios/i }).filter({ visible: true }).first()
    if (!await texto.first().isVisible().catch(() => false) && await abrir.isVisible().catch(() => false)) await abrir.click()
    await expect(texto.first()).toBeVisible()
  } finally {
    await borrarUsuarioE2E(visitante)
    await borrarUsuarioE2E(artista)
  }
})
