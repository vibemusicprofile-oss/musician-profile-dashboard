"use client"

import { useState } from "react"
import { niceMax } from "@/lib/profile-stats"

const short = new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short", timeZone: "UTC" })
const long = new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
const date = (day: string) => new Date(`${day}T00:00:00Z`)

/** Barras por día, una sola medida. La tabla da los mismos números sin depender del color ni del puntero. */
export function DailyChart({ days, label }: { days: { day: string; value: number }[]; label: string }) {
  const [active, setActive] = useState<number | null>(null)
  const top = niceMax(Math.max(...days.map(day => day.value)))
  const shown = active === null ? null : days[active]
  const step = (delta: number) => setActive(value => Math.min(days.length - 1, Math.max(0, (value ?? days.length - 1) + (value === null ? 0 : delta))))

  return <div>
    <p aria-live="polite" className="min-h-6 text-sm">
      {shown ? <><strong className="tabular-nums">{shown.value}</strong> <span className="text-muted-foreground">· {long.format(date(shown.day))}</span></>
        : <span className="text-muted-foreground">Toca una barra para ver el día.</span>}
    </p>
    <div className="mt-2 flex gap-2">
      <div aria-hidden="true" className="flex h-48 flex-col justify-between text-right text-xs tabular-nums text-muted-foreground"><span>{top}</span><span>{top / 2}</span><span>0</span></div>
      <div role="group" tabIndex={0} aria-label={`${label} por día. Usa las flechas para recorrer los días.`}
        onKeyDown={event => {
          if (event.key === "ArrowRight") { event.preventDefault(); step(1) }
          if (event.key === "ArrowLeft") { event.preventDefault(); step(-1) }
        }}
        onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
        className="relative h-48 min-w-0 flex-1 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
        {[0, 50, 100].map(line => <span key={line} aria-hidden="true" className="absolute inset-x-0 border-t border-border/60" style={{ top: `${line}%` }} />)}
        <div className="absolute inset-0 flex">
          {days.map((day, index) => (
            // La zona sensible es la columna entera; la barra es más fina.
            <div key={day.day} onPointerEnter={() => setActive(index)} onPointerDown={() => setActive(index)}
              className={`flex h-full flex-1 items-end justify-center px-px ${active === index ? "bg-accent/60" : ""}`}>
              <div className={`w-full max-w-6 rounded-t bg-primary ${active === null || active === index ? "" : "opacity-50"}`}
                style={{ height: `${(day.value / top) * 100}%`, minHeight: day.value > 0 ? 3 : 0 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
    <div aria-hidden="true" className="mt-1 flex justify-between pl-8 text-xs text-muted-foreground"><span>{short.format(date(days[0].day))}</span><span>{short.format(date(days[days.length - 1].day))}</span></div>
    <details className="mt-3 text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary">Ver como tabla</summary>
      <div className="max-h-72 overflow-y-auto" tabIndex={0} role="group" aria-label={`Tabla de ${label.toLowerCase()}`}>
        <table className="w-full max-w-sm text-left">
          <thead><tr><th scope="col" className="py-1 font-medium text-muted-foreground">Día</th><th scope="col" className="py-1 text-right font-medium text-muted-foreground">{label}</th></tr></thead>
          <tbody>{[...days].reverse().map(day => <tr key={day.day} className="border-t border-border/60"><td className="py-1">{short.format(date(day.day))}</td><td className="py-1 text-right tabular-nums">{day.value}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
  </div>
}
