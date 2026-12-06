// Copia local del texto del editor, para un cierre accidental o un guardado que
// no llegó. No reemplaza al borrador del servidor ni se aplica sola: el editor
// la ofrece y, si la persona acepta, pasa por el guardado con revisiones.
//
// Sólo texto y estructura: los archivos sin publicar no caben aquí. Se guarda
// por cuenta y perfil, y vence a los 7 días. Si el navegador no permite
// IndexedDB (modo privado), el editor funciona igual sin esta copia.

const BASE = "vibe-borradores"
const ALMACEN = "copias"
export const LOCAL_DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

export type LocalDraft = {
  userId: string
  profileId: string
  savedAt: number
  /** Versión publicada y revisión del borrador sobre las que se editaba. */
  baseVersion: number
  baseRevision: number
  content: { blocks: unknown[]; products: unknown[]; services: unknown[] }
}

const claveDe = (userId: string, profileId: string) => `${userId}:${profileId}`

// Una sola conexión: así las operaciones se encolan en el orden en que se
// piden, y borrar después de escribir siempre deja la copia borrada.
let conexion: Promise<IDBDatabase> | null = null

function abrir(): Promise<IDBDatabase> {
  conexion ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(BASE, 1)
    request.onupgradeneeded = () => { request.result.createObjectStore(ALMACEN) }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); conexion = null }
      db.onclose = () => { conexion = null }
      resolve(db)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error("IndexedDB bloqueada"))
  }).catch(error => { conexion = null; throw error })
  return conexion
}

// Safari a veces no responde al abrir la base. La copia es opcional: nunca debe
// dejar el editor esperando para cargar o para cerrar sesión.
const ESPERA_MAXIMA_MS = 2_000

async function operar<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limite = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), ESPERA_MAXIMA_MS) })
  const trabajo = abrir().then(db => new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(ALMACEN, mode)
    const request = operation(transaction.objectStore(ALMACEN))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onerror = transaction.onabort = () => reject(transaction.error)
  })).catch(() => null)
  try {
    return await Promise.race([trabajo, limite])
  } finally {
    clearTimeout(timer)
  }
}

function canonico(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonico)
  if (!value || typeof value !== "object") return value
  return Object.fromEntries(Object.entries(value)
    .filter(([, item]) => item !== undefined && item !== null)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, item]) => [key, canonico(item)]))
}

/**
 * Mismo contenido aunque cambie el orden de las claves: Postgres las reordena
 * al guardar JSON, y compararlo tal cual ofrecería recuperar lo ya guardado.
 */
export function sameContent(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonico(a)) === JSON.stringify(canonico(b))
}

/** Valida lo leído: otra versión de la app o una extensión pudo escribirlo. */
export function isUsableLocalDraft(value: unknown, userId: string, profileId: string, now = Date.now()): value is LocalDraft {
  if (!value || typeof value !== "object") return false
  const draft = value as Partial<LocalDraft>
  return draft.userId === userId && draft.profileId === profileId &&
    typeof draft.savedAt === "number" && draft.savedAt <= now && now - draft.savedAt < LOCAL_DRAFT_MAX_AGE_MS &&
    Number.isInteger(draft.baseVersion) && Number.isInteger(draft.baseRevision) &&
    Array.isArray(draft.content?.blocks) && draft.content.blocks.every(block =>
      block !== null && typeof block === "object" && "id" in block && typeof block.id === "string" &&
      "data" in block && block.data !== null && typeof block.data === "object") && Array.isArray(draft.content.products) && Array.isArray(draft.content.services)
}

export async function writeLocalDraft(draft: LocalDraft): Promise<void> {
  await operar("readwrite", store => store.put(draft, claveDe(draft.userId, draft.profileId)))
}

export async function readLocalDraft(userId: string, profileId: string): Promise<LocalDraft | null> {
  const value: unknown = await operar("readonly", store => store.get(claveDe(userId, profileId)))
  if (isUsableLocalDraft(value, userId, profileId)) return value
  if (value) await deleteLocalDraft(userId, profileId)
  return null
}

export async function deleteLocalDraft(userId: string, profileId: string): Promise<void> {
  await operar("readwrite", store => store.delete(claveDe(userId, profileId)))
}

/** Al cerrar la cuenta o salir descartando cambios en este dispositivo. */
export async function clearLocalDrafts(): Promise<void> {
  await operar("readwrite", store => store.clear())
}
