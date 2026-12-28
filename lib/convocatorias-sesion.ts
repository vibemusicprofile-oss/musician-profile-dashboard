"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"

// Perfiles con los que la persona puede publicar o postular: el suyo y los
// grupos que administra. La base vuelve a comprobarlo en cada RPC.

export type MiPerfil = { id: string; nombre: string; username: string | null; esGrupo: boolean }

export type EstadoSesion =
  | { estado: "cargando" }
  | { estado: "sin-sesion" }
  | { estado: "error" }
  | { estado: "lista"; userId: string; perfiles: MiPerfil[] }

export async function cargarMisPerfiles(): Promise<{ userId: string; perfiles: MiPerfil[] } | null> {
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error && error.name !== "AuthSessionMissingError") throw error
  if (!user) return null
  const [propios, bandas] = await Promise.all([
    supabase.from("profiles").select("id, display_name, username, profile_type, is_suspended")
      .or(`user_id.eq.${user.id},owner_user_id.eq.${user.id}`),
    supabase.from("band_members").select("band_profile_id").eq("member_user_id", user.id)
      .eq("status", "accepted").in("role", ["owner", "admin"]),
  ])
  if (propios.error) throw propios.error
  const ids = new Set((propios.data ?? []).map(p => p.id as string))
  const extra = (bandas.data ?? []).map(b => b.band_profile_id as string).filter(id => id && !ids.has(id))
  const grupos = extra.length
    ? await supabase.from("profiles").select("id, display_name, username, profile_type, is_suspended").in("id", extra)
    : { data: [], error: null }
  const filas = [...(propios.data ?? []), ...(grupos.data ?? [])]
  return {
    userId: user.id,
    perfiles: filas.filter(p => p.is_suspended !== true).map(p => ({
      id: p.id as string,
      nombre: (typeof p.display_name === "string" && p.display_name.trim()) || (p.username as string | null) || "Mi perfil",
      username: (p.username as string | null) ?? null,
      esGrupo: p.profile_type === "band",
    })),
  }
}

export function useMisPerfiles(): EstadoSesion & { recargar: () => void } {
  const [estado, setEstado] = useState<EstadoSesion>({ estado: "cargando" })
  const [vuelta, setVuelta] = useState(0)
  useEffect(() => {
    let activo = true
    cargarMisPerfiles()
      .then(r => { if (activo) setEstado(r ? { estado: "lista", ...r } : { estado: "sin-sesion" }) })
      .catch(() => { if (activo) setEstado({ estado: "error" }) })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_IN" || evento === "SIGNED_OUT") setVuelta(v => v + 1)
    })
    return () => { activo = false; subscription.unsubscribe() }
  }, [vuelta])
  return { ...estado, recargar: () => { setEstado({ estado: "cargando" }); setVuelta(v => v + 1) } }
}
