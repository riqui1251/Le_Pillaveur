import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * PUT /api/online/rooms/[roomId]/team : chacun choisit SON équipe au lobby. La
 * vraie route (base en mémoire, session et bus simulés) — surtout quand toute
 * la table choisit au même instant, ou que l'hôte règle la partie en même temps.
 */

const { userMock, roomMock, dtoMock, bus } = vi.hoisted(() => ({
  userMock: vi.fn(),
  roomMock: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  dtoMock: vi.fn(),
  bus: { publishRoomChanged: vi.fn() },
}))

vi.mock('@/lib/prisma', () => ({ prisma: { onlineRoom: roomMock } }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: userMock }))
vi.mock('@/lib/online-room', () => ({ buildRoomDto: dtoMock }))
vi.mock('@/lib/online/room-bus', () => bus)

import { PUT } from './route'
import { memoryRoom } from '@/lib/online/memory-room.fixture'

const players = (count: number) => Array.from({ length: count }, (_, i) => `u${i + 1}`)

const lobby = (gameId: string, userIds: string[], settings: Record<string, unknown> = {}) => ({
  id: 'room-1',
  status: 'waiting',
  gameId,
  settingsJson: JSON.stringify({ difficulty: 'normal', ...settings }),
  members: userIds.map((userId) => ({ userId })),
})

let table: { room: ReturnType<typeof lobby>; meanwhile: (() => void) | null }
const seat = (...args: Parameters<typeof lobby>) => {
  table = memoryRoom(roomMock, lobby(...args))
}
const settings = () => JSON.parse(table.room.settingsJson) as Record<string, unknown>

const pick = (userId: string | null, team: unknown) => {
  userMock.mockResolvedValue(userId ? { id: userId } : null)
  return PUT(
    new Request('http://test/api/online/rooms/room-1/team', { method: 'PUT', body: JSON.stringify({ team }) }),
    { params: Promise.resolve({ roomId: 'room-1' }) }
  )
}

const expectRefused = async (res: Response, status: number, error: string) => {
  expect(res.status).toBe(status)
  expect((await res.json()).error).toBe(error)
}

beforeEach(() => {
  vi.resetAllMocks()
  dtoMock.mockResolvedValue({ id: 'room-1' })
})

describe('PUT /team — toute la table choisit au même instant', () => {
  it.each([
    ['mots-codes', 'mcTeams', 11, {}],
    ['tabou', 'tabouTeams', 16, {}],
    ['toucher-coule', 'tcTeams', 8, { tcMode: '4v4' }],
  ])('%s : chaque choix est retenu', async (gameId, key, count, mode) => {
    const userIds = players(count)
    const teams = Object.fromEntries(userIds.map((userId, i) => [userId, i % 2 === 0 ? 'A' : 'B']))
    seat(gameId, userIds, mode)

    const responses = await Promise.all(userIds.map((userId) => pick(userId, teams[userId])))

    expect(responses.map((res) => res.status)).toEqual(Array(count).fill(200))
    expect(settings()).toEqual({ difficulty: 'normal', ...mode, [key]: teams })
    expect(bus.publishRoomChanged).toHaveBeenCalledTimes(count)
  })

  it('la dernière place d’une équipe ne se prend pas à deux', async () => {
    seat('toucher-coule', ['u1', 'u2'], { tcMode: '1v1' })

    const responses = await Promise.all([pick('u1', 'A'), pick('u2', 'A')])

    expect(responses.map((res) => res.status)).toEqual([200, 409])
    expect((await responses[1].json()).error).toBe('team_full')
    expect(settings().tcTeams).toEqual({ u1: 'A' })
  })
})

describe('PUT /team — la table bouge pendant le choix', () => {
  it('l’hôte change un réglage : son réglage et le choix restent', async () => {
    seat('tabou', ['u1', 'u2'], { tabouTeams: { u2: 'B' } })
    table.meanwhile = () => {
      table.room.settingsJson = JSON.stringify({ ...settings(), tabouTargetScore: 25 })
    }

    const res = await pick('u1', 'A')

    expect(res.status).toBe(200)
    expect(settings()).toEqual({
      difficulty: 'normal',
      tabouTargetScore: 25,
      tabouTeams: { u1: 'A', u2: 'B' },
    })
  })

  it('la partie est lancée : refusé, les équipes du lancement ne bougent plus', async () => {
    seat('mots-codes', ['u1', 'u2'])
    const launched = table.room.settingsJson
    table.meanwhile = () => {
      table.room.status = 'briefing'
    }

    await expectRefused(await pick('u1', 'A'), 409, 'game_already_started')
    expect(table.room.settingsJson).toBe(launched)
    expect(bus.publishRoomChanged).not.toHaveBeenCalled()
  })

  it('l’hôte passe à un jeu sans équipes, aux réglages identiques : rien n’y est écrit', async () => {
    seat('mots-codes', ['u1', 'u2'])
    const reset = table.room.settingsJson
    table.meanwhile = () => {
      table.room.gameId = 'quiz'
    }

    await expectRefused(await pick('u1', 'A'), 400, 'teams_not_supported')
    expect(table.room.settingsJson).toBe(reset)
  })

  it('écriture toujours refusée : la requête rend la main au lieu de tourner sans fin', async () => {
    seat('mots-codes', ['u1', 'u2'])
    roomMock.updateMany.mockResolvedValue({ count: 0 })

    await expectRefused(await pick('u1', 'A'), 409, 'version_conflict')
    expect(bus.publishRoomChanged).not.toHaveBeenCalled()
  })
})

describe('PUT /team — refus', () => {
  it.each([
    ['pas connecté', null, 'A', {}, 401, 'auth_required'],
    ['partie en cours', 'u1', 'A', { status: 'playing' }, 409, 'game_already_started'],
    ['jeu sans équipes', 'u1', 'A', { gameId: 'quiz' }, 400, 'teams_not_supported'],
    ['pas à cette table', 'intrus', 'A', {}, 403, 'forbidden'],
    ['équipe inconnue', 'u1', 'C', {}, 400, 'invalid_team'],
  ])('%s', async (_cas, userId, team, over, status, error) => {
    seat('mots-codes', ['u1', 'u2'])
    Object.assign(table.room, over)

    await expectRefused(await pick(userId, team), status, error)
    expect(settings()).toEqual({ difficulty: 'normal' })
  })

  it('table disparue', async () => {
    roomMock.findUnique.mockResolvedValue(null)

    await expectRefused(await pick('u1', 'A'), 404, 'room_not_found')
  })
})
