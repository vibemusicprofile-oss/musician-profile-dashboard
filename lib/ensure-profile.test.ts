import { beforeEach, describe, expect, it, vi } from "vitest"

const insert = vi.hoisted(() => vi.fn())
vi.mock("@/lib/supabase", () => ({ supabase: { from: () => ({
  select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
  insert: (row: Record<string, unknown>) => { insert(row); return { select: () => ({ single: async () => ({ data: { id: "p", ...row }, error: null }) }) } },
}) } }))
import { ensureOwnProfile } from "./ensure-profile"
import { isValidUsername } from "./username"

const cuenta = (user_metadata: Record<string, unknown>) =>
  ({ id: "u", email: "correo.privado99@ejemplo.local", user_metadata }) as unknown as Parameters<typeof ensureOwnProfile>[0]

describe("perfil inicial", () => {
  beforeEach(() => insert.mockClear())
  it("no publica nada del correo", async () => {
    await ensureOwnProfile(cuenta({}))
    const fila = insert.mock.calls[0][0]
    expect(JSON.stringify(fila)).not.toMatch(/correo|privado/)
    expect(fila.display_name).toBe("Artista nuevo")
    expect(isValidUsername(fila.username)).toBe(true)
  })
  it("usa el nombre que trae la red con la que entró", async () => {
    await ensureOwnProfile(cuenta({ full_name: "  María José Ñuñez Quispe Apellidolarguísimo " }))
    const fila = insert.mock.calls[0][0]
    expect(fila.display_name).toBe("María José Ñuñez Quispe Apellidolarguísimo")
    expect(fila.username).toMatch(/^maria_jose_nunez/)
    expect(isValidUsername(fila.username)).toBe(true)
  })
})
