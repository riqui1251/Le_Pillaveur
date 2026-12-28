import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Côté serveur des tables simulées — le vrai module et le vrai catalogue ;
 * seuls la base (SiteSetting) et la liste des jeux cachés sont simulés.
 */

const { findUniqueMock, upsertMock, hiddenMock } = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
  upsertMock: vi.fn(),
  hiddenMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: { siteSetting: { findUnique: findUniqueMock, upsert: upsertMock } },
}))
vi.mock('@/lib/game-catalog-server', () => ({ getStaffHiddenGameIds: hiddenMock }))

import {
  AMBIENT_SETTING_KEY,
  AMBIENT_SETTING_TTL_MS,
  ambientGamePool,
  forgetAmbientSetting,
  getAmbientSetting,
  isAmbientSetting,
  parseAmbientSetting,
  readAmbientSnapshot,
  setAmbientSetting,
} from './ambient-server'
import { GAMES } from '@/lib/games'

/** Samedi 21 novembre 2026, 22 h à Paris. */
const NOW = Date.parse('2026-11-21T21:00:00Z')

const stored = (value: string | null) => findUniqueMock.mockResolvedValue(value === null ? null : { key: AMBIENT_SETTING_KEY, value })

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  forgetAmbientSetting()
  stored(null)
  upsertMock.mockResolvedValue(undefined)
  hiddenMock.mockResolvedValue([])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('réglage', () => {
  it('jamais réglé : discret', async () => {
    expect(await getAmbientSetting()).toBe('calm')
    expect(findUniqueMock).toHaveBeenCalledWith({ where: { key: 'ambient.level' } })
  })

  it.each(['off', 'calm', 'lively'] as const)('valeur stockée « %s » : rendue telle quelle', async (value) => {
    stored(value)
    expect(await getAmbientSetting()).toBe(value)
  })

  it('valeur stockée inconnue : le défaut, pas une erreur', async () => {
    stored('beaucoup')
    expect(await getAmbientSetting()).toBe('calm')
    expect(parseAmbientSetting('')).toBe('calm')
    expect(parseAmbientSetting(undefined)).toBe('calm')
  })

  it('isAmbientSetting ne laisse passer que les trois niveaux', () => {
    for (const value of ['off', 'calm', 'lively']) expect(isAmbientSetting(value)).toBe(true)
    for (const value of ['on', 'OFF', '', 1, null, undefined, {}, ['off']]) expect(isAmbientSetting(value)).toBe(false)
  })

  it('lu une fois par demi-minute, pas à chaque sondage', async () => {
    await getAmbientSetting()
    await getAmbientSetting()
    vi.setSystemTime(NOW + AMBIENT_SETTING_TTL_MS - 1)
    await getAmbientSetting()
    expect(findUniqueMock).toHaveBeenCalledTimes(1)

    vi.setSystemTime(NOW + AMBIENT_SETTING_TTL_MS)
    stored('lively')
    expect(await getAmbientSetting()).toBe('lively')
    expect(findUniqueMock).toHaveBeenCalledTimes(2)
  })

  it('des lectures simultanées partagent une seule requête', async () => {
    const all = await Promise.all([getAmbientSetting(), getAmbientSetting(), getAmbientSetting()])

    expect(all).toEqual(['calm', 'calm', 'calm'])
    expect(findUniqueMock).toHaveBeenCalledTimes(1)
  })

  it('base illisible sans rien de connu : éteint, et pas relue avant la demi-minute', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    findUniqueMock.mockRejectedValue(new Error('database is locked'))

    expect(await getAmbientSetting()).toBe('off')
    expect(await getAmbientSetting()).toBe('off')
    expect(findUniqueMock).toHaveBeenCalledTimes(1)

    vi.setSystemTime(NOW + AMBIENT_SETTING_TTL_MS)
    stored('calm')
    expect(await getAmbientSetting()).toBe('calm')
  })

  it('base illisible après un réglage connu : le dernier connu', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stored('lively')
    await getAmbientSetting()

    vi.setSystemTime(NOW + AMBIENT_SETTING_TTL_MS)
    findUniqueMock.mockRejectedValue(new Error('database is locked'))
    expect(await getAmbientSetting()).toBe('lively')
  })

  it('setAmbientSetting écrit, et le nouveau niveau vaut tout de suite sans relire la base', async () => {
    await getAmbientSetting()
    findUniqueMock.mockClear()

    await setAmbientSetting('off')

    expect(upsertMock).toHaveBeenCalledWith({
      where: { key: 'ambient.level' },
      create: { key: 'ambient.level', value: 'off' },
      update: { value: 'off' },
    })
    expect(await getAmbientSetting()).toBe('off')
    expect(findUniqueMock).not.toHaveBeenCalled()
  })

  it('écriture en échec : l’erreur remonte et le niveau en mémoire ne bouge pas', async () => {
    stored('lively')
    await getAmbientSetting()
    upsertMock.mockRejectedValue(new Error('disk full'))

    await expect(setAmbientSetting('off')).rejects.toThrow('disk full')
    expect(await getAmbientSetting()).toBe('lively')
  })
})

describe('ambientGamePool', () => {
  const playable = GAMES.filter((game) => game.onlineReady && !game.hidden && !game.ownMode)

  it('les jeux qu’on peut ouvrir en ligne, et eux seuls', () => {
    const pool = ambientGamePool([])

    expect(pool.map((game) => game.id)).toEqual(playable.map((game) => game.id))
    expect(pool.length).toBeGreaterThan(5)
    for (const game of GAMES.filter((g) => !g.onlineReady || g.hidden || g.ownMode)) {
      expect(pool.map((g) => g.id)).not.toContain(game.id)
    }
  })

  it('un jeu caché par l’équipe n’y est plus', () => {
    const [first, second] = playable

    const ids = ambientGamePool([first.id]).map((game) => game.id)
    expect(ids).not.toContain(first.id)
    expect(ids).toContain(second.id)
  })

  it('des bornes d’effectif cohérentes pour chaque jeu', () => {
    for (const game of ambientGamePool([])) {
      expect(game.minPlayers).toBeGreaterThanOrEqual(1)
      expect(game.maxPlayers).toBeGreaterThanOrEqual(Math.max(2, game.minPlayers))
    }
  })
})

describe('readAmbientSnapshot', () => {
  it('discret par défaut : au moins une partie en cours, et des joueurs au compteur', async () => {
    const snapshot = await readAmbientSnapshot(NOW)

    expect(snapshot.setting).toBe('calm')
    expect(snapshot.liveGames.length).toBeGreaterThanOrEqual(1)
    expect(snapshot.recentLaunches.length).toBeGreaterThanOrEqual(1)
    expect(snapshot.players).toBeGreaterThanOrEqual(
      snapshot.liveGames.reduce((sum, game) => sum + game.playerCount, 0)
    )
  })

  it('éteint : rien du tout, et le catalogue n’est même pas lu', async () => {
    stored('off')

    expect(await readAmbientSnapshot(NOW)).toEqual({ setting: 'off', liveGames: [], recentLaunches: [], players: 0 })
    expect(hiddenMock).not.toHaveBeenCalled()
  })

  it('même instant : même réponse, d’un appel à l’autre', async () => {
    expect(await readAmbientSnapshot(NOW)).toEqual(await readAmbientSnapshot(NOW))
  })

  it('sans instant donné : l’horloge du serveur', async () => {
    expect(await readAmbientSnapshot()).toEqual(await readAmbientSnapshot(NOW))
  })

  it('animé : plus de tables que discret au même instant', async () => {
    const calm = await readAmbientSnapshot(NOW)
    await setAmbientSetting('lively')
    const lively = await readAmbientSnapshot(NOW)

    expect(lively.setting).toBe('lively')
    expect(lively.liveGames.length).toBeGreaterThan(calm.liveGames.length)
    expect(lively.players).toBeGreaterThan(calm.players)
  })

  it('ne montre jamais un jeu caché par l’équipe', async () => {
    const pool = ambientGamePool([])
    const kept = pool[0].id
    hiddenMock.mockResolvedValue(pool.slice(1).map((game) => game.id))

    const snapshot = await readAmbientSnapshot(NOW)

    expect(snapshot.liveGames.length).toBeGreaterThanOrEqual(1)
    for (const game of snapshot.liveGames) expect(game.gameId).toBe(kept)
    for (const launch of snapshot.recentLaunches) expect(launch.gameId).toBe(kept)
  })

  it('tous les jeux en ligne cachés : rien à montrer', async () => {
    hiddenMock.mockResolvedValue(ambientGamePool([]).map((game) => game.id))

    expect(await readAmbientSnapshot(NOW)).toEqual({ setting: 'calm', liveGames: [], recentLaunches: [], players: 0 })
  })

  it('catalogue illisible : rien, mais pas d’erreur', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    hiddenMock.mockRejectedValue(new Error('database is locked'))

    expect(await readAmbientSnapshot(NOW)).toEqual({ setting: 'calm', liveGames: [], recentLaunches: [], players: 0 })
  })

  it('réglage illisible et jamais lu : éteint', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    findUniqueMock.mockRejectedValue(new Error('database is locked'))

    expect(await readAmbientSnapshot(NOW)).toEqual({ setting: 'off', liveGames: [], recentLaunches: [], players: 0 })
  })
})
