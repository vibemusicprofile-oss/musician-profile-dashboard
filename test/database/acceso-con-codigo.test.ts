import { afterAll, describe, expect, it } from "vitest"
import { acceptLegalTerms, legalDeclaration, needsLegalAcceptance } from "@/lib/legal-acceptance"
import { exigirBaseDeVibe } from "./identidad-de-la-base"
import { clienteAdministrativo, clienteAnonimo, exigirEntornoLocal, limpiarUsuarios, type UsuarioDePrueba } from "./helpers"

// El recorrido del código por correo contra Auth real. El correo no se envía:
// `generateLink` entrega el mismo código que llevaría la plantilla.
describe("entrar con un código por correo", () => {
  const creados: UsuarioDePrueba[] = []
  afterAll(async () => { await limpiarUsuarios(...creados) })

  it("abre sesión una sola vez, pide la aceptación legal y luego permite el perfil", async () => {
    const admin = clienteAdministrativo()
    await exigirBaseDeVibe(admin, exigirEntornoLocal().url)
    const email = `codigo-${Date.now()}@ejemplo.local`
    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email })
    expect(error).toBeNull()
    const codigo = data.properties!.email_otp

    const cliente = clienteAnonimo()
    expect((await cliente.auth.verifyOtp({ email, token: codigo === "000000" ? "111111" : "000000", type: "email" })).error).not.toBeNull()
    const { data: sesion, error: fallo } = await cliente.auth.verifyOtp({ email, token: codigo, type: "email" })
    expect(fallo).toBeNull()
    creados.push({ id: sesion.user!.id, email, auth: cliente.auth, supabase: cliente })
    expect((await clienteAnonimo().auth.verifyOtp({ email, token: codigo, type: "email" })).error).not.toBeNull()

    expect(await needsLegalAcceptance(cliente)).toBe(true)
    await acceptLegalTerms(cliente, legalDeclaration(true, true)!)
    expect(await needsLegalAcceptance(cliente)).toBe(false)
    const perfil = await cliente.from("profiles").insert({ user_id: sesion.user!.id, display_name: "Código", username: `codigo_${Date.now().toString(36)}` })
    expect(perfil.error).toBeNull()
  })
})
