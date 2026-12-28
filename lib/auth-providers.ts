// Formas de entrar además de la contraseña. Fail-closed: sin configurar, no se
// muestra ningún botón. Un botón de Google que Supabase no tiene habilitado
// termina en un error en inglés fuera de la app.
//
// Las dos variables son del BUILD (Next las incrusta). Pasos en docs/acceso-social.md.

export const AUTH_PROVIDERS = { google: "Google", facebook: "Facebook", spotify: "Spotify" } as const
export type AuthProviderId = keyof typeof AUTH_PROVIDERS

/** Lista separada por comas; lo desconocido y lo repetido se descarta. */
export function parseAuthProviders(value: string | undefined): AuthProviderId[] {
  const ids = (value ?? "").split(",").map(id => id.trim().toLowerCase())
  return [...new Set(ids)].filter((id): id is AuthProviderId => Object.hasOwn(AUTH_PROVIDERS, id))
}

export const ENABLED_AUTH_PROVIDERS = parseAuthProviders(process.env.NEXT_PUBLIC_AUTH_PROVIDERS)
export const EMAIL_CODE_ENABLED = process.env.NEXT_PUBLIC_AUTH_EMAIL_CODE === "true"

/** De los configurados, los que Supabase tiene habilitados en este momento. */
export function availableProviders(configured: AuthProviderId[], settings: unknown): AuthProviderId[] {
  const external = (settings as { external?: Record<string, unknown> } | null)?.external
  return configured.filter(id => external?.[id] === true)
}

/** Deja sólo dígitos: el código suele pegarse con espacios desde el correo. */
export function normalizeEmailCode(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10)
}
export function isEmailCode(value: string): boolean {
  return /^\d{6,10}$/.test(value)
}
