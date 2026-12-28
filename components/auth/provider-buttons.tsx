"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { useLocale } from "@/components/locale-provider"
import { AUTH_PROVIDERS, availableProviders, type AuthProviderId } from "@/lib/auth-providers"
import { rememberDestination } from "@/lib/safe-redirect"
import { SITE_URL } from "@/lib/site"

function ProviderMark({ id }: { id: AuthProviderId }) {
  if (id === "google") return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0">
    <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
    <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
    <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.2A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
  </svg>
  if (id === "facebook") return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0">
    <circle cx="12" cy="12" r="12" fill="#1877F2" />
    <path fill="#fff" d="M16.7 15.5l.5-3.5h-3.3V9.7c0-1 .5-1.9 2-1.9h1.5v-3s-1.4-.2-2.7-.2c-2.7 0-4.5 1.7-4.5 4.7V12h-3v3.5h3V24a12 12 0 0 0 3.7 0v-8.5h2.8z" />
  </svg>
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0">
    <circle cx="12" cy="12" r="12" fill="#1ED760" />
    <path fill="none" stroke="#000" strokeLinecap="round" strokeWidth="2" d="M5.5 9c4.5-1.3 9.3-.9 13 1.2M6.3 12.7c3.7-1 7.5-.6 10.6 1.2M7 16.2c3-.8 5.8-.5 8.3.9" />
  </svg>
}

/**
 * Entrar con otra red. Supabase vuelve a /acceso, que completa el perfil.
 *
 * Sólo se ofrece lo que Supabase confirma como habilitado (`/settings` es público):
 * un botón sin credenciales detrás termina en un error fuera de la app, y así
 * activar una red en el panel no exige volver a publicar.
 */
export function ProviderButtons({ providers: configured, destination, disabled }: {
  providers: AuthProviderId[]
  destination: string
  disabled: boolean
}) {
  const { t } = useLocale()
  const [opening, setOpening] = useState<AuthProviderId | null>(null)
  const [failed, setFailed] = useState(false)
  const [providers, setProviders] = useState<AuthProviderId[]>([])
  useEffect(() => {
    if (configured.length === 0) return
    const controller = new AbortController()
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! }, signal: controller.signal,
    }).then(response => response.ok ? response.json() : null)
      .then(settings => setProviders(availableProviders(configured, settings))).catch(() => {})
    return () => controller.abort()
  }, [configured])
  if (providers.length === 0) return null

  async function open(provider: AuthProviderId) {
    if (opening) return
    setOpening(provider)
    setFailed(false)
    rememberDestination(destination)
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: `${SITE_URL}/acceso` } })
      if (error) throw error
      // Sin error el navegador ya está saliendo: el botón queda ocupado a propósito.
    } catch {
      setOpening(null)
      setFailed(true)
    }
  }

  return <div className="space-y-2">
    {providers.map(id => <button key={id} type="button" disabled={disabled || opening !== null} onClick={() => void open(id)}
      className="flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-border bg-background px-3 text-sm font-semibold transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50">
      <ProviderMark id={id} />
      {opening === id ? t("auth_submit_processing") : t("auth_continue_with", { name: AUTH_PROVIDERS[id] })}
    </button>)}
    {failed && <p role="alert" className="text-center text-xs font-semibold text-destructive">{t("auth_provider_error")}</p>}
    <p className="flex items-center gap-3 pt-2 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
      {t("auth_or")}
    </p>
  </div>
}
