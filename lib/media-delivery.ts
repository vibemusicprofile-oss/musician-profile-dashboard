import { CONTENT_TYPES_BY_EXTENSION } from "@/lib/upload-validation"

/** El rango se resuelve contra el inventario autorizado, nunca contra datos
 * enviados por el cliente. Una sola parte evita amplificación multipart. */
export function mediaRange(header: string | null, size: number): { start: number; end: number } | null | false {
  if (header === null) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || (!match[1] && !match[2])) return false
  const first = match[1] ? Number(match[1]) : null
  const last = match[2] ? Number(match[2]) : null
  if ((first !== null && !Number.isSafeInteger(first)) || (last !== null && !Number.isSafeInteger(last))) return false
  const start = first ?? Math.max(0, size - (last ?? 0))
  const end = first === null ? size - 1 : Math.min(last ?? size - 1, size - 1)
  return start >= size || start > end ? false : { start, end }
}

/** No SVG/HTML ejecutable bajo el origen de la aplicación. */
export function safeMediaType(value: unknown): value is string {
  return typeof value === "string" && Object.values(CONTENT_TYPES_BY_EXTENSION).some(types => types.includes(value))
}

export function validMediaKey(key: string): boolean {
  if (key.startsWith("storage/assets/")) {
    const objectKey = key.slice("storage/assets/".length)
    return objectKey.length > 0 && objectKey.length <= 900
      && objectKey.split("/").every(segment => segment.length > 0 && segment !== "." && segment !== ".."
        && !/[\\\\\u0000-\u001f\u007f]/.test(segment))
  }
  return key.length <= 1024 && /^(images|audio|video)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.[A-Za-z0-9]{1,10}$/.test(key)
}

export function isHistoricalStorageKey(key: string): boolean {
  return key.startsWith("storage/assets/") && validMediaKey(key)
}

const uuidSegment = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
const modernUploadKey = new RegExp(`^(images|audio|video)/${uuidSegment}/${uuidSegment}\\.[a-z0-9]{1,10}$`)

/** Las nuevas subidas almacenan propietario y archivo como UUID en la ruta.
 * Las obras anteriores sólo se entregan al propietario verificado. */
export function isModernUploadKey(key: string): boolean {
  return modernUploadKey.test(key)
}

export function mediaHeaders(): Headers {
  return new Headers({
    "Cache-Control": "private, no-store, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Cloudflare-CDN-Cache-Control": "no-store",
    "Vary": "Cookie, Authorization",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Referrer-Policy": "no-referrer",
  })
}
