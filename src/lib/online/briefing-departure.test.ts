import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Départ pendant le tuto : quand il ne manquait plus que le partant, personne
 * d'autre ne validera — c'est son départ qui doit démarrer la partie, sans quoi
 * la table attend la fin des 90 s. Vraies routes (sortie, « J'ai compris ») et
 * vrai changement de table sur une même base en mémoire ; lancement et bus simulés.
 */

const { userMock, roomMock, memberMock, launchMock, resetMock, bus } = vi.hoisted(() => ({
  userMock: vi.fn(),
  roomMock: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn() },
  memberMock: { findMany: vi.fn(), findFirst: vi.fn(), deleteMany: vi.fn(), count: vi.fn() },
  launchMock: vi.fn(),
  resetMock: vi.fn(),
  bus: { publishRoomChanged: vi.fn() },
}))

vi.mock('@/lib/prisma', () => ({ prisma: { onlineRoom: roomMock, onlineRoomMember: memberMock } }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: userMock }))
vi.mock('@/lib/online-room', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/online-room')>()),
  buildRoomDto: vi.fn(async () => ({ id: 'room-1' })),
}))
vi.mock('@/lib/online-room-launch', () => ({
  launchOnlineRoom: launchMock,
  resetRoomToWaitingLobby: resetMock,
  settleRematch: vi.fn(async () => false),
}))
vi.mock('@/lib/online/room-bus', () => bus)
vi.mock('@/lib/online/room-ticker', () => ({ armRoomTicker: vi.fn() }))
vi.mock('@/lib/online/game-sessions', () => ({
  closeGameSession: vi.fn(),
  closeGameSessionsOfPurgedRooms: vi.fn(),
}))

import { DELETE } from '@/app/api/online/rooms/[roomId]/route'
import { POST as POST_ACK } from '@/app/api/online/rooms/[roomId]/briefing-ack/route'
import { leaveOtherRooms } from '@/lib/online-room'
import { memoryRoom, yieldTurn } from '@/lib/online/memory-room.fixture'
import { buildPetitBuveurEngineState, serializeEngineState } from '@/lib/petit-buveur/server-adapter'

const briefingRoom = (gameId: string, userIds: string[], acks: string[]) => ({
  id: 'room-1',
  status: 'briefing',
  gameId,
  hostUserId: userIds[0],
  settingsJson: null,
  gameStateJson: null as string | null,
  stateVersion: 0,
  updatedAt: new Date(),
  briefingJson: JSON.stringify({ startedAt: Date.now(), acks }),
  members: userIds.map((userId) => ({ userId, user: { displayName: userId } })),
})

type Room = ReturnType<typeof briefingRoom>
let table: { room: Room }

const seat = (gameId: string, userIds: string[], acks: string[]) => {
  table = memoryRoom(roomMock, briefingRoom(gameId, userIds, acks))
  roomMock.delete.mockResolvedValue({})
  memberMock.deleteMany.mockImplementation(async ({ where }: { where: { userId: string } }) => {
    await yieldTurn()
    const seated = table.room.members.length
    table.room.members = table.room.members.filter((m) => m.userId !== where.userId)
    return { count: seated - table.room.members.length }
  })
  memberMock.count.mockImplementation(async () => {
    await yieldTurn()
    return table.room.members.length
  })
  memberMock.findFirst.mockImplementation(async () => {
    await yieldTurn()
    return table.room.members[0] ?? null
  })
  memberMock.findMany.mockImplementation(async () => {
    await yieldTurn()
    return [{ room: structuredClone(table.room) }]
  })
}

const params = { params: Promise.resolve({ roomId: 'room-1' }) }
const ack = (userId: string) => {
  userMock.mockResolvedValue({ id: userId })
  return POST_ACK(new Request('http://test/briefing-ack', { method: 'POST', body: '{}' }), params)
}
const leave = async (userId: string) => {
  userMock.mockResolvedValue({ id: userId })
  const res = await DELETE(new Request('http://test/room-1', { method: 'DELETE' }), params)
  expect(res.status).toBe(200)
}
const later = async (turns: number, run: () => Promise<unknown>) => {
  for (let turn = 0; turn < turns; turn += 1) await yieldTurn()
  await run()
}

/** Joueurs de chaque partie lancée, dans l'ordre des lancements. */
const launchedRosters = () =>
  launchMock.mock.calls.map(([, room]) => (room as Room).members.map((m) => m.userId))
const events = () => bus.publishRoomChanged.mock.calls.map(([, event]) => event)

beforeEach(() => {
  vi.resetAllMocks()
})

describe.each([
  ['quitte la table', leave],
  ['part ouvrir une autre table', (userId: string) => leaveOtherRooms(userId, 'autre')],
])('le dernier à lire le tuto %s', (_way, depart) => {
  it('la partie démarre aussitôt avec ceux qui restent, un seul événement', async () => {
    seat('quiz', ['u1', 'u2', 'u3'], ['u1', 'u2'])

    await depart('u3')

    expect(table.room.status).toBe('playing')
    expect(launchedRosters()).toEqual([['u1', 'u2']])
    expect(events()).toEqual([{ type: 'changed' }])
  })

  it('c’était l’hôte : la partie démarre sous le nouvel hôte', async () => {
    seat('quiz', ['u1', 'u2', 'u3'], ['u2', 'u3'])

    await depart('u1')

    expect(launchedRosters()).toEqual([['u2', 'u3']])
    expect(launchMock).toHaveBeenCalledWith('room-1', expect.objectContaining({ hostUserId: 'u2' }))
  })

  it('un autre lit encore : la table l’attend', async () => {
    seat('quiz', ['u1', 'u2', 'u3'], ['u1'])

    await depart('u3')

    expect(table.room.status).toBe('briefing')
    expect(launchMock).not.toHaveBeenCalled()
    expect(events()).toEqual([{ type: 'lobby' }])
  })

  it('trop peu de joueurs pour ce jeu : retour au lobby, qui affiche la règle', async () => {
    seat('telephone-dessine', ['u1', 'u2', 'u3'], ['u1', 'u2'])

    await depart('u3')

    expect(table.room).toMatchObject({ status: 'waiting', briefingJson: null })
    expect(resetMock).toHaveBeenCalledWith('room-1')
    expect(launchMock).not.toHaveBeenCalled()
    expect(events()).toEqual([{ type: 'lobby' }])
  })
})

describe('départs et validations qui se croisent, quel que soit le décalage', () => {
  const OFFSETS = Array.from({ length: 25 }, (_, i) => i - 12)

  it('la dernière validation et le départ du dernier lecteur : une seule partie, sans lui', async () => {
    for (const offset of OFFSETS) {
      launchMock.mockClear()
      seat('quiz', ['u1', 'u2', 'u3'], ['u1'])

      await Promise.all([
        later(Math.max(0, offset), () => ack('u2')),
        later(Math.max(0, -offset), () => leave('u3')),
      ])

      expect(table.room.status, `décalage ${offset}`).toBe('playing')
      expect(launchedRosters(), `décalage ${offset}`).toEqual([['u1', 'u2']])
    }
  })

  it('les deux derniers lecteurs partent ensemble : une seule partie, sans eux', async () => {
    for (const offset of OFFSETS) {
      launchMock.mockClear()
      seat('quiz', ['u1', 'u2', 'u3', 'u4'], ['u1', 'u2'])

      await Promise.all([
        later(Math.max(0, offset), () => leave('u3')),
        later(Math.max(0, -offset), () => leaveOtherRooms('u4', 'autre')),
      ])

      expect(launchedRosters(), `décalage ${offset}`).toEqual([['u1', 'u2']])
    }
  })

  it('un joueur qui avait validé part au même instant : il ne reste pas assis dans la partie', async () => {
    launchMock.mockImplementation(async (_roomId: string, room: Room) => {
      for (let turn = 0; turn < 5; turn += 1) await yieldTurn()
      const members = room.members.map((m) => ({ userId: m.userId, displayName: m.user.displayName }))
      const state = buildPetitBuveurEngineState(members, 'normal', 1)
      Object.assign(table.room, { gameStateJson: serializeEngineState(state), stateVersion: 1 })
    })

    for (const offset of OFFSETS) {
      launchMock.mockClear()
      seat('petit-buveur', ['u1', 'u2', 'u3', 'u4'], ['u1', 'u2', 'u3'])

      await Promise.all([
        later(Math.max(0, offset), () => leave('u3')),
        later(Math.max(0, -offset), () => leave('u4')),
      ])

      const { players } = JSON.parse(table.room.gameStateJson ?? '{}') as {
        players: { id: string; leftAt?: number | null }[]
      }
      const playing = players.filter((p) => !p.leftAt).map((p) => p.id)
      expect(playing, `décalage ${offset}`).toEqual(['u1', 'u2'])
    }
  })

  it('la table se vide d’un coup : jamais de partie sans joueur', async () => {
    for (const offset of OFFSETS) {
      launchMock.mockClear()
      seat('quiz', ['u1', 'u2'], ['u1'])

      await Promise.all([
        later(Math.max(0, offset), () => leave('u1')),
        later(Math.max(0, -offset), () => leave('u2')),
      ])

      expect(launchedRosters(), `décalage ${offset}`).not.toContainEqual([])
    }
  })
})
