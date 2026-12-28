"use client"

import { useState } from "react"
import { Check, Copy, Download } from "lucide-react"
import { creditsToCsv, type CreditRow } from "@/lib/press-kit"

const BOTON = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"

export function CopyText({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState("copied")
    } catch {
      setState("failed")
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => void copy()} className={BOTON}>
        {state === "copied" ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
        {label}
      </button>
      <p role="status" className="text-sm text-muted-foreground">
        {state === "copied" ? "Texto copiado." : state === "failed" ? "No pudimos copiarlo. Selecciona el texto y cópialo." : ""}
      </p>
    </div>
  )
}

/** Los créditos se arman en el navegador: ya están en la página. */
export function CreditsDownload({ rows, username }: { rows: CreditRow[]; username: string }) {
  function download(format: "csv" | "json") {
    // La marca inicial hace que Excel lea las tildes del CSV como UTF-8.
    const blob = format === "csv"
      ? new Blob(["﻿", creditsToCsv(rows)], { type: "text/csv;charset=utf-8" })
      : new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `creditos-${username}.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  return (
    <div className="flex flex-wrap gap-2">
      {(["csv", "json"] as const).map(format => (
        <button key={format} type="button" onClick={() => download(format)} className={BOTON}>
          <Download aria-hidden="true" className="size-4" /> Créditos en {format.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
