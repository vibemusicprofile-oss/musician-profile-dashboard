import { createClient } from "@supabase/supabase-js"
import { expect, test } from "@playwright/test"
import { borrarUsuarioE2E, exigirSupabaseLocal } from "./fixtures/sesion"
import { exigirBaseDeVibe } from "../../test/database/identidad-de-la-base"

// Recorre el alta real con GoTrue y la sesión que devuelve en Supabase local.
// La cuenta es ficticia y se elimina junto a su perfil al terminar la prueba.
const marca = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
const email = `registro-${marca}@ejemplo.local`
const password = `Registro-${marca}-9!`

test("el registro real crea el perfil propio y abre el panel", async ({ page }) => {
  const local = exigirSupabaseLocal()
  const admin = createClient(local.url, local.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  await exigirBaseDeVibe(admin, local.url)

  try {
    await page.goto("/login?modo=registro")
    await page.locator('input[name="email"]').fill(email)
    await page.locator('input[name="password"]').fill(password)
    await page.getByRole("checkbox").nth(0).check()
    await page.getByRole("checkbox").nth(1).check()
    await page.locator('form button[type="submit"]').click()

    // El redirect sólo ocurre si el alta produjo sesión y el navegador pudo
    // leer o crear el perfil bajo RLS.
    await page.waitForURL("**/dashboard", { timeout: 30_000 })
    await expect(page.locator('[data-bloque-de-lienzo="hero"]')).toBeVisible({ timeout: 30_000 })

    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
    expect(error).toBeNull()
    const user = data.users.find(candidate => candidate.email === email)
    expect(user).toBeTruthy()
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, user_id")
      .eq("user_id", user!.id)
      .single()
    expect(profileError).toBeNull()
    expect(profile?.user_id).toBe(user!.id)
  } finally {
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
    const user = data.users.find(candidate => candidate.email === email)
    if (user) {
      await borrarUsuarioE2E({
        id: user.id,
        email,
        password,
        profileId: "",
        username: "",
        displayName: "",
      })
    }
  }
})
