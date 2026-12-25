import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * POST /api/online/rooms/[roomId]/briefing-ack. La vraie route (base, session,
 * lancement et bus simulés) : des validations simultanées toutes retenues, et
 * la garde d'effectif — un départ pendant le briefing qui laisse trop peu de
 * joueurs renvoie la table au lobby au lieu de lancer la partie.
 */

const { userMock, roomMock, dtoMock, launchMock, resetMock, bus } = vi.hoisted(() => ({
  userMock: vi.fn(),
  roomMock: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  dtoMock: vi.fn(),
  launchMock: vi.fn(),
  resetMock: vi.fn(),
  bus: { publishRoomChanged: vi.fn() },
}))

vi.mock('@/lib/prisma', () => ({ prisma: { onlineRoom: roomMock } }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: userMock }))
vi.mock('@/lib/online-room', () => ({ buildRoomDto: dtoMock }))
vi.mock('@/lib/online-room-launch', () => ({
  launchOnlineRoom: launchMock,
  resetRoomToWaitingLobby: resetMock,
}))
vi.mock('@/lib/online/room-bus', () => bus)

import { POST } from './route'
import { getGameAdapter } from '@/lib/online/game-adapters'
import { BRIEFING_TIMEOUT_MS } from '@/lib/online/briefing'
import { memoryRoom } from '@/lib/online/memory-room.fixture'

/** Salle en briefing ; `acks` : qui a déjà validé le tuto. */
const briefingRoom = (
  gameId: string,
  userIds: string[],
  acks: string[] = [],
  settings: Record<string, unknown> | null = null
) => ({
  id: 'room-1',
  status: 'briefing',
  gameId,
  hostUserId: userIds[0],
  settingsJson: settings ? JSON.stringify(settings) : null,
  gameStateJson: null,
  stateVersion: 0,
  briefingJson: JSON.stringify({ startedAt: Date.now(), acks }),
  members: userIds.map((userId) => ({ userId, user: { displayName: userId } })),
})

type Room = ReturnType<typeof briefingRoom>
let table: { room: Room; meanwhile: (() => void) | null }

/** Installe la table en base (en mémoire) : chaque écriture y est relue par la suivante. */
const seat = (...args: Parameters<typeof briefingRoom>) => {
  table = memoryRoom(roomMock, briefingRoom(...args))
}

/** Changements de statut écrits en base, hors inscription de l'ack. */
const statusWrites = () =>
  roomMock.updateMany.mock.calls.map(([args]) => args).filter((args) => 'status' in args.data)

const BACK_TO_LOBBY = {
  where: { id: 'room-1', status: 'briefing' },
  data: { status: 'waiting', briefingJson: null },
}

const expectBackToLobby = (res: Response) => {
  expect(res.status).toBe(200)
  expect(statusWrites()).toEqual([BACK_TO_LOBBY])
  expect(resetMock).toHaveBeenCalledWith('room-1')
  expect(bus.publishRoomChanged).toHaveBeenCalledWith('room-1', { type: 'lobby' })
  expect(launchMock).not.toHaveBeenCalled()
}

const expectLaunched = (res: Response, gameId: string) => {
  expect(res.status).toBe(200)
  expect(roomMock.updateMany).toHaveBeenCalledWith({
    where: { id: 'room-1', status: 'briefing' },
    data: { status: 'playing', briefingJson: null },
  })
  expect(launchMock).toHaveBeenCalledWith('room-1', expect.objectContaining({ gameId }))
  expect(resetMock).not.toHaveBeenCalled()
}

const ack = (userId: string, body: { timeout?: boolean } = {}) => {
  userMock.mockResolvedValue({ id: userId })
  return POST(
    new Request('http://test/api/online/rooms/room-1/briefing-ack', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ roomId: 'room-1' }) }
  )
}

const startedAgo = (ms: number) => {
  const briefing = JSON.parse(table.room.briefingJson) as { acks: string[] }
  table.room.briefingJson = JSON.stringify({ ...briefing, startedAt: Date.now() - ms })
}

beforeEach(() => {
  vi.resetAllMocks()
  dtoMock.mockResolvedValue({ id: 'room-1' })
})

describe('POST /briefing-ack — Patate Chaude, sans bots', () => {
  it('seul à la table : retour au lobby, aucune partie lancée', async () => {
    seat('patate-chaude', ['u1'])

    const res = await ack('u1')

    expect(res.status).toBe(200)
    expect(statusWrites()).toEqual([BACK_TO_LOBBY])
    expect(resetMock).toHaveBeenCalledWith('room-1')
    expect(bus.publishRoomChanged).toHaveBeenCalledWith('room-1', { type: 'lobby' })
    expect(launchMock).not.toHaveBeenCalled()
  })

  it('un ack concurrent qui perd la réclamation ne remet rien à zéro', async () => {
    seat('patate-chaude', ['u1'])
    const write = roomMock.updateMany.getMockImplementation()!
    roomMock.updateMany.mockImplementation(async (args) => ('status' in args.data ? { count: 0 } : write(args)))

    const res = await ack('u1')

    expect(res.status).toBe(200)
    expect(roomMock.updateMany).toHaveBeenCalledWith({
      where: { id: 'room-1', status: 'briefing' },
      data: { status: 'waiting', briefingJson: null },
    })
    expect(resetMock).not.toHaveBeenCalled()
    expect(bus.publishRoomChanged).not.toHaveBeenCalledWith('room-1', { type: 'lobby' })
    expect(launchMock).not.toHaveBeenCalled()
  })

  it('à deux, le dernier ack lance la partie', async () => {
    seat('patate-chaude', ['u1', 'u2'], ['u2'])

    await ack('u1')

    expect(roomMock.updateMany).toHaveBeenCalledWith({
      where: { id: 'room-1', status: 'briefing' },
      data: { status: 'playing', briefingJson: null },
    })
    expect(launchMock).toHaveBeenCalledWith('room-1', expect.objectContaining({ gameId: 'patate-chaude' }))
    expect(resetMock).not.toHaveBeenCalled()
  })

  it('ne touche pas aux jeux complétés par des bots : seul, on lance quand même', async () => {
    // Lancé à 2 sans bot, l'autre est parti pendant le briefing : le lanceur ajoute un bot d'office.
    seat('chiffre-piege', ['u1'])

    await ack('u1')

    expect(launchMock).toHaveBeenCalledWith('room-1', expect.objectContaining({ gameId: 'chiffre-piege' }))
    expect(resetMock).not.toHaveBeenCalled()
  })
})

describe('POST /briefing-ack — effectif revérifié avant le lancement', () => {
  it('Téléphone Dessiné lancé à 3, un parti pendant le briefing : retour au lobby', async () => {
    seat('telephone-dessine', ['u1', 'u2'], ['u2'])
    expectBackToLobby(await ack('u1'))
  })

  it('Téléphone Dessiné à 3 au complet : lance', async () => {
    seat('telephone-dessine', ['u1', 'u2', 'u3'], ['u2', 'u3'])
    expectLaunched(await ack('u1'), 'telephone-dessine')
  })

  it('Petit Bac lancé à 2, un parti : retour au lobby', async () => {
    seat('petit-bac', ['u1'])
    expectBackToLobby(await ack('u1'))
  })

  it('Petit Bac à 2 au complet : lance', async () => {
    seat('petit-bac', ['u1', 'u2'], ['u2'])
    expectLaunched(await ack('u1'), 'petit-bac')
  })

  it('Mots Codés lancé à 4, un parti : retour au lobby', async () => {
    seat('mots-codes', ['u1', 'u2', 'u3'], ['u2', 'u3'])
    expectBackToLobby(await ack('u1'))
  })

  it('Mots Codés à 4 au complet : lance', async () => {
    seat('mots-codes', ['u1', 'u2', 'u3', 'u4'], ['u2', 'u3', 'u4'])
    expectLaunched(await ack('u1'), 'mots-codes')
  })

  it('jeu à bots repassé sous le minimum : la décision revient au lanceur', async () => {
    const min = getGameAdapter('imposteur')!.minPlayers
    // Lancé pile au minimum avec 2 humains, l'un d'eux part pendant le briefing.
    seat('imposteur', ['u1'], [], { botsCount: min - 2 })
    expectLaunched(await ack('u1'), 'imposteur')
  })

  it('jeu à bots repassé sous le minimum, lanceur qui lève : retour au lobby', async () => {
    const min = getGameAdapter('imposteur')!.minPlayers
    seat('imposteur', ['u1'], [], { botsCount: min - 2 })
    launchMock.mockRejectedValue(new Error('NOT_ENOUGH_PLAYERS'))

    const res = await ack('u1')

    expect(res.status).toBe(200)
    expect(roomMock.updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'waiting' }) })
    )
    expect(resetMock).toHaveBeenCalledWith('room-1')
    expect(bus.publishRoomChanged).toHaveBeenCalledWith('room-1', { type: 'lobby' })
  })

  it('jeu à bots au minimum, personne parti : lance', async () => {
    const min = getGameAdapter('imposteur')!.minPlayers
    seat('imposteur', ['u1', 'u2'], ['u2'], { botsCount: min - 2 })
    expectLaunched(await ack('u1'), 'imposteur')
  })

  it('échéance passée : la même garde s’applique', async () => {
    seat('telephone-dessine', ['u1', 'u2'])
    startedAgo(BRIEFING_TIMEOUT_MS)
    expectBackToLobby(await ack('u1', { timeout: true }))
  })
})

describe('POST /briefing-ack — échéance', () => {
  it('passée : la partie démarre sans attendre qui lit encore', async () => {
    seat('quiz', ['u1', 'u2', 'u3'], ['u2'])
    startedAgo(BRIEFING_TIMEOUT_MS)
    expectLaunched(await ack('u1', { timeout: true }), 'quiz')
  })

  it('annoncée trop tôt par un client : la table attend, et ce n’est pas une validation', async () => {
    seat('quiz', ['u1', 'u2'], ['u2'])
    startedAgo(BRIEFING_TIMEOUT_MS / 2)

    await ack('u1', { timeout: true })

    expect(roomMock.updateMany).not.toHaveBeenCalled()
    expect(launchMock).not.toHaveBeenCalled()
  })
})

describe('POST /briefing-ack — lanceur qui lève', () => {
  it('la salle revient au lobby au lieu de rester « playing » sans état, réponse 200', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    seat('telephone-dessine', ['u1', 'u2', 'u3'], ['u2', 'u3'])
    launchMock.mockRejectedValue(new Error('NOT_ENOUGH_PLAYERS'))

    const res = await ack('u1')

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ room: { id: 'room-1' } })
    expect(statusWrites()).toHaveLength(2)
    expect(roomMock.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'room-1', status: 'playing', stateVersion: 0 },
      data: { status: 'waiting', gameStateJson: null, stateVersion: 0, currentTurnUserId: null },
    })
    expect(resetMock).toHaveBeenCalledWith('room-1')
    expect(bus.publishRoomChanged).toHaveBeenCalledWith('room-1', { type: 'lobby' })
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('état déjà écrit avant l’exception : la partie est gardée, pas de remise à zéro', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    seat('telephone-dessine', ['u1', 'u2', 'u3'], ['u2', 'u3'])
    launchMock.mockImplementation(async () => {
      table.room.stateVersion = 1
      throw new Error('après écriture')
    })

    const res = await ack('u1')

    expect(res.status).toBe(200)
    expect(resetMock).not.toHaveBeenCalled()
    expect(bus.publishRoomChanged).toHaveBeenCalledWith('room-1', { type: 'changed' })
    expect(bus.publishRoomChanged).not.toHaveBeenCalledWith('room-1', { type: 'lobby' })
    errorSpy.mockRestore()
  })
})

describe('POST /briefing-ack — validations simultanées', () => {
  const TABLE = Array.from({ length: 12 }, (_, i) => `u${i + 1}`)
  const recordedAcks = () => (JSON.parse(table.room.briefingJson) as { acks: string[] }).acks

  it('onze joueurs sur douze au même instant : onze validations retenues, la table attend le dernier', async () => {
    seat('quiz', TABLE)

    const responses = await Promise.all(TABLE.slice(1).map((userId) => ack(userId)))

    expect(responses.map((res) => res.status)).toEqual(Array(11).fill(200))
    expect([...recordedAcks()].sort()).toEqual(TABLE.slice(1).sort())
    expect(table.room.status).toBe('briefing')
    expect(launchMock).not.toHaveBeenCalled()
  })

  it('les douze au même instant : la partie démarre, une seule fois', async () => {
    seat('quiz', TABLE)

    await Promise.all(TABLE.map((userId) => ack(userId)))

    expect(table.room.status).toBe('playing')
    expect(launchMock).toHaveBeenCalledTimes(1)
  })

  it('le même joueur sur deux onglets ne compte qu’une fois', async () => {
    seat('quiz', TABLE)

    await Promise.all([ack('u1'), ack('u1'), ack('u2')])

    expect([...recordedAcks()].sort()).toEqual(['u1', 'u2'])
  })

  it('partie lancée par un autre entre la lecture et l’écriture : rien n’est réécrit ni relancé', async () => {
    seat('quiz', ['u1', 'u2'])
    table.meanwhile = () => Object.assign(table.room, { status: 'playing', briefingJson: null })

    const res = await ack('u1')

    expect(res.status).toBe(200)
    expect(table.room).toMatchObject({ status: 'playing', briefingJson: null })
    expect(launchMock).not.toHaveBeenCalled()
  })

  it('le dernier à lire part pendant que les deux autres valident : la partie démarre sans lui', async () => {
    seat('quiz', ['u1', 'u2', 'u3'])
    table.meanwhile = () => {
      table.room.members = table.room.members.filter((m) => m.userId !== 'u3')
    }

    await Promise.all([ack('u1'), ack('u2')])

    expect(table.room.status).toBe('playing')
    expect(launchMock).toHaveBeenCalledTimes(1)
    const [, launched] = launchMock.mock.calls[0] as [string, Room]
    expect(launched.members.map((m) => m.userId)).toEqual(['u1', 'u2'])
  })

  it('écriture toujours refusée : la requête rend la salle au lieu de tourner sans fin', async () => {
    seat('quiz', ['u1', 'u2', 'u3'])
    roomMock.updateMany.mockResolvedValue({ count: 0 })

    const res = await ack('u1')

    expect(res.status).toBe(200)
    expect(roomMock.updateMany).toHaveBeenCalledTimes(3)
    expect(launchMock).not.toHaveBeenCalled()
  })
})
