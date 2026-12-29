import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STREAM_REOPEN_MAX_MS, STREAM_REOPEN_MS, STREAM_WATCHDOG_MS } from './online-room-polling'
import { openSignalStream, serialReader } from './signal-stream'

/** EventSource de test : le cas décide quand le serveur parle et quand le flux tombe. */
class FakeEventSource {
  static readonly CLOSED = 2
  static opened: FakeEventSource[] = []
  static get last() {
    return FakeEventSource.opened[FakeEventSource.opened.length - 1]
  }
  readyState = 1
  private listeners = new Map<string, (() => void)[]>()

  constructor(readonly url: string) {
    FakeEventSource.opened.push(this)
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }
  say(type: string) {
    for (const listener of this.listeners.get(type) ?? []) listener()
  }
  /** Coupure en cours de route (le navigateur se reconnecte) ou refus définitif. */
  fail(refused: boolean) {
    this.readyState = refused ? FakeEventSource.CLOSED : 0
    this.say('error')
  }
  close() {
    this.readyState = FakeEventSource.CLOSED
  }
}

let onSignal: ReturnType<typeof vi.fn>
let onAlive: ReturnType<typeof vi.fn>
let close: () => void

beforeEach(() => {
  vi.useFakeTimers()
  FakeEventSource.opened = []
  vi.stubGlobal('EventSource', FakeEventSource)
  onSignal = vi.fn()
  onAlive = vi.fn()
  close = openSignalStream({ url: '/flux', onSignal, onAlive })
})

afterEach(() => {
  close()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('openSignalStream', () => {
  it('chaque annonce du serveur est transmise ; l’ouverture et les pings, non', () => {
    FakeEventSource.last.say('ready')
    FakeEventSource.last.say('ping')
    expect(onSignal).not.toHaveBeenCalled()

    FakeEventSource.last.say('changed')
    FakeEventSource.last.say('changed')
    expect(onSignal).toHaveBeenCalledTimes(2)
  })

  it('dit quand il vit et quand il tombe, une fois à chaque bascule', () => {
    FakeEventSource.last.say('ready')
    FakeEventSource.last.say('ping')
    FakeEventSource.last.fail(false)
    FakeEventSource.last.fail(false)

    expect(onAlive.mock.calls).toEqual([[true], [false]])
  })

  it('revenu d’une coupure, il fait relire : rien n’est rejoué par le serveur', () => {
    FakeEventSource.last.say('ready')
    FakeEventSource.last.fail(false)
    FakeEventSource.last.say('ready')

    expect(FakeEventSource.opened).toHaveLength(1)
    expect(onSignal).toHaveBeenCalledTimes(1)
  })

  it('refusé (plafond de flux, redéploiement), il réessaie de moins en moins souvent', () => {
    const delays = [STREAM_REOPEN_MS, 2 * STREAM_REOPEN_MS, 4 * STREAM_REOPEN_MS]
    for (const [i, delay] of delays.entries()) {
      FakeEventSource.last.fail(true)
      vi.advanceTimersByTime(delay - 1)
      expect(FakeEventSource.opened).toHaveLength(i + 1)
      vi.advanceTimersByTime(1)
      expect(FakeEventSource.opened).toHaveLength(i + 2)
    }
    for (let i = 0; i < 6; i += 1) {
      FakeEventSource.last.fail(true)
      vi.advanceTimersByTime(STREAM_REOPEN_MAX_MS)
    }
    expect(FakeEventSource.opened).toHaveLength(10)

    // Le serveur a répondu : le recul repart de zéro.
    FakeEventSource.last.say('ready')
    FakeEventSource.last.fail(true)
    vi.advanceTimersByTime(STREAM_REOPEN_MS)
    expect(FakeEventSource.opened).toHaveLength(11)
  })

  it('muet trop longtemps, il est tenu pour mort et rouvert', () => {
    FakeEventSource.last.say('ready')
    const zombie = FakeEventSource.last

    vi.advanceTimersByTime(STREAM_WATCHDOG_MS + 1)

    expect(zombie.readyState).toBe(FakeEventSource.CLOSED)
    expect(onAlive).toHaveBeenLastCalledWith(false)
    expect(FakeEventSource.opened).toHaveLength(2)
    FakeEventSource.last.say('ready')
    expect(onSignal).toHaveBeenCalledTimes(1)
  })

  it('fermé par l’écran, il ne rouvre plus et ne laisse aucun minuteur', () => {
    FakeEventSource.last.say('ready')
    FakeEventSource.last.fail(true)
    close()

    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(STREAM_REOPEN_MAX_MS)
    expect(FakeEventSource.opened).toHaveLength(1)
  })

  it('sans EventSource (vieux navigateur), le sondage reste seul', () => {
    vi.stubGlobal('EventSource', undefined)
    expect(() => openSignalStream({ url: '/flux', onSignal, onAlive })()).not.toThrow()
    expect(onAlive).not.toHaveBeenCalled()
  })
})

describe('serialReader', () => {
  it('une annonce pendant une lecture en relance une seule derrière', async () => {
    const releases: (() => void)[] = []
    const read = vi.fn(() => new Promise<void>((resolve) => releases.push(resolve)))
    const request = serialReader(read)

    const all = [request(), request(), request()]
    expect(read).toHaveBeenCalledTimes(1)

    releases[0]()
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    releases[1]()
    await Promise.all(all)
    expect(read).toHaveBeenCalledTimes(2)

    void request()
    expect(read).toHaveBeenCalledTimes(3)
  })
})
