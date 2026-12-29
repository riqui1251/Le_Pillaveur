import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// La vraie chaîne présence → pause → action, sur une table en mémoire. Deux
// jeux d'essai : « tour », où l'on attend tout le monde, et « manches », où la
// partie ne bute que sur le joueur au tour.
const { roomMock, publishMock, kickMock, armMock, cancelMock, adapterOf } = vi.hoisted(() => {
  type Player = { id: string; name: string; isBot?: boolean; leftAt?: number | null }
  type State = { phase: string; round: number; turn: string; dueAt: number; players: Player[] }
  const patch = (state: unknown, id: string, change: Partial<Player>) => ({
    ...(state as State),
    players: (state as State).players.map((p) => (p.id === id ? { ...p, ...change } : p)),
  })
  const adapterOf = (rounds: boolean) => ({
    parse: (json: string | null) => (json ? JSON.parse(json) : null),
    serialize: (state: unknown) => JSON.stringify(state),
    isFinished: (state: State) => state.phase === 'finished',
    currentActorId: (state: State) => state.turn,
    actionResponse: () => ({}),
    markLeft: (state: State, id: string, at: number) => patch(state, id, { leftAt: at }),
    rejoin: (state: State, id: string) => patch(state, id, { leftAt: null }),
    applyAction: (state: State, _actor: string, body: Record<string, unknown>) => {
      const next: Record<string, () => unknown> = {
        pass: () => ({ ...state, turn: body.to }),
        advance: () => ({ ...state, round: state.round + 1 }),
        finish: () => ({ ...state, phase: 'finished' }),
        'replace-left': () => state.players.reduce((s, p) => (p.leftAt ? patch(s, p.id, { isBot: true, leftAt: null }) : s), state),
      }
      const play = next[String(body.action)]
      return play ? { ok: true, state: play() } : { ok: false, error: 'invalid_action', status: 400 }
    },
    pause: {
      awaits: (state: State, id: string) => !rounds || state.turn === id,
      ...(rounds && { opensRound: (before: State, after: State) => after.round !== before.round }),
      shiftClock: (state: State, ms: number) => ({ ...state, dueAt: state.dueAt + ms }),
    },
  })
  return {
    roomMock: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    publishMock: vi.fn(),
    kickMock: vi.fn(),
    armMock: vi.fn(),
    cancelMock: vi.fn(),
    adapterOf,
  }
})
vi.mock('@/lib/prisma', () => ({
  prisma: {
    onlineRoom: roomMock,
    onlineRoomMember: {
      findUnique: async ({ where }: { where: { roomId_userId: { userId: string } } }) =>
        table.room.members.find((m) => m.userId === where.roomId_userId.userId) ?? null,
    },
    $transaction: vi.fn(),
  },
}))
vi.mock('@/lib/online/room-bus', () => ({ publishRoomChanged: publishMock }))
vi.mock('@/lib/online-room', () => ({ kickMember: kickMock }))
vi.mock('@/lib/online/room-ticker', () => ({
  armRoomTicker: vi.fn(),
  armRoomTickerForState: armMock,
  cancelRoomTicker: cancelMock,
}))
vi.mock('@/lib/online/match-results', () => ({ recordMatchResults: vi.fn() }))
vi.mock('@/lib/game-drinks-server', () => ({ recordGameDrinks: vi.fn() }))
vi.mock('@/lib/online/drink-results', () => ({ recordOnlineDrinkResults: vi.fn() }))
vi.mock('@/lib/online/game-adapters', () => ({
  getGameAdapter: (gameId: string) => adapterOf(gameId === 'manches'),
}))

import { memoryRoom, yieldTurn } from '@/lib/online/memory-room.fixture'
import { clearTablePause, gameNow, tablePauseView } from '@/lib/online/pause-registry'
import { PAUSES_PER_PLAYER, clearSeats, isSeatLost } from '@/lib/online/presence'
import { EMPTY_TABLE_MS, hearSeat, leaveSeat, reconnectIdle, watchSeat } from '@/lib/online/reconnect-pause'
import { applyRoomAction } from '@/lib/online/room-actions'

const T0 = Date.UTC(2026, 11, 28, 21, 0, 0)
const DUE = T0 + 60_000

const PLAYERS = [
  { id: 'tom', name: 'Tom' },
  { id: 'lea', name: 'Léa' },
  { id: 'zoe', name: 'Zoé' },
]

type Room = {
  id: string
  hostUserId: string
  status: string
  gameId: string
  currentTurnUserId: string | null
  gameStateJson: string
  stateVersion: number
  updatedAt: Date
  members: { userId: string; lastSeenAt: Date }[]
}
let table: ReturnType<typeof memoryRoom<Room>>

/** Une partie est en cours ; au tour de Tom. */
function deal(gameId: 'tour' | 'manches', over: Record<string, unknown> = {}) {
  table = memoryRoom<Room>(roomMock, {
    id: 'r1',
    hostUserId: 'tom',
    status: 'playing',
    gameId,
    currentTurnUserId: 'tom',
    gameStateJson: JSON.stringify({ phase: 'playing', round: 1, turn: 'tom', dueAt: DUE, players: PLAYERS, ...over }),
    stateVersion: 5,
    updatedAt: new Date(T0),
    members: PLAYERS.map((p) => ({ userId: p.id, lastSeenAt: new Date(T0) })),
  })
}

const game = () => JSON.parse(table.room.gameStateJson)
const leftAt = (id: string) => game().players.find((p: { id: string }) => p.id === id).leftAt ?? null
const paused = () => tablePauseView('r1')
const play = (body: Record<string, unknown>, actor = 'tom') => applyRoomAction('r1', actor, body)

/** Laisse la base et la file de la table finir. */
async function settle() {
  for (let i = 0; i < 12; i += 1) await yieldTurn()
  await reconnectIdle('r1')
  for (let i = 0; i < 12; i += 1) await yieldTurn()
}

/** Le temps passe, seconde par seconde. */
async function wait(ms: number) {
  for (let left = ms; left > 0; left -= 1_000) {
    vi.advanceTimersByTime(Math.min(left, 1_000))
    await settle()
  }
}

/** N'est plus membre de la table. */
const leaveTable = (userId: string) => {
  table.room.members = table.room.members.filter((m) => m.userId !== userId)
}

/** S'assoit et bat une fois. La suite est silence : coupé 12 s plus tard. */
function sit(userId: string) {
  const { token } = watchSeat('r1', userId)
  hearSeat('r1', token, 'here')
  return token
}

beforeEach(() => {
  // `setImmediate` reste vrai : c'est lui qui fait attendre la base en mémoire.
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(T0)
  vi.clearAllMocks()
  deal('tour')
})

afterEach(async () => {
  await settle()
  clearSeats()
  clearTablePause('r1')
  vi.advanceTimersByTime(60_000)
  vi.useRealTimers()
})

describe('un joueur perd la connexion', () => {
  it('la partie s’arrête 15 s, ses échéances reculent d’autant, les écrans sont prévenus', async () => {
    sit('lea')
    await wait(12_000)

    expect(paused()).toEqual({ id: expect.any(Number), names: ['Léa'], leftMs: 15_000, totalMs: 15_000, resuming: false })
    expect(game().dueAt).toBe(DUE + 15_000)
    expect(leftAt('lea')).toBeNull()
    expect(publishMock).toHaveBeenLastCalledWith('r1', { type: 'changed', stateVersion: 6 })
    // Le minuteur de service se tait lui aussi.
    expect(cancelMock).toHaveBeenCalledWith('r1')
    expect(armMock).not.toHaveBeenCalled()
  })

  it('plus aucun coup ne passe', async () => {
    sit('lea')
    await wait(12_000)
    const before = table.room.gameStateJson

    for (const [actor, action] of [['tom', 'pass'], ['tom', 'replace-left'], [null, 'advance']] as const) {
      expect(await applyRoomAction('r1', actor, { action })).toMatchObject({ status: 409, body: { error: 'game_paused' } })
    }
    expect(table.room.gameStateJson).toBe(before)
  })

  it('il revient : 3 s pour se remettre dedans, et la partie repart où elle en était', async () => {
    const token = sit('lea')
    await wait(12_000 + 5_000)
    hearSeat('r1', token, 'here')
    await settle()

    expect(paused()).toMatchObject({ names: [], leftMs: 3_000, totalMs: 8_000, resuming: true })
    expect(game().dueAt).toBe(DUE + 8_000)

    const version = table.room.stateVersion
    await wait(3_000)
    expect(paused()).toBeNull()
    expect(game()).toMatchObject({ dueAt: DUE + 8_000, turn: 'tom', round: 1 })
    expect(leftAt('lea')).toBeNull()
    // Une version neuve : elle réarme les minuteurs des téléphones et du serveur.
    expect(table.room.stateVersion).toBe(version + 1)
    expect(armMock).toHaveBeenLastCalledWith('r1', expect.objectContaining({ stateVersion: version + 1 }))
    expect((await play({ action: 'pass', to: 'zoe' })).status).toBe(200)
  })

  it('il revient à la dernière seconde : la pause ne dure pas plus longtemps que prévu', async () => {
    const token = sit('lea')
    await wait(12_000 + 14_000)
    hearSeat('r1', token, 'here')
    await settle()
    expect(paused()).toMatchObject({ leftMs: 1_000, totalMs: 15_000, resuming: true })
    await wait(1_000)
    expect(paused()).toBeNull()
    expect(game().dueAt).toBe(DUE + 15_000)
    expect(leftAt('lea')).toBeNull()
  })

  it('il ne revient pas : marqué parti à la reprise, la partie continue sans lui', async () => {
    sit('lea')
    await wait(12_000 + 15_000)

    expect(paused()).toBeNull()
    expect(leftAt('lea')).toBe(T0 + 27_000)
    // Il garde sa place : personne n'est sorti de la table.
    expect(kickMock).not.toHaveBeenCalled()
    expect((await play({ action: 'pass', to: 'zoe' })).status).toBe(200)
  })

  it('… et sa place lui est rendue dès que son téléphone retrouve le réseau', async () => {
    const token = sit('lea')
    await wait(12_000 + 60_000)
    expect(leftAt('lea')).not.toBeNull()

    hearSeat('r1', token, 'here')
    await settle()
    expect(leftAt('lea')).toBeNull()
    expect(paused()).toBeNull()
    expect(publishMock).toHaveBeenLastCalledWith('r1', { type: 'changed', stateVersion: table.room.stateVersion })
  })

  it('… sauf s’il n’est plus de la table (parti de lui-même, remplacé par un bot)', async () => {
    const token = sit('lea')
    await wait(12_000 + 60_000)
    const { stateVersion } = table.room
    leaveTable('lea')
    hearSeat('r1', token, 'here')
    await settle()
    expect(leftAt('lea')).not.toBeNull()
    expect(table.room.stateVersion).toBe(stateVersion)
  })

  it('un coup écrit au même instant n’est pas perdu : la pause se pose par-dessus', async () => {
    sit('lea')
    await wait(11_000)
    table.meanwhile = () => {
      table.room.gameStateJson = JSON.stringify({ ...game(), turn: 'zoe' })
      table.room.stateVersion += 1
    }
    await wait(1_000)
    expect(paused()).toMatchObject({ names: ['Léa'] })
    expect(game()).toMatchObject({ turn: 'zoe', dueAt: DUE + 15_000 })
  })
})

describe('plusieurs coupures', () => {
  it('chacune prolonge la pause, jamais au-delà de 30 s', async () => {
    const lea = sit('lea')
    await wait(4_000)
    const tom = sit('tom')
    await wait(4_000)
    sit('zoe')
    await wait(4_000)
    expect(paused()).toMatchObject({ names: ['Léa'], leftMs: 15_000, totalMs: 15_000 })
    await wait(4_000)
    expect(paused()).toMatchObject({ names: ['Léa', 'Tom'], leftMs: 15_000, totalMs: 19_000 })

    hearSeat('r1', lea, 'here')
    await settle()
    // Tom manque encore : pas de reprise.
    expect(paused()).toMatchObject({ names: ['Tom'], resuming: false })
    await wait(4_000)
    expect(paused()).toMatchObject({ names: ['Tom', 'Zoé'], totalMs: 23_000 })
    await wait(8_000)
    // Léa se recoupe (12 s après son retour) : la pause touche son plafond.
    expect(paused()).toMatchObject({ names: ['Tom', 'Zoé', 'Léa'], leftMs: 14_000, totalMs: 30_000 })
    expect(game().dueAt).toBe(DUE + 30_000)

    // Tom revient à temps : les deux autres sont marquées parties ensemble.
    await wait(13_000)
    hearSeat('r1', tom, 'here')
    await wait(1_000)
    expect(paused()).toBeNull()
    expect(['tom', 'lea', 'zoe'].map(leftAt)).toEqual([null, T0 + 42_000, T0 + 42_000])
  })

  it('une connexion trop capricieuse n’arrête plus la table', async () => {
    const token = sit('lea')
    for (let i = 0; i < PAUSES_PER_PLAYER; i += 1) {
      await wait(12_000)
      expect(paused(), `pause ${i + 1}`).toMatchObject({ names: ['Léa'] })
      hearSeat('r1', token, 'here')
      await wait(3_000)
      hearSeat('r1', token, 'here')
    }
    await wait(12_000)
    expect(paused()).toBeNull()
    expect(leftAt('lea')).toBe(Date.now())
    hearSeat('r1', token, 'here')
    await settle()
    expect(leftAt('lea')).toBeNull()
  })
})

describe('plus personne à table (seul contre des bots, box du salon qui redémarre)', () => {
  const solo = () => deal('tour', { players: PLAYERS.map((p) => (p.id === 'tom' ? p : { ...p, isBot: true })) })

  it('seul contre des bots : la partie l’attend, il la reprend où il l’avait laissée', async () => {
    solo()
    const tom = sit('tom')
    await wait(12_000 + 15_000)
    expect(paused()).toMatchObject({ names: ['Tom'], leftMs: 0, resuming: false })

    await wait(5 * 60_000)
    expect(leftAt('tom')).toBeNull()
    expect((await play({ action: 'advance' })).body).toMatchObject({ error: 'game_paused' })

    hearSeat('r1', tom, 'here')
    await settle()
    expect(paused()).toMatchObject({ names: [], leftMs: 3_000, totalMs: 3_000, resuming: true })
    await wait(3_000)
    expect(paused()).toBeNull()
    // Coupé à T0 + 12 s : il lui restait 48 s à jouer, il les a encore.
    expect(game()).toMatchObject({ turn: 'tom', round: 1, dueAt: Date.now() + 48_000 })
    expect(leftAt('tom')).toBeNull()
  })

  it('… autant de fois qu’il le faut : personne d’autre ne s’impatiente', async () => {
    solo()
    const tom = sit('tom')
    for (let i = 0; i <= PAUSES_PER_PLAYER; i += 1) {
      await wait(12_000 + 15_000)
      expect(paused(), `coupure ${i + 1}`).toMatchObject({ names: ['Tom'], leftMs: 0 })
      hearSeat('r1', tom, 'here')
      await settle()
      await wait(3_000)
      expect(paused()).toBeNull()
      hearSeat('r1', tom, 'here')
    }
    expect(leftAt('tom')).toBeNull()
  })

  it('toute la tablée : le premier revenu attend les autres 15 s, personne n’a perdu sa place', async () => {
    const [tom, lea] = [sit('tom'), sit('lea')]
    sit('zoe')
    await wait(12_000 + 15_000 + 4 * 60_000)
    expect(paused()).toMatchObject({ names: ['Tom', 'Léa', 'Zoé'], leftMs: 0 })
    expect(['tom', 'lea', 'zoe'].map(leftAt)).toEqual([null, null, null])

    hearSeat('r1', lea, 'here')
    await settle()
    expect(paused()).toMatchObject({ names: ['Tom', 'Zoé'], leftMs: 15_000, totalMs: 15_000, resuming: false })
    await wait(5_000)
    hearSeat('r1', lea, 'here')
    hearSeat('r1', tom, 'here')
    await settle()
    expect(paused()).toMatchObject({ names: ['Zoé'], leftMs: 10_000 })
    await wait(10_000)
    expect(paused()).toBeNull()
    expect(['tom', 'lea', 'zoe'].map(leftAt)).toEqual([null, null, Date.now()])
  })

  it('revenus au même instant : on reprend sans attendre personne', async () => {
    const tokens = PLAYERS.map((p) => sit(p.id))
    await wait(12_000 + 60_000)
    for (const token of tokens) hearSeat('r1', token, 'here')
    await settle()
    expect(paused()).toMatchObject({ names: [], leftMs: 3_000, resuming: true })
  })

  it('un joueur que la pause n’attendait pas réveille la table aussi', async () => {
    deal('tour', { players: PLAYERS.map((p) => (p.id === 'zoe' ? { ...p, leftAt: T0 } : p)) })
    sit('tom')
    sit('lea')
    await wait(12_000 + 15_000)
    expect(paused()).toMatchObject({ names: ['Tom', 'Léa'], leftMs: 0 })
    sit('zoe')
    await settle()
    expect(paused()).toMatchObject({ names: ['Tom', 'Léa'], leftMs: 15_000 })
    expect(leftAt('zoe')).toBeNull()
  })

  it('jeu à manches : arrêté tout de suite, il n’y a plus personne pour finir la manche', async () => {
    // Au tour d'un bot : la manche ne dépend d'aucun des trois.
    deal('manches', { turn: 'bot-1' })
    sit('lea')
    await wait(4_000)
    sit('tom')
    sit('zoe')
    await wait(8_000)
    expect(paused()).toBeNull()
    await wait(4_000)
    expect(paused()).toMatchObject({ names: ['Léa', 'Tom', 'Zoé'], leftMs: 15_000 })
  })

  it('abandonnée 10 min : la pause s’efface, la partie reste telle quelle pour un retour tardif', async () => {
    solo()
    const tom = sit('tom')
    await wait(12_000 + 15_000)
    const { gameStateJson, stateVersion } = table.room
    await wait(EMPTY_TABLE_MS)
    expect(paused()).toBeNull()
    expect(table.room).toMatchObject({ gameStateJson, stateVersion })

    hearSeat('r1', tom, 'here')
    expect((await play({ action: 'pass', to: 'zoe' })).status).toBe(200)
  })

  it('les absents s’en vont d’eux-mêmes : plus personne à attendre', async () => {
    sit('tom')
    sit('lea')
    sit('zoe')
    await wait(12_000 + 15_000)
    leaveSeat('r1', 'lea')
    leaveSeat('r1', 'zoe')
    await settle()
    expect(paused()).toMatchObject({ names: ['Tom'], leftMs: 0 })
    publishMock.mockClear()
    leaveSeat('r1', 'tom')
    await settle()
    expect(paused()).toBeNull()
    // Une TV encore allumée range le carton.
    expect(publishMock).toHaveBeenCalledWith('r1', { type: 'changed', stateVersion: undefined })
  })

  it('la base tombe à la fin de la pause : la table n’est pas bloquée pour autant', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    sit('lea')
    await wait(12_000)
    expect(paused()).not.toBeNull()
    const read = roomMock.findUnique.getMockImplementation()
    roomMock.findUnique.mockRejectedValue(new Error('base injoignable'))
    await wait(15_000)
    expect(paused()).toBeNull()
    roomMock.findUnique.mockImplementation(read!)
    vi.mocked(console.error).mockRestore()
  })
})

describe('ce qui n’est pas une coupure', () => {
  it('quitter la table pendant la pause : les autres repartent sans attendre', async () => {
    sit('lea')
    await wait(12_000)
    // La route de départ l'a marquée « partie », à l'heure de la reprise.
    expect(gameNow('r1')).toBe(T0 + 27_000)
    leaveSeat('r1', 'lea')
    await settle()
    expect(paused()).toMatchObject({ names: [], resuming: true, leftMs: 3_000 })
  })

  it('partie finie, salon, joueur déjà parti ou remplacé : rien à mettre en pause', async () => {
    const nothing = async () => {
      sit('lea')
      await wait(13_000)
      expect(paused()).toBeNull()
      expect(table.room.stateVersion).toBe(5)
      clearSeats()
    }
    deal('tour', { phase: 'finished' })
    await nothing()
    deal('tour')
    table.room.status = 'waiting'
    await nothing()
    // Plus membre : une page oubliée bat encore pour elle.
    deal('tour', { players: [PLAYERS[0], { ...PLAYERS[1], leftAt: T0 }] })
    leaveTable('lea')
    await nothing()
    deal('tour', { players: [PLAYERS[0], { ...PLAYERS[1], isBot: true }] })
    await nothing()
  })

  it('relance en train de se distribuer (version −1) : personne n’y touche', async () => {
    table.room.stateVersion = -1
    sit('lea')
    await wait(13_000)
    expect(paused()).toBeNull()
    expect(roomMock.updateMany).not.toHaveBeenCalled()
  })

  it('le serveur s’était figé : tout le monde est encore là', async () => {
    sit('lea')
    vi.setSystemTime(T0 + 90_000)
    await wait(2_000)
    expect(isSeatLost('r1', 'lea')).toBe(false)
    expect(paused()).toBeNull()
  })
})

describe('jeu à manches', () => {
  beforeEach(() => deal('manches'))

  it('la manche en cours va à son terme ; la suivante attend, puis s’ouvre toute seule', async () => {
    sit('lea')
    await wait(12_000)
    expect(paused()).toBeNull()
    // Les autres jouent encore.
    expect((await play({ action: 'pass', to: 'zoe' })).status).toBe(200)

    const { stateVersion } = table.room
    const next = await play({ action: 'advance', expectedVersion: stateVersion }, 'zoe')
    expect(next).toMatchObject({ status: 409, body: { error: 'game_paused' } })
    expect(game().round).toBe(1)
    expect(paused()).toMatchObject({ names: ['Léa'], leftMs: 15_000 })

    // Zoé a pu fermer l'onglet entre-temps : l'échéance est rejouée par le service.
    table.room.members = []
    await wait(15_000)
    expect(paused()).toBeNull()
    expect(game().round).toBe(2)
    expect(leftAt('lea')).toBe(T0 + 27_000)
  })

  it('revenu pendant le bilan : la manche s’ouvre sans pause', async () => {
    const token = sit('lea')
    await wait(12_000)
    hearSeat('r1', token, 'here')
    expect((await play({ action: 'advance' })).status).toBe(200)
    expect(game().round).toBe(2)
    expect(paused()).toBeNull()
  })

  it('deux téléphones ouvrent la manche ensemble : une seule pause, une seule manche', async () => {
    sit('lea')
    await wait(12_000)
    const results = await Promise.all([play({ action: 'advance' }), play({ action: 'advance' }, 'zoe')])
    expect(results.map((r) => r.status)).toEqual([409, 409])
    expect(paused()).toMatchObject({ names: ['Léa'], leftMs: 15_000 })
    await wait(15_000)
    expect(game().round).toBe(2)
  })

  it('la main passe à un joueur coupé : là, on l’attend', async () => {
    sit('lea')
    await wait(12_000)
    await play({ action: 'pass', to: 'lea' })
    await settle()
    expect(paused()).toMatchObject({ names: ['Léa'] })
  })

  it('un absent déjà marqué « parti » n’arrête pas les manches suivantes', async () => {
    sit('lea')
    await wait(12_000)
    await play({ action: 'advance' })
    await wait(15_000)
    expect(leftAt('lea')).not.toBeNull()
    expect((await play({ action: 'advance' })).status).toBe(200)
    expect(game().round).toBe(3)
  })

  it('la fin de partie ne se fait pas attendre', async () => {
    sit('lea')
    await wait(12_000)
    expect((await play({ action: 'finish', round: 2 })).status).toBe(200)
  })
})

describe('remplacé par un bot', () => {
  it('sort de la table, l’hôte en dernier', async () => {
    deal('tour', { players: PLAYERS.map((p) => (p.id === 'zoe' ? p : { ...p, leftAt: T0 })) })
    expect((await play({ action: 'replace-left' }, 'zoe')).status).toBe(200)
    expect(kickMock.mock.calls).toEqual([
      ['r1', 'tom', 'lea', 'replaced_by_bot'],
      ['r1', 'tom', 'tom', 'replaced_by_bot'],
    ])
  })

  it('parti de lui-même : il n’est déjà plus membre, personne à sortir', async () => {
    deal('tour', { players: PLAYERS.map((p) => (p.id === 'lea' ? { ...p, leftAt: T0 } : p)) })
    table.room.members = table.room.members.filter((m) => m.userId !== 'lea')
    await play({ action: 'replace-left' })
    expect(kickMock).not.toHaveBeenCalled()
  })
})
