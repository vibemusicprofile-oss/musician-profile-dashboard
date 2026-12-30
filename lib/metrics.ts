import { createHmac } from "node:crypto"
import { createClient } from "@supabase/supabase-js"
import { anonymousRequestIdentity } from "./anonymous-rate-limit"

export type MetricKind = "escucha" | "visita"

/** Comprobante que sólo puede firmar el servidor. Lleva un seudónimo, nunca la IP ni la cuenta. */
export function signMetric(kind: MetricKind, value: string, identity: string, secret: string, keyId: string) {
  if (!/^[0-9a-f]{64}$/i.test(secret) || !/^[a-zA-Z0-9_-]{1,100}$/.test(keyId)) throw new Error("Servicio no configurado")
  const key = Buffer.from(secret, "hex")
  // Con la fecha dentro, el seudónimo de hoy no se puede enlazar con el de mañana.
  const day = new Date().toISOString().slice(0, 10)
  const subject = createHmac("sha256", key).update(`vibe-metric-subject\n${day}\n${identity}`).digest("hex")
  const p_payload = JSON.stringify({ version: 1, keyId, kind, value, subject, issuedAt: Math.floor(Date.now() / 1000) })
  const p_signature = createHmac("sha256", key).update("vibe-metric\n" + p_payload).digest("hex")
  return { p_payload, p_signature }
}

/** Anota la escucha o la visita. Nunca lanza: una estadística no puede romper la música. */
export async function recordMetric(request: Request, kind: MetricKind, value: string): Promise<void> {
  try {
    const proof = signMetric(kind, value, anonymousRequestIdentity(request),
      process.env.ANONYMOUS_RATE_LIMIT_KEY ?? "", process.env.ANONYMOUS_RATE_LIMIT_KEY_ID ?? "")
    // Con sesión se reenvía la identidad para que la base descarte lo propio.
    const authorization = request.headers.get("authorization")
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        ...(authorization && /^Bearer [\w.-]{20,4096}$/.test(authorization) ? { headers: { Authorization: authorization } } : {}),
        fetch: (input, init) => fetch(input, { ...init, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(3000) }),
      },
    })
    await client.rpc("registrar_metrica", proof)
  } catch { /* Sin clave, sin red o con la base caída, no se cuenta. */ }
}
