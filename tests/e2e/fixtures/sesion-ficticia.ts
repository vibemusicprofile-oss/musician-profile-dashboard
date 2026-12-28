import type { BrowserContext } from "@playwright/test"

// Sesión de mentira para el servidor de fixtures: no es un JWT ni lo firma
// nadie, sólo la reconoce servidor-supabase.mjs. Sirve para pasar la barrera de
// proxy.ts y ver las pantallas privadas con datos ficticios. Lo que dependa de
// permisos reales se prueba en tests/e2e-auth contra Supabase local.
export const USUARIO_FICTICIO = "00000000-0000-0000-0000-0000000000aa"
export const TOKEN_FICTICIO = "sesion-ficticia-e2e"

export async function iniciarSesionFicticia(context: BrowserContext, baseURL: string) {
  const sesion = {
    access_token: TOKEN_FICTICIO, refresh_token: "ficticio", token_type: "bearer", expires_in: 86_400,
    expires_at: Math.floor(Date.now() / 1000) + 86_400,
    user: { id: USUARIO_FICTICIO, aud: "authenticated", role: "authenticated", email: "ficticia@example.test",
      app_metadata: {}, user_metadata: {}, created_at: "2026-01-10T12:00:00Z" },
  }
  await context.addCookies([{
    // Nombre que deriva supabase-js de http://127.0.0.1:<puerto>.
    name: "sb-127-auth-token", url: baseURL,
    value: `base64-${Buffer.from(JSON.stringify(sesion)).toString("base64url")}`,
  }])
}
