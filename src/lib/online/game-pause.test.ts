import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Les VRAIS lanceurs, sur une base qui ne garde que l'état écrit : chaque jeu
// part comme en production.
const { written } = vi.hoisted(() => ({ written: { json: null as string | null } }))
vi.mock('@/lib/prisma', () => {
  const nothing = async () => null
  return {
    prisma: {
      onlineRoom: {
        findUnique: nothing,
        update: async ({ data }: { data: { gameStateJson?: string } }) => {
          if (data.gameStateJson) written.json = data.gameStateJson
        },
      },
      onlineGameHistory: { upsert: nothing },
      user: { findUnique: nothing },
    },
  }
})
vi.mock('@/lib/online/room-ticker', () => ({ armRoomTicker: vi.fn(), cancelRoomTicker: vi.fn() }))
vi.mock('@/lib/online/game-sessions', () => ({ recordGameSessionStart: vi.fn() }))

import { launchOnlineRoom } from '@/lib/online-room-launch'
import { GAME_ADAPTERS } from '@/lib/online/game-adapters'
import { SERVICE_ACTOR_ID } from '@/lib/online/room-actions'

/**
 * Chaque jeu en ligne encaisse une pause. Le test fait avancer de vraies
 * parties et regarde CHAQUE horodatage de leur état : une échéance ajoutée un
 * jour à un moteur, et oubliée dans `shiftClock`, tombe ici plutôt que chez des
 * joueurs dont le chrono finit pendant qu'ils attendent.
 */

const T0 = Date.UTC(2026, 11, 28, 21, 0, 0)
const DAY = 24 * 60 * 60_000

type Moment = { state: unknown; now: number }
type Player = { id: string; name?: string; isBot?: boolean; leftAt?: number | null }
const playersOf = (state: unknown) => (state as { players: Player[] }).players

async function launch(gameId: string): Promise<unknown> {
  const adapter = GAME_ADAPTERS[gameId]
  const humans = adapter.botsFillable ? 2 : adapter.minPlayers
  const settings = { botsCount: Math.max(1, adapter.minPlayers - humans) }
  await launchOnlineRoom('r1', {
    id: 'r1',
    gameId,
    hostUserId: 'u1',
    settingsJson: JSON.stringify(settings),
    members: Array.from({ length: humans }, (_, i) => ({ userId: `u${i + 1}`, user: { displayName: `Joueur ${i + 1}` } })),
  })
  return adapter.parse(written.json)
}

/** La partie telle qu'elle avance seule : coups des bots et fins de phase. */
async function play(gameId: string, steps = 120): Promise<Moment[]> {
  const adapter = GAME_ADAPTERS[gameId]
  let state = await launch(gameId)
  let now = T0
  let skipBot = false
  const seen: Moment[] = [{ state, now }]
  for (let step = 0; step < steps; step += 1) {
    const tick = adapter.serviceTick?.(state, now, { skipBot, rand: () => 0.5 })
    if (!tick) break
    now = Math.max(now, tick.dueAt) + 1
    vi.setSystemTime(now)
    const result = adapter.applyAction(state, SERVICE_ACTOR_ID, tick.body)
    if (!result.ok) {
      if (skipBot || tick.body.action !== 'bot') break
      skipBot = true
      continue
    }
    skipBot = false
    state = adapter.parse(adapter.serialize(result.state))
    if (adapter.isFinished(state)) break
    seen.push({ state, now })
  }
  return seen
}

/** Toutes les feuilles de l'état, par chemin. */
function leaves(value: unknown, path = ''): [string, unknown][] {
  if (value === null || typeof value !== 'object') return [[path, value]]
  return Object.entries(value).flatMap(([key, child]) => leaves(child, `${path}.${key}`))
}

const isDate = (value: unknown): value is number => typeof value === 'number' && Math.abs(value - T0) < DAY

/** Heure de l'écriture, relue par les téléphones pour caler leur horloge : La Rafale seule. */
const WRITTEN_AT = '.at'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T0)
})
afterEach(() => vi.useRealTimers())

/** Chaque date de l'état recule de 15 s, et rien d'autre ne bouge. */
function expectShifted(gameId: string, state: unknown, now: number) {
  const before = leaves(state)
  const after = new Map(leaves(GAME_ADAPTERS[gameId].pause.shiftClock(state, 15_000, now + 5)))
  expect(after.size).toBe(before.length)
  for (const [path, value] of before) {
    let expected = value
    if (isDate(value) && !path.endsWith('.leftAt')) expected = path === WRITTEN_AT ? now + 5 : value + 15_000
    expect(after.get(path), path).toBe(expected)
  }
}

describe.each(Object.keys(GAME_ADAPTERS))('%s', (gameId) => {
  const { serviceTick, pause, markLeft, rejoin } = GAME_ADAPTERS[gameId]

  it('repousse toutes ses échéances, et rien d’autre', async () => {
    for (const { state, now } of await play(gameId)) {
      expectShifted(gameId, state, now)
      expectShifted(gameId, markLeft(state, 'u1', now) ?? state, now)
    }
  })

  it('reprend où elle en était : même prochain rendez-vous, plus tard', async () => {
    if (!serviceTick) return
    const rand = () => 0.5
    for (const { state, now } of await play(gameId)) {
      const planned = serviceTick(state, now, { rand })
      const paused = pause.shiftClock(state, 15_000, now)
      const resumed = pause.shiftClock(paused, -4_000, now)
      const expected = planned && { ...planned, dueAt: planned.dueAt + 11_000 }
      expect(serviceTick(resumed, now + 11_000, { rand })).toEqual(expected)
    }
  })

  it('note le départ d’un joueur, et l’efface à son retour : sa place l’attend', async () => {
    const leftAt = (state: unknown) => playersOf(state).find((p) => p.id === 'u1')?.leftAt ?? null
    for (const { state, now } of await play(gameId)) {
      const left = markLeft(state, 'u1', now)
      expect(leftAt(left)).toBe(now)
      expect(leftAt(rejoin(left, 'u1'))).toBeNull()
    }
  })

  it('nomme ses joueurs : la table doit pouvoir dire qui elle attend', async () => {
    const humans = playersOf(await launch(gameId)).filter((p) => !p.isBot)
    expect(humans.map((p) => [p.id, p.name])).toEqual(humans.map((_, i) => [`u${i + 1}`, `Joueur ${i + 1}`]))
  })
})

describe('échéances que seul un coup de joueur fait naître', () => {
  const now = T0
  it.each([
    ['petit-buveur', { pending: { kind: 'coinflip', deadlineAt: now + 9_000 } }],
    ['menteur', { phase: 'reveal', revealAt: now - 1_000 }],
    [
      'espion',
      {
        phase: 'accusation',
        activeAccusation: { accuserId: 'u1', targetId: 'u2', votes: {}, endsAt: now + 9_000 },
        speech: [{ kind: 'ask', from: 'u1', to: 'u2', at: now - 2_000 }],
      },
    ],
  ])('%s', async (gameId, moment) => {
    expectShifted(gameId, { ...(await launch(gameId) as object), ...moment }, now)
  })
})

/** Jeux à manches, et la phase par laquelle chacune s'ouvre. */
const ROUNDS: Record<string, string> = {
  quiz: 'question',
  'petit-bac': 'write',
  'vue-de-nez': 'answering',
  'telephone-dessine': 'contributing',
  rafale: 'round',
  bluff: 'submit',
  dilemmes: 'vote',
  'sans-filtre': 'submit',
  tabou: 'describing',
  'patate-chaude': 'ready',
  crobard: 'choosing',
}

describe('quand la table attend', () => {
  it('les autres jeux s’arrêtent tout de suite, quel que soit le tour', async () => {
    const immediate = Object.keys(GAME_ADAPTERS).filter((id) => !GAME_ADAPTERS[id].pause.opensRound)
    expect(Object.keys(GAME_ADAPTERS).filter((id) => !immediate.includes(id)).sort()).toEqual(Object.keys(ROUNDS).sort())
    for (const gameId of immediate) {
      const state = await launch(gameId)
      for (const { id, isBot } of playersOf(state)) {
        if (!isBot) expect(GAME_ADAPTERS[gameId].pause.awaits(state, id), `${gameId} ${id}`).toBe(true)
      }
    }
  })

  it.each(Object.entries(ROUNDS))('%s : avant chaque « %s », et jamais en pleine manche', async (gameId, phase) => {
    const { pause } = GAME_ADAPTERS[gameId]
    const seen = await play(gameId)
    const phaseOf = (moment: Moment) => (moment.state as { phase: string }).phase
    const opened = seen.slice(1).filter((moment, i) => pause.opensRound?.(seen[i].state, moment.state))
    expect(opened.length).toBeGreaterThan(0)
    expect(new Set(opened.map(phaseOf))).toEqual(new Set([phase]))

    // En manche, la table ne tient qu'à un joueur au plus (dessinateur, meneur…).
    for (const { state } of opened) {
      expect(playersOf(state).filter((p) => pause.awaits(state, p.id)).length).toBeLessThanOrEqual(1)
    }
  })

  it('La Rafale : la patate qui passe de main en main ne rouvre pas la manche', () => {
    const { opensRound } = GAME_ADAPTERS.rafale.pause
    const at = (phase: string, phaseSeq: number) => ({ phase, phaseSeq })
    expect(opensRound?.(at('round', 4), at('round', 5))).toBe(false)
    expect(opensRound?.(at('reveal', 5), at('round', 6))).toBe(true)
  })

  it('un éliminé, ou une main déjà vidée, ne retient plus personne', async () => {
    const without = (state: unknown, change: object) => ({
      ...(state as object),
      players: playersOf(state).map((p) => (p.id === 'u1' ? { ...p, ...change } : p)),
    })
    const { menteur, imposteur, president } = GAME_ADAPTERS
    expect(menteur.pause.awaits(without(await launch('menteur'), { dice: [] }), 'u1')).toBe(false)
    expect(imposteur.pause.awaits(without(await launch('imposteur'), { eliminated: true }), 'u1')).toBe(false)

    const dealt = (await play('president', 3)).map((m) => m.state).find((s) => (s as { phase: string }).phase === 'playing')
    const emptied = without(dealt, { hand: [] })
    expect(president.pause.awaits(emptied, 'u1')).toBe(false)
    expect(president.pause.awaits(emptied, 'u2')).toBe(true)
  })
})
