import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Chez qui passer : base et session simulées, vraie route. */

const { db, currentUserMock, recentTables } = vi.hoisted(() => ({
  db: {
    user: { findMany: vi.fn() },
    userBlock: { findMany: vi.fn() },
    friendship: { findMany: vi.fn() },
    onlineRoomMember: { findMany: vi.fn() },
    onlineMatchResult: { groupBy: vi.fn() },
  },
  currentUserMock: vi.fn(),
  recentTables: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: db }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: currentUserMock }))
vi.mock('@/lib/online/match-history', () => ({ listRecentTables: recentTables }))

import { GET } from '@/app/api/online/corner/neighbours/route'
import { xpForLevel } from '@/lib/online/cosmetics'
import { listNeighbours } from './neighbours'

type Account = { id: string; lastSeenAt?: Date | null; [key: string]: unknown }
/** La base : tout compte demandé y est, sauf ceux de `gone` (suspendus, supprimés). */
function world({ gone = [], accounts = [] }: { gone?: string[]; accounts?: Account[] } = {}) {
  db.user.findMany.mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) =>
    where.id.in
      .filter((id) => !gone.includes(id))
      .map((id) => ({ id, displayName: `Compte ${id}`, onlinePreferencesJson: null, onlineXp: xpForLevel(3), lastSeenAt: null, ...accounts.find((one) => one.id === id) }))
  )
}
const friends = (...ids: string[]) => db.friendship.findMany.mockResolvedValue(ids.map((id, i) => (i % 2 ? { requesterId: 'moi', addresseeId: id } : { requesterId: id, addresseeId: 'moi' })))
const winners = (...ids: string[]) => db.onlineMatchResult.groupBy.mockResolvedValue(ids.map((userId) => ({ userId, _count: { userId: 1 } })))
const ids = (people: { userId: string }[]) => people.map(({ userId }) => userId)

beforeEach(() => {
  vi.clearAllMocks()
  world()
  db.userBlock.findMany.mockResolvedValue([])
  db.friendship.findMany.mockResolvedValue([])
  db.onlineRoomMember.findMany.mockResolvedValue([])
  db.onlineMatchResult.groupBy.mockResolvedValue([])
  recentTables.mockResolvedValue([])
})

describe('chez qui passer', () => {
  it('la table, les amis, les dernières parties, le haut du classement ; personne deux fois, ni soi', async () => {
    db.onlineRoomMember.findMany.mockResolvedValue([{ userId: 'lina' }, { userId: 'zoe' }])
    friends('zoe', 'medhi')
    recentTables.mockResolvedValue([{ partners: [{ userId: 'medhi' }, { userId: 'karim' }] }, { partners: [{ userId: 'karim' }, { userId: 'nora' }] }])
    winners('moi', 'nora', 'lina', 'tom')
    const people = await listNeighbours('moi')
    expect(ids(people.table)).toEqual(['lina', 'zoe'])
    expect(ids(people.friends)).toEqual(['medhi'])
    expect(ids(people.recent)).toEqual(['karim', 'nora'])
    expect(ids(people.top)).toEqual(['tom'])
  })

  it('ne dit que ce qui se voit : nom, niveau et tenue', async () => {
    friends('zoe')
    const { friends: [zoe] } = await listNeighbours('moi')
    expect(Object.keys(zoe).sort()).toEqual(['level', 'look', 'name', 'userId'])
    expect(zoe).toMatchObject({ userId: 'zoe', name: 'Compte zoe', level: 3 })
    expect(zoe.look.pawn.shape).toBeTruthy()
    const { select } = db.user.findMany.mock.calls[0][0]
    for (const secret of ['email', 'accountCode', 'phone']) expect(select).not.toHaveProperty(secret)
  })

  it('sans les joueurs bloqués, dans un sens ou dans l’autre, ni les comptes suspendus', async () => {
    friends('zoe', 'banni')
    winners('bloque', 'bloqueur', 'nora')
    db.userBlock.findMany.mockResolvedValue([
      { blockerId: 'moi', blockedId: 'bloque' },
      { blockerId: 'bloqueur', blockedId: 'moi' },
    ])
    world({ gone: ['banni'] })
    const people = await listNeighbours('moi')
    expect(ids(people.friends)).toEqual(['zoe'])
    expect(ids(people.top)).toEqual(['nora'])
    expect(db.user.findMany.mock.calls[0][0].where).toHaveProperty('OR')
  })

  it('les amis vus le plus récemment d’abord', async () => {
    friends('zoe', 'medhi', 'karim')
    world({ accounts: [{ id: 'medhi', lastSeenAt: new Date('2026-12-29T20:00:00Z') }, { id: 'karim', lastSeenAt: new Date('2026-12-20T20:00:00Z') }] })
    expect(ids((await listNeighbours('moi')).friends)).toEqual(['medhi', 'karim', 'zoe'])
  })

  it('huit du classement au plus, même quand les premiers sont déjà des amis', async () => {
    const champions = Array.from({ length: 20 }, (_, i) => `c${i}`)
    winners(...champions)
    friends('c0', 'c1', 'c2')
    expect(ids((await listNeighbours('moi')).top)).toEqual(champions.slice(3, 11))
    expect(db.onlineMatchResult.groupBy.mock.calls[0][0].take).toBeGreaterThanOrEqual(8)
  })
})

describe('GET /api/online/corner/neighbours', () => {
  it('sans compte → 401, sans rien lire', async () => {
    currentUserMock.mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
    expect(db.user.findMany).not.toHaveBeenCalled()
  })

  it('la liste, jamais gardée en cache ; trente lectures par minute', async () => {
    currentUserMock.mockResolvedValue({ id: 'moi' })
    const get = () => GET()
    const res = await get()
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ neighbours: { table: [], friends: [], recent: [], top: [] } })
    for (let i = 1; i < 30; i += 1) expect((await get()).status).toBe(200)
    expect((await get()).status).toBe(429)
  })
})
