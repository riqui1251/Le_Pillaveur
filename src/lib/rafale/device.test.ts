import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dropPendingRafale, holdPendingRafale, keepDeviceBest, PENDING_LIFE_MS, readDeviceBest, readPendingRafale, type PendingRafale } from './device'

class FakeStorage {
  private data = new Map<string, string>()
  full = false
  getItem(key: string) {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.full) throw new Error('QuotaExceededError')
    this.data.set(key, value)
  }
  removeItem(key: string) {
    this.data.delete(key)
  }
}

const WEEK = '2026-12-17'
const rounds = (points: number) => [points, 0, 0, 0, 0, 0, 0, 0]
const run = (points: number, extra: Partial<PendingRafale> = {}): PendingRafale => ({
  week: WEEK,
  points,
  rounds: rounds(points),
  measures: [{ id: 'rien', touched: false }],
  token: `jeton-${points}`,
  startedAt: 1_000,
  ...extra,
})

let local: FakeStorage
let session: FakeStorage

beforeEach(() => {
  local = new FakeStorage()
  session = new FakeStorage()
  vi.stubGlobal('window', { localStorage: local, sessionStorage: session })
  vi.stubGlobal('localStorage', local)
})
afterEach(() => vi.unstubAllGlobals())

describe('meilleur score de l’appareil', () => {
  it('garde le meilleur de la semaine, avec le détail de ses manches', () => {
    expect(readDeviceBest(WEEK)).toBeNull()
    expect(keepDeviceBest({ week: WEEK, points: 60, rounds: rounds(60) })).toEqual({ best: 60, improved: true })
    expect(keepDeviceBest({ week: WEEK, points: 40, rounds: rounds(40) })).toEqual({ best: 60, improved: false })
    expect(keepDeviceBest({ week: WEEK, points: 60, rounds: rounds(60) })).toEqual({ best: 60, improved: false })
    expect(readDeviceBest(WEEK)).toEqual({ week: WEEK, points: 60, rounds: rounds(60) })
  })

  it('repart de zéro à la série suivante', () => {
    keepDeviceBest({ week: WEEK, points: 60, rounds: rounds(60) })
    expect(readDeviceBest('2026-12-24')).toBeNull()
    expect(keepDeviceBest({ week: '2026-12-24', points: 10, rounds: rounds(10) })).toEqual({ best: 10, improved: true })
  })

  it('ignore un contenu abîmé et survit à un stockage plein', () => {
    for (const bad of ['', 'x', '[]', '{"week":"2026-12-17"}', `{"week":"${WEEK}","points":900,"rounds":[]}`, `{"week":"${WEEK}","points":5,"rounds":[1,2]}`]) {
      local.setItem('lp-rafale-solo', bad)
      expect(readDeviceBest(WEEK), bad).toBeNull()
    }
    local.full = true
    expect(keepDeviceBest({ week: WEEK, points: 60, rounds: rounds(60) })).toEqual({ best: 60, improved: true })
  })
})

describe('série qui attend un pseudo', () => {
  it('survit au rechargement de la page, puis s’efface une fois classée', () => {
    expect(holdPendingRafale(run(50), 2_000)).toEqual(run(50))
    expect(readPendingRafale(2_000)).toEqual(run(50))
    dropPendingRafale('un-autre-jeton')
    expect(readPendingRafale(2_000)).toEqual(run(50))
    dropPendingRafale('jeton-50')
    expect(readPendingRafale(2_000)).toBeNull()
  })

  it('garde la meilleure des deux dans la même semaine, la dernière si la semaine a changé', () => {
    holdPendingRafale(run(50), 2_000)
    expect(holdPendingRafale(run(30), 2_000).points).toBe(50)
    expect(holdPendingRafale(run(80), 2_000).points).toBe(80)
    expect(holdPendingRafale(run(10, { week: '2026-12-24' }), 2_000).points).toBe(10)
    expect(readPendingRafale(2_000)?.points).toBe(10)
  })

  it('oublie une série trop vieille pour le serveur, ou datée du futur', () => {
    holdPendingRafale(run(50), 2_000)
    expect(readPendingRafale(1_000 + PENDING_LIFE_MS)).not.toBeNull()
    expect(readPendingRafale(1_001 + PENDING_LIFE_MS)).toBeNull()
    expect(readPendingRafale(999)).toBeNull()
  })

  it('rend la série même quand le stockage la refuse', () => {
    session.full = true
    expect(holdPendingRafale(run(50), 2_000)).toEqual(run(50))
    expect(readPendingRafale(2_000)).toBeNull()
  })
})

it('ne lit rien côté serveur', () => {
  vi.unstubAllGlobals()
  expect(readDeviceBest(WEEK)).toBeNull()
  expect(readPendingRafale(0)).toBeNull()
})
