import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clienteAnonimo, crearUsuario, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

describe("nombre artístico (0085)", () => {
  let ana: UsuarioDePrueba, beto: UsuarioDePrueba
  beforeAll(async () => {
    ana = await crearUsuario()
    beto = await crearUsuario({ nombre: "Elegido a mano" })
    await ana.supabase.from("profiles").update({ display_name: ana.email.split("@")[0] }).eq("id", ana.profileId!)
  })
  afterAll(async () => { await limpiarUsuarios(ana, beto) })
  const publicar = async (u: UsuarioDePrueba, name: string) => {
    const { error } = await u.supabase.rpc("publish_profile", { p_profile_id: u.profileId, p_expected_version: null,
      p_blocks: [{ block_type: "hero", position_index: 0, content: { name } }] })
    expect(error).toBeNull()
    return (await clienteAnonimo().from("profiles").select("display_name").eq("id", u.profileId!).single()).data?.display_name
  }
  it("reemplaza el nombre automático y después respeta el que quedó", async () => {
    expect(await publicar(ana, "")).toBe(ana.email.split("@")[0])
    expect(await publicar(ana, "  La  Ficticia ")).toBe("La Ficticia")
    expect(await publicar(ana, "Otro nombre")).toBe("La Ficticia")
  })
  it("nunca toca un nombre elegido en Configuración", async () => {
    expect(await publicar(beto, "Portada")).toBe("Elegido a mano")
  })
})
