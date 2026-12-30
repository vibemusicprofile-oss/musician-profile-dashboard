import { beforeEach, describe, expect, it, vi } from "vitest"
import type { PlayOptions } from "./audio-engine"

const engine = vi.hoisted(() => ({
  state: { url: null as string | null, playing: false, currentTime: 0, duration: 0 },
  options: null as unknown,
  own: false,
  play: vi.fn(), pause: vi.fn(), stop: vi.fn(), seek: vi.fn(), adopt: vi.fn(),
}))
vi.mock("./audio-engine", () => ({
  play: engine.play, pause: engine.pause, stop: engine.stop, seek: engine.seek, adopt: engine.adopt,
  getState: () => engine.state,
  isCurrent: (url: string) => engine.state.url === url,
  getNowPlaying: () => ({ ownControls: engine.own }),
}))
import { handOff, playFrom } from "./play-queue"

const tracks = ["a", "b", "c"].map(id => ({ audioUrl: `/api/media/${id}`, title: id }))
const last = () => engine.options as PlayOptions

beforeEach(() => {
  vi.clearAllMocks()
  engine.state = { url: null, playing: false, currentTime: 0, duration: 0 }
  engine.own = false
  engine.play.mockImplementation((url: string, options: PlayOptions) => { engine.state = { ...engine.state, url, playing: true, currentTime: 0 }; engine.options = options })
  engine.adopt.mockImplementation((options: PlayOptions) => { engine.options = options })
})

describe("cola de reproducción", () => {
  it("sigue con la siguiente al terminar y se detiene en la última", () => {
    playFrom(tracks, "/api/media/b")
    last().onEnded?.()
    expect(engine.state.url).toBe("/api/media/c")
    expect(last().onNext).toBeUndefined()
    last().onEnded?.()
    expect(engine.play).toHaveBeenCalledTimes(2)
  })
  it("«anterior» vuelve al inicio si ya sonó un rato", () => {
    playFrom(tracks, "/api/media/b")
    engine.state.currentTime = 20
    last().onPrevious?.()
    expect(engine.seek).toHaveBeenCalledWith(0)
    engine.state.currentTime = 1
    last().onPrevious?.()
    expect(engine.state.url).toBe("/api/media/a")
  })
  it("pulsar la que suena la pausa; una ajena a la lista no hace nada", () => {
    playFrom(tracks, "/api/media/a")
    playFrom(tracks, "/api/media/a")
    expect(engine.pause).toHaveBeenCalledOnce()
    playFrom(tracks, "/otra")
    expect(engine.play).toHaveBeenCalledOnce()
  })
  it("al salir del feed la música sigue con el resto de su lista, sin reiniciarse", () => {
    engine.own = true
    engine.state = { url: "/api/media/b", playing: true, currentTime: 42, duration: 100 }
    handOff(tracks)
    expect(engine.adopt).toHaveBeenCalledOnce()
    expect(engine.play).not.toHaveBeenCalled()
    last().onNext?.()
    expect(engine.state.url).toBe("/api/media/c")
  })
  it("en pausa se descarga, y nunca toca la música de otra pantalla", () => {
    engine.own = true
    engine.state = { url: "/api/media/b", playing: false, currentTime: 42, duration: 100 }
    handOff(tracks)
    expect(engine.stop).toHaveBeenCalledOnce()
    engine.own = false
    engine.state.playing = true
    handOff([])
    expect(engine.stop).toHaveBeenCalledOnce()
  })
})
