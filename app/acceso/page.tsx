"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "@/components/link"
import { useRouter } from "next/navigation"
import { LogoMark } from "@/components/logo"
import { useLocale } from "@/components/locale-provider"
import { LegalCheckboxes } from "@/components/auth/legal-checkboxes"
import { ensureOwnProfile } from "@/lib/ensure-profile"
import { acceptLegalTerms, legalDeclaration, needsLegalAcceptance } from "@/lib/legal-acceptance"
import { takeDestination } from "@/lib/safe-redirect"
import { supabase } from "@/lib/supabase"

// Punto de llegada de Google, otras redes y el código por correo. El cliente de
// Supabase canjea el código de la URL al iniciarse; aquí se comprueba la sesión,
// se pide la declaración legal si falta y se abre el perfil.

type State = "loading" | "legal" | "failed" | "no-session"

export default function AccesoPage() {
  const { t } = useLocale()
  const router = useRouter()
  const [state, setState] = useState<State>("loading")
  const [terms, setTerms] = useState(false)
  const [adult, setAdult] = useState(false)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)

  const finish = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) { setState("no-session"); return }
    const { data, error } = await supabase.auth.getUser()
    if (error || !data.user) { setState("failed"); return }
    if (await ensureOwnProfile(data.user)) { router.replace(takeDestination()); return }
    setState(await needsLegalAcceptance(supabase) ? "legal" : "failed")
  }, [router])

  const run = useCallback(async (before?: () => Promise<void>) => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setMessage("")
    try {
      await before?.()
      await finish()
    } catch {
      setState(current => current === "legal" ? "legal" : "failed")
      setMessage(t("auth_error_connection"))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }, [finish, t])

  // Fuera del cuerpo del efecto: el trabajo empieza en la cola de microtareas.
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    queueMicrotask(() => void run())
  }, [run])

  function accept(event: React.FormEvent) {
    event.preventDefault()
    const declaration = legalDeclaration(terms, adult)
    if (!declaration) { setMessage(t(terms ? "auth_age_required" : "auth_terms_required")); return }
    void run(() => acceptLegalTerms(supabase, declaration))
  }

  async function leave() {
    await supabase.auth.signOut({ scope: "local" }).catch(() => null)
    router.replace("/login")
  }

  const button = "min-h-11 w-full rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
  return <main className="flex min-h-dvh items-center justify-center bg-background p-4 text-foreground">
    <div className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-6 shadow-xl" aria-busy={busy}>
      <LogoMark className="mx-auto size-10" />
      {state === "loading" && <h1 role="status" className="text-center text-lg font-semibold">{t("auth_finish_loading")}</h1>}
      {state === "legal" && <form onSubmit={accept} noValidate className="space-y-4">
        <header className="text-center">
          <h1 className="text-xl font-bold">{t("auth_finish_title")}</h1>
          <p className="mt-1 text-xs text-muted-foreground">{t("auth_finish_subtitle")}</p>
        </header>
        <LegalCheckboxes terms={terms} adult={adult} disabled={busy} onTerms={setTerms} onAdult={setAdult} />
        <button type="submit" disabled={busy} className={button}>{busy ? t("auth_submit_processing") : t("auth_finish_accept")}</button>
        <button type="button" disabled={busy} onClick={() => void leave()} className="min-h-11 w-full text-xs underline">{t("auth_finish_logout")}</button>
      </form>}
      {(state === "failed" || state === "no-session") && <div className="space-y-4 text-center">
        <h1 className="text-lg font-semibold">{state === "failed" ? t("auth_profile_pending") : t("auth_finish_failed")}</h1>
        {state === "failed" && <button type="button" disabled={busy} onClick={() => void run()} className={button}>{t("auth_profile_retry")}</button>}
        <Link href="/login" className="inline-flex min-h-11 items-center text-sm underline">{t("auth_recovery_back_to_login")}</Link>
      </div>}
      {message && <p role="alert" className="text-center text-xs font-semibold text-destructive">{message}</p>}
    </div>
  </main>
}
