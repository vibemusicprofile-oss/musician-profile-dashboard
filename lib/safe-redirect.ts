// A dónde se vuelve tras iniciar sesión. Sólo rutas internas: un destino abierto
// permitiría mandar a alguien a un dominio ajeno con la marca de Vibe (phishing).
export const DEFAULT_DESTINATION = "/dashboard"
const KEY = "vibe-acceso-destino"

export function safeInternalPath(value: string | null | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !/[\\\u0000-\u0020]/.test(value)
    ? value : DEFAULT_DESTINATION
}

// Entrar con otra red sale del sitio y vuelve: el destino se guarda en la pestaña
// y no en la URL de retorno, que Supabase compara con una lista exacta.
export function rememberDestination(path: string): void {
  try { window.sessionStorage.setItem(KEY, safeInternalPath(path)) } catch { /* sin almacenamiento vale el destino por defecto */ }
}
export function takeDestination(): string {
  try {
    const value = window.sessionStorage.getItem(KEY)
    window.sessionStorage.removeItem(KEY)
    return safeInternalPath(value)
  } catch { return DEFAULT_DESTINATION }
}
