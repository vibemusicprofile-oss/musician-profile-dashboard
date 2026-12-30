"use client"

import Link from "@/components/link"

/** Las dos declaraciones del alta. Una sola redacción para el registro y para quien entra con otra red. */
export function LegalCheckboxes({ terms, adult, disabled, onTerms, onAdult }: {
  terms: boolean
  adult: boolean
  disabled: boolean
  onTerms: (value: boolean) => void
  onAdult: (value: boolean) => void
}) {
  return <>
    <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-muted-foreground">
      <input type="checkbox" disabled={disabled} required checked={terms} onChange={(e) => onTerms(e.target.checked)}
        className="mt-0.5 size-3.5 shrink-0 accent-[var(--primary)]" />
      <span>
        Acepto los{" "}
        <Link href="/legal/terminos" target="_blank" className="text-primary hover:underline">
          Términos y Condiciones
        </Link>{" "}
        y la{" "}
        <Link href="/legal/privacidad" target="_blank" className="text-primary hover:underline">
          Política de Privacidad
        </Link>
        , y declaro que el contenido que suba es de mi autoría o cuento con los derechos
        para publicarlo.
      </span>
    </label>
    <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-muted-foreground">
      <input type="checkbox" disabled={disabled} required checked={adult} onChange={(e) => onAdult(e.target.checked)}
        aria-describedby="auth-edad-nota" className="mt-0.5 size-3.5 shrink-0 accent-[var(--primary)]" />
      <span>
        Tengo 18 años o más.{" "}
        <span id="auth-edad-nota">
          La participación de menores todavía no está habilitada mientras definimos las
          autorizaciones y protecciones que requiere.
        </span>
      </span>
    </label>
  </>
}
