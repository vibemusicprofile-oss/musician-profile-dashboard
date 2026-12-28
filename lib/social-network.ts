import { supabase } from "@/lib/supabase"
import { esLimiteDeEscritura } from "@/lib/rate-limit-errors"
import { parseMusicianRoles, type MusicianRole } from "@/lib/musician-roles"

// Red profesional: seguir, recomendar y escribir. Todo pasa por las RPC de 0077;
// la identidad la pone la base con auth.uid(), aquí nunca se envía "quién soy".

export const RECOMMENDATION_RELATIONS = {
  banda: "Tocamos juntos",
  produccion: "Trabajamos en una producción",
  show: "Compartimos un show",
  clases: "Clases o mentoría",
  cliente: "Contraté su servicio",
  otro: "Otra colaboración",
} as const
export type RecommendationRelation = keyof typeof RECOMMENDATION_RELATIONS
export const RECOMMENDATION_LIMITS = { min: 30, max: 1000 } as const
export const MESSAGE_MAX = 2000

export type SocialSummary = { followers: number; following: number; recommendations: number; viewerFollows: boolean }
export type Recommendation = { id: string; username: string; name: string; roles: MusicianRole[]; relation: string; body: string; createdAt: string }
export type MyRecommendation = { id: string; received: boolean; username: string; name: string; relation: string; body: string; status: "pending" | "published" | "hidden"; createdAt: string }
export type NetworkProfile = { id: string; username: string; name: string; roles: MusicianRole[]; isGroup: boolean; since: string }
export type Conversation = {
  id: string; profileId: string; username: string; name: string; available: boolean; accepted: boolean
  startedByMe: boolean; lastBody: string; lastFromMe: boolean; lastAt: string; unread: number
}
export type Message = { id: number; fromMe: boolean; body: string; createdAt: string }

const TIMEOUT = 15_000
type Row = Record<string, unknown>
const text = (value: unknown) => (typeof value === "string" ? value : "")
const relationLabel = (value: unknown) =>
  RECOMMENDATION_RELATIONS[value as RecommendationRelation] ?? RECOMMENDATION_RELATIONS.otro

/** Mensajes de la base que la persona puede entender y resolver. */
export function socialErrorMessage(error: { message?: string } | null | undefined): string {
  const message = error?.message ?? ""
  if (esLimiteDeEscritura(error)) return "Hiciste demasiadas acciones seguidas. Espera un rato e inténtalo de nuevo."
  if (message.includes("espera_respuesta")) return "Ya enviaste tres mensajes. Podrás seguir cuando te respondan."
  if (message.includes("perfil_requerido")) return "Completa tu perfil para usar la red."
  if (message.includes("perfil_no_disponible")) return "Este perfil no está disponible para esta acción."
  if (message.includes("sesion_requerida")) return "Inicia sesión para continuar."
  return "No pudimos completar la acción. Revisa tu conexión e inténtalo de nuevo."
}

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args).abortSignal(AbortSignal.timeout(TIMEOUT))
  if (error) throw new Error(socialErrorMessage(error))
  return data as T
}
const rows = async (name: string, args?: Record<string, unknown>) => {
  const data = await call<unknown>(name, args)
  return (Array.isArray(data) ? data : []) as Row[]
}

export async function fetchSocialSummary(profileId: string): Promise<SocialSummary | null> {
  const [row] = await rows("social_summary", { p_profile_id: profileId })
  return row ? {
    followers: Number(row.followers), following: Number(row.following),
    recommendations: Number(row.recommendations), viewerFollows: row.viewer_follows === true,
  } : null
}

export const setFollow = (profileId: string, follow: boolean) =>
  call<boolean>("set_follow", { p_profile_id: profileId, p_follow: follow })

export async function fetchFollowedIds(): Promise<string[]> {
  const data = await call<unknown>("my_followed_profiles")
  return Array.isArray(data) ? data.filter((id): id is string => typeof id === "string") : []
}

export async function fetchNetwork(profileId: string, kind: "followers" | "following", after?: NetworkProfile): Promise<NetworkProfile[]> {
  const data = await rows("list_profile_network", {
    p_profile_id: profileId, p_kind: kind, p_before: after?.since ?? null, p_before_id: after?.id ?? null,
  })
  return data.map(row => ({
    id: text(row.profile_id), username: text(row.username), name: text(row.display_name) || "Artista",
    roles: parseMusicianRoles(row.musician_roles), isGroup: row.profile_type === "band", since: text(row.since),
  }))
}

export async function fetchRecommendations(profileId: string): Promise<Recommendation[]> {
  return (await rows("list_recommendations", { p_profile_id: profileId })).map(row => ({
    id: text(row.id), username: text(row.author_username), name: text(row.author_name) || "Artista",
    roles: parseMusicianRoles(row.author_roles), relation: relationLabel(row.relation), body: text(row.body), createdAt: text(row.created_at),
  }))
}
export async function fetchMyRecommendations(): Promise<MyRecommendation[]> {
  return (await rows("my_recommendations")).map(row => ({
    id: text(row.id), received: row.direction === "received", username: text(row.other_username),
    name: text(row.other_name) || "Artista", relation: relationLabel(row.relation), body: text(row.body),
    status: row.status === "published" || row.status === "hidden" ? row.status : "pending", createdAt: text(row.created_at),
  }))
}
export const writeRecommendation = (profileId: string, relation: RecommendationRelation, body: string) =>
  call<string>("write_recommendation", { p_profile_id: profileId, p_relation: relation, p_body: body.trim() })
export const decideRecommendation = (id: string, status: "published" | "hidden") =>
  call<boolean>("decide_recommendation", { p_id: id, p_status: status })
export const withdrawRecommendation = (id: string) => call<boolean>("withdraw_recommendation", { p_id: id })

export async function fetchConversations(): Promise<Conversation[]> {
  return (await rows("list_conversations")).map(row => ({
    id: text(row.conversation_id), profileId: text(row.other_profile_id), username: text(row.other_username),
    name: text(row.other_name) || "Artista", available: row.other_available === true, accepted: row.accepted === true,
    startedByMe: row.started_by_me === true, lastBody: text(row.last_body), lastFromMe: row.last_from_me === true,
    lastAt: text(row.last_message_at), unread: Number(row.unread) || 0,
  }))
}
/** Del más antiguo al más reciente, listo para leerse de arriba abajo. */
export async function fetchMessages(conversationId: string, before?: number): Promise<Message[]> {
  return (await rows("list_messages", { p_conversation_id: conversationId, p_before: before ?? null })).map(row => ({
    id: Number(row.id), fromMe: row.from_me === true, body: text(row.body), createdAt: text(row.created_at),
  })).reverse()
}
export async function sendMessage(profileId: string, body: string): Promise<{ conversationId: string; message: Message }> {
  const [row] = await rows("send_message", { p_profile_id: profileId, p_body: body.trim() })
  if (!row) throw new Error(socialErrorMessage(null))
  return {
    conversationId: text(row.conversation_id),
    message: { id: Number(row.message_id), fromMe: true, body: body.trim(), createdAt: text(row.created_at) },
  }
}
export const markConversationRead = (conversationId: string, lastId: number) =>
  call<boolean>("mark_conversation_read", { p_conversation_id: conversationId, p_last_id: lastId })

export async function fetchSocialPending(token?: string): Promise<{ messages: number; recommendations: number; applications: number }> {
  let query = supabase.rpc("my_social_pending").abortSignal(AbortSignal.timeout(TIMEOUT))
  if (token) query = query.setHeader("Authorization", `Bearer ${token}`)
  let calls = supabase.rpc("mis_postulaciones_nuevas").abortSignal(AbortSignal.timeout(TIMEOUT))
  if (token) calls = calls.setHeader("Authorization", `Bearer ${token}`)
  const [{ data, error }, applications] = await Promise.all([query, calls])
  const row = Array.isArray(data) ? data[0] : null
  if (error || applications.error || !row) throw new Error("No se pudo consultar la red.")
  return { messages: Number(row.unread_messages) || 0, recommendations: Number(row.pending_recommendations) || 0, applications: Number(applications.data) || 0 }
}

/** Une páginas sin repetir y en orden: un mensaje puede llegar por dos consultas. */
export function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  return [...new Map([...current, ...incoming].map(message => [message.id, message])).values()].sort((a, b) => a.id - b.id)
}
