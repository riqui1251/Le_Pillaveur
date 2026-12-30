import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepCorner, takeKeptCorner } from './useFreshCorner'

const KEY = 'lp-corner-reopen'
let store: Map<string, string>

beforeEach(() => {
  store = new Map()
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('le coin retenu pendant un rechargement', () => {
  it('se rouvre à la même rubrique, une seule fois', () => {
    expect(keepCorner({ section: 'succes' })).toBe(true)
    expect(takeKeptCorner()).toEqual({ section: 'succes' })
    expect(takeKeptCorner()).toBeNull()
  })

  it('ouvert sans rubrique, il se rouvre aussi', () => {
    keepCorner({})
    expect(takeKeptCorner()).toEqual({})
  })

  it('ne se rouvre pas une minute plus tard', () => {
    vi.useFakeTimers()
    keepCorner({})
    vi.advanceTimersByTime(60_000)
    expect(takeKeptCorner()).toBeNull()
    expect(store.size).toBe(0)
  })

  it('rien de retenu, ou illisible : la page s’ouvre comme d’habitude', () => {
    expect(takeKeptCorner()).toBeNull()
    for (const text of ['', 'oups', 'null', '{}', '{"at":1}', '[]']) {
      store.set(KEY, text)
      expect(takeKeptCorner(), text).toBeNull()
    }
  })

  it('stockage refusé par le navigateur : le dit, sans planter', () => {
    const refuse = () => {
      throw new Error('SecurityError')
    }
    vi.stubGlobal('window', { sessionStorage: { getItem: refuse, setItem: refuse, removeItem: refuse } })
    expect(keepCorner({})).toBe(false)
    expect(takeKeptCorner()).toBeNull()
  })
})
