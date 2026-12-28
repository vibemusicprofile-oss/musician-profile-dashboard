"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabase"
import { useLocale } from "@/components/locale-provider"
import { isEmailCode, normalizeEmailCode } from "@/lib/auth-providers"
import { rememberDestination } from "@/lib/safe-redirect"
import { SITE_URL } from "@/lib/site"

const FIELD = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary"
const SUBMIT = "min-h-11 w-full rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
const LINK = "min-h-11 w-full rounded px-2 text-xs text-foreground underline focus-visible:outline-2 focus-visible:outline-primary"

/**
 * Código de un solo uso por correo. La respuesta al pedirlo es siempre la misma,
 * falle o no el envío: no debe revelar qué correos tienen cuenta (la misma regla
 * que la recuperación de contraseña).
 */
export function EmailCodeForm({ destination, onBack }: { destination: string; onBack: () => void }) {
  const { t } = useLocale()
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [step, setStep] = useState<"email" | "code">("email")
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const lock = useRef(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (lock.current) return
    if (step === "code" && !isEmailCode(code)) { setFailed(true); return }
    lock.current = true
    setBusy(true)
    setFailed(false)
    try {
      if (step === "email") {
        await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${SITE_URL}/acceso` } }).catch(() => null)
        setStep("code")
        return
      }
      const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: "email" })
      if (error || !data.session) { setFailed(true); return }
      rememberDestination(destination)
      router.replace("/acceso")
    } catch {
      setFailed(true)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return <form onSubmit={submit} aria-busy={busy} className="space-y-4">
    <h2 className="text-sm font-semibold">{t("auth_code_title")}</h2>
    {step === "email" ? <>
      <p className="text-xs leading-relaxed text-muted-foreground">{t("auth_code_help")}</p>
      <div>
        <label htmlFor="code-email" className="mb-1.5 block text-xs font-medium text-muted-foreground">{t("auth_email_label")}</label>
        <input id="code-email" type="email" autoComplete="email" required maxLength={254} disabled={busy} value={email}
          onChange={event => setEmail(event.target.value)} placeholder={t("auth_email_placeholder")} className={FIELD} />
      </div>
    </> : <>
      <p role="status" className="text-xs leading-relaxed text-muted-foreground">{t("auth_code_sent")}</p>
      <div>
        <label htmlFor="code-token" className="mb-1.5 block text-xs font-medium text-muted-foreground">{t("auth_code_label")}</label>
        <input id="code-token" inputMode="numeric" autoComplete="one-time-code" autoFocus required disabled={busy} value={code}
          aria-invalid={failed} onChange={event => setCode(normalizeEmailCode(event.target.value))}
          className={`${FIELD} text-center font-mono text-lg tracking-[0.3em]`} />
      </div>
    </>}
    <button type="submit" disabled={busy} className={SUBMIT}>
      {busy ? t("auth_submit_processing") : step === "email" ? t("auth_code_send") : t("auth_code_verify")}
    </button>
    {failed && <p role="alert" className="text-center text-xs font-semibold text-destructive">{t("auth_code_invalid")}</p>}
    {step === "code" && <button type="button" disabled={busy} className={LINK}
      onClick={() => { setStep("email"); setCode(""); setFailed(false) }}>{t("auth_code_other_email")}</button>}
    <button type="button" disabled={busy} className={LINK} onClick={onBack}>{t("auth_code_back")}</button>
  </form>
}
