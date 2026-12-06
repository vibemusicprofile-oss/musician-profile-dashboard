import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { setMediaSessionPosition, setMediaSessionState, setMediaSessionTrack } from "./media-session"

type Handler = ((details: { seekTime?: number; seekOffset?: number }) => void) | null
let handlers: Record<string, Handler>
let mediaSession: { metadata: unknown; playbackState: string; setActionHandler: unknown; setPositionState: ReturnType<typeof vi.fn> }

beforeEach(() => {
  handlers = {}
  mediaSession = {
    metadata: null,
    playbackState: "none",
    setActionHandler: (accion: string, handler: Handler) => {
      if (accion === "seekto") throw new TypeError("acción no admitida")
      handlers[accion] = handler
    },
    setPositionState: vi.fn(),
  }
  vi.stubGlobal("navigator", { mediaSession })
  vi.stubGlobal("window", { location: { href: "https://vibe.example/ana" } })
  vi.stubGlobal("MediaMetadata", class { constructor(init: object) { Object.assign(this, init) } })
})
afterEach(() => vi.unstubAllGlobals())

const controles = () => ({ play: vi.fn(), pause: vi.fn(), seekTo: vi.fn(), position: () => 30, next: vi.fn() })

describe("controles del sistema", () => {
  it("muestra la pista con portada absoluta y conecta los botones", () => {
    const c = controles()
    setMediaSessionTrack({ title: "Marea", artist: "Ana", artwork: "/api/media/images/a.png" }, c)
    expect(mediaSession.metadata).toMatchObject({
      title: "Marea", artist: "Ana", artwork: [{ src: "https://vibe.example/api/media/images/a.png" }] })
    handlers.play?.({}); handlers.pause?.({}); handlers.nexttrack?.({})
    expect([c.play, c.pause, c.next].map(fn => fn.mock.calls.length)).toEqual([1, 1, 1])
    handlers.seekbackward?.({}); handlers.seekforward?.({ seekOffset: 5 })
    expect(c.seekTo.mock.calls).toEqual([[20], [35]])
    expect(handlers.previoustrack).toBeNull()
  })

  it("una acción no admitida no impide registrar las demás", () => {
    setMediaSessionTrack({ title: "Marea" }, controles())
    expect(handlers.nexttrack).toBeTypeOf("function")
    expect(handlers.seekto).toBeUndefined()
  })

  it("al detener retira metadatos y botones", () => {
    setMediaSessionTrack({ title: "Marea" }, controles())
    setMediaSessionTrack(null, null)
    expect(mediaSession.metadata).toBeNull()
    expect(Object.values(handlers).every(handler => handler === null)).toBe(true)
  })

  it("no usa portadas con esquemas que el sistema no puede abrir", () => {
    setMediaSessionTrack({ title: "Marea", artwork: "data:image/png;base64,AAAA" }, controles())
    expect(mediaSession.metadata).toMatchObject({ artwork: [] })
  })

  it("acota la posición y la limpia sin duración conocida", () => {
    setMediaSessionPosition(100, 120)
    setMediaSessionPosition(Number.POSITIVE_INFINITY, 3)
    expect(mediaSession.setPositionState.mock.calls)
      .toEqual([[{ duration: 100, playbackRate: 1, position: 100 }], []])
  })

  it("no hace nada donde el navegador no lo admite", () => {
    vi.stubGlobal("navigator", {})
    expect(() => {
      setMediaSessionTrack({ title: "Marea" }, controles())
      setMediaSessionState("playing")
      setMediaSessionPosition(1, 0)
    }).not.toThrow()
  })
})
