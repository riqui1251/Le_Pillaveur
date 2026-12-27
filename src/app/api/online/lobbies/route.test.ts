import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * /api/online/lobbies — la vraie route, le vrai cache et le vrai moteur des
 * tables simulées ; session, lecture des salles et journal des lancements
 * simulés. Les tables ouvertes ne sont JAMAIS simulées : on ne s'y assoit pas.
 */

const { userMock, overviewMock, launchesMock, settingFind } = vi.hoisted(() => ({
  userMock: vi.fn(),
  overviewMock: vi.fn(),
  launchesMock: vi.fn(),
  settingFind: vi.fn(),
}))

vi.mock('@/lib/auth-server', () => ({ getCurrentUser: userMock }))
vi.mock('@/lib/online-room', () => ({ buildLobbyOverview: overviewMock }))
vi.mock('@/lib/online/game-sessions', () => ({ RECENT_LAUNCHES_MAX: 10, listRecentLaunches: launchesMock }))
vi.mock('@/lib/game-catalog-server', () => ({ getStaffHiddenGameIds: vi.fn(async () => []) }))
vi.mock('@/lib/prisma', () => ({ prisma: { siteSetting: { findUnique: settingFind } } }))

import { GET } from './route'
import { forgetAmbientSetting } from '@/lib/online/ambient-server'
import { invalidateLobbiesCache } from '@/lib/online/lobbies-cache'

/** Mardi 17 novembre 2026, 5 h à Paris. */
const NOW = Date.parse('2026-11-17T04:00:00Z')

const LOBBY = {
  id: 'room-ouverte',
  gameId: 'quiz',
  hostName: 'Camille',
  memberCount: 2,
  members: [
    { name: 'Camille', isReady: true },
    { name: 'Sacha', isReady: false },
  ],
}
const REAL_LIVE = { id: 'room-en-jeu', gameId: 'president', isPrivate: false, playerCount: 4, openedAgoMinutes: 12 }
const REAL_PRIVATE = { id: 'private-1', gameId: 'quiz', isPrivate: true, playerCount: 3, openedAgoMinutes: 50 }
const REAL_LAUNCH = { id: 'session-1', gameId: 'president', isPrivate: false, playerCount: 4, startedAgoMinutes: 11 }

const stored = (value: string | null) => settingFind.mockResolvedValue(value === null ? null : { key: 'ambient.level', value })

type Body = {
  lobbies: (typeof LOBBY)[]
  liveGames: (typeof REAL_LIVE)[]
  liveGamesTotal: number
  recentLaunches: { id: string; gameId: string; isPrivate: boolean; playerCount: number | null; startedAgoMinutes: number }[]
}
const read = async () => (await (await GET()).json()) as Body

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  forgetAmbientSetting()
  invalidateLobbiesCache()
  userMock.mockResolvedValue({ id: 'u1', role: 'user' })
  overviewMock.mockResolvedValue({ lobbies: [LOBBY], liveGames: [REAL_LIVE, REAL_PRIVATE], liveGamesTotal: 2 })
  launchesMock.mockResolvedValue([REAL_LAUNCH])
  stored(null)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('GET /api/online/lobbies', () => {
  it('sans session : 401, rien n’est lu', async () => {
    userMock.mockResolvedValue(null)

    const res = await GET()

    expect(res.status).toBe(401)
    expect((await res.json()).error).toBe('auth_required')
    expect(overviewMock).not.toHaveBeenCalled()
  })

  it('tables simulées éteintes : la réponse réelle, telle quelle', async () => {
    stored('off')

    expect(await read()).toEqual({
      lobbies: [LOBBY],
      liveGames: [REAL_LIVE, REAL_PRIVATE],
      liveGamesTotal: 2,
      recentLaunches: [REAL_LAUNCH],
    })
  })

  it('les tables ouvertes restent les vraies, à l’identique', async () => {
    const body = await read()

    expect(body.lobbies).toEqual([LOBBY])
    expect(Object.keys(body)).toEqual(['lobbies', 'liveGames', 'liveGamesTotal', 'recentLaunches'])
  })

  it('allumées : les parties simulées s’ajoutent aux vraies, total compris', async () => {
    const body = await read()

    expect(body.liveGamesTotal).toBeGreaterThanOrEqual(3)
    expect(body.liveGamesTotal).toBe(body.liveGames.length)
    expect(body.liveGames).toContainEqual(REAL_LIVE)
    expect(body.liveGames.filter((game) => game.gameId === 'quiz' && game.playerCount === 3 && game.isPrivate)).toHaveLength(1)
    const ages = body.liveGames.map((game) => game.openedAgoMinutes)
    expect(ages).toEqual([...ages].sort((a, b) => a - b))
  })

  it('allumées : aucune clé en double, les tables fermées gardent une clé opaque', async () => {
    const body = await read()
    const ids = body.liveGames.map((game) => game.id)

    expect(new Set(ids).size).toBe(ids.length)
    for (const game of body.liveGames) {
      if (game.isPrivate) expect(game.id).toMatch(/^private-\d+$/)
    }
  })

  it('personne de vrai : le guichet montre quand même une partie en cours et des lancements', async () => {
    overviewMock.mockResolvedValue({ lobbies: [], liveGames: [], liveGamesTotal: 0 })
    launchesMock.mockResolvedValue([])

    const body = await read()

    expect(body.lobbies).toEqual([])
    expect(body.liveGamesTotal).toBeGreaterThanOrEqual(1)
    expect(body.recentLaunches.length).toBeGreaterThanOrEqual(1)
  })

  it('derniers lancements : dix au plus, le plus frais en tête, le vrai compris s’il est assez récent', async () => {
    const body = await read()
    const ages = body.recentLaunches.map((launch) => launch.startedAgoMinutes)

    expect(body.recentLaunches.length).toBeLessThanOrEqual(10)
    expect(ages).toEqual([...ages].sort((a, b) => a - b))
    expect(body.recentLaunches).toContainEqual(REAL_LAUNCH)
    for (const launch of body.recentLaunches) {
      if (launch.isPrivate) expect(launch.playerCount).toBeNull()
    }
  })

  it('servie du cache pendant trois secondes, relue ensuite', async () => {
    await read()
    await read()
    expect(overviewMock).toHaveBeenCalledTimes(1)

    vi.setSystemTime(NOW + 3_000)
    await read()
    expect(overviewMock).toHaveBeenCalledTimes(2)
  })
})
