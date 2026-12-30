import { expect, it, vi } from "vitest"
vi.mock("@/lib/supabase", () => ({ supabase: {} }))
import { readNews } from "./news"

const row = { tipo: "evento", id: "e1", titulo: "Concierto", autor: "Ana", fecha: "2026-12-30T00:00:00Z", ocurre_at: "2027-01-08T00:00:00Z", zona: "America/Lima", lugar: "Sala, Lima", nueva: true }
it("lleva cada novedad a su página y omite las incompletas", () => {
  expect(readNews(row)).toMatchObject({ href: "/eventos/e1", isNew: true, event: { place: "Sala, Lima" } })
  expect(readNews({ ...row, tipo: "cancion", id: "c1", imagen: "javascript:1" })).toMatchObject({ href: "/cancion/c1", image: undefined })
  for (const bad of [null, { ...row, tipo: "otro" }, { ...row, zona: null }, { ...row, titulo: 3 }]) expect(readNews(bad)).toBeNull()
})
