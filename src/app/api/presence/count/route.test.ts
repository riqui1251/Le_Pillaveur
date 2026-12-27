import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * /api/presence/count — la vraie route, le vrai compte et le vrai moteur des
 * tables simulées ; seule la base est simulée. Le compteur public additionne
 * les vrais joueurs et ceux des tables simulées ; éteintes, il redevient le
 * vrai compte, au joueur près.
 */

const { db } = vi.hoisted(() => ({
  db: { settingFind: vi.fn(), users: vi.fn(), browsers: vi.fn() },
}))

vi.mock('@/lib/game-catalog-server', () => ({ getStaffHiddenGameIds: vi.fn(async () => []) }))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    siteSetting: { findUnique: db.settingFind },
    user: { findMany: db.users },
    sitePresence: { findMany: db.browsers },
  },
}))

import { GET } from './route'
import { forgetAmbientSetting, readAmbientSnapshot } from '@/lib/online/ambient-server'
import { forgetOnlinePlayersCount, readOnlinePlayersCount } from '@/lib/presence-count-server'
import { onlineSince } from '@/lib/presence'

/** Mardi 17 novembre 2026, 5 h à Paris. */
const NOW = Date.parse('2026-11-17T04:00:00Z')

const stored = (value: string | null) => db.settingFind.mockResolvedValue(value === null ? null : { key: 'ambient.level', value })
const count = async () => (await (await GET()).json()).count as number

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  forgetAmbientSetting()
  forgetOnlinePlayersCount()
  stored('off')
  db.users.mockResolvedValue([{ id: 'u1' }, { id: 'u2' }])
  db.browsers.mockResolvedValue([{ userId: null }, { userId: 'u1' }, { userId: 'parti' }])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('vrais joueurs', () => {
  it('comptes en ligne + navigateurs dont le compte ne l’est pas, sur la fenêtre « en ligne »', async () => {
    expect(await readOnlinePlayersCount(NOW)).toBe(4)

    const cutoff = onlineSince(NOW)
    expect(db.users).toHaveBeenCalledWith({ where: { lastSeenAt: { gte: cutoff } }, select: { id: true } })
    expect(db.browsers).toHaveBeenCalledWith({ where: { lastSeen: { gte: cutoff } }, select: { userId: true } })
  })

  it('compté une fois par quart de minute', async () => {
    await readOnlinePlayersCount(NOW)
    db.users.mockResolvedValue([])
    db.browsers.mockResolvedValue([])

    expect(await readOnlinePlayersCount(NOW + 14_999)).toBe(4)
    expect(db.users).toHaveBeenCalledTimes(1)
    expect(await readOnlinePlayersCount(NOW + 15_000)).toBe(0)
  })

  it('base en panne : le dernier compte connu, et zéro si l’on n’a jamais compté', async () => {
    db.users.mockRejectedValue(new Error('locked'))
    expect(await readOnlinePlayersCount(NOW)).toBe(0)

    forgetOnlinePlayersCount()
    db.users.mockResolvedValue([{ id: 'u1' }])
    db.browsers.mockResolvedValue([])
    expect(await readOnlinePlayersCount(NOW)).toBe(1)
    db.users.mockRejectedValue(new Error('locked'))
    expect(await readOnlinePlayersCount(NOW + 20_000)).toBe(1)
  })
})

describe('GET /api/presence/count', () => {
  it('tables simulées éteintes : le vrai compte, tel quel', async () => {
    expect(await count()).toBe(4)
  })

  it('tables simulées allumées : le vrai compte plus leurs joueurs', async () => {
    stored('calm')
    const simulated = (await readAmbientSnapshot(NOW)).players
    expect(simulated).toBeGreaterThanOrEqual(2)

    expect(await count()).toBe(4 + simulated)
  })

  it('personne de vrai : le compteur ne tombe pas à zéro', async () => {
    stored(null)
    db.users.mockResolvedValue([])
    db.browsers.mockResolvedValue([])

    expect(await count()).toBeGreaterThanOrEqual(2)
  })

  it('niveau animé : plus de monde que le niveau discret', async () => {
    stored('calm')
    const calm = await count()

    forgetAmbientSetting()
    stored('lively')
    expect(await count()).toBeGreaterThan(calm)
  })

  it('base en panne : zéro, sans erreur', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db.settingFind.mockRejectedValue(new Error('locked'))
    db.users.mockRejectedValue(new Error('locked'))

    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ count: 0 })
  })
})
