import { describe, expect, it } from 'vitest'
import { phaseKey } from '@/lib/online/phase-clock'
import { rafaleMatchOutcomes } from './match-outcomes'
import { isMiniPlan, miniIdle } from './mini'
import { perfectMini } from './mini/perfect.fixture'
import {
  RAFALE_BLAST_MS,
  RAFALE_LEAD_MS,
  RAFALE_POST_MS,
  RAFALE_READY_MS,
  RAFALE_RELAY_POST_MS,
  RAFALE_REVEAL_MS,
  rafaleRankingBefore,
  rafaleScoreBefore,
} from './online-view'
import { relayLeftMs, relayTravelMs } from './relay'
import { RAFALE_ROUNDS, drawTableRound, rafalePlayMs, type RafaleRoundId, type RafaleTablePlan, type RafaleTableRoundId } from './rounds'
import {
  applyRafaleRoomAction,
  buildRafaleOnlineState,
  convertRafalePlayerToBot,
  markRafalePlayerLeft,
  parseRafaleOnlineState,
  rafaleClientViewJson,
  rafaleRanking,
  rafaleSpectatorViewJson,
  rejoinRafalePlayer,
  serializeRafaleOnlineState,
  toRafaleClientView,
  type RafaleOnlineState,
  type RafaleRoomActionInput,
} from './server-adapter'
import type { RafaleMeasure } from './solo'
import { rafaleBriefMs } from './timing'

const T0 = 1_700_000_000_000
const members = (...ids: string[]) => ids.map((id) => ({ userId: id, user: { displayName: `Joueur ${id}` } }))

function ok(state: RafaleOnlineState, userId: string, input: RafaleRoomActionInput, now = state.at + 10): RafaleOnlineState {
  const result = applyRafaleRoomAction(state, userId, input, now)
  if (!result.ok) throw new Error(`refus inattendu : ${result.error}`)
  return result.state
}

function error(state: RafaleOnlineState, userId: string, input: RafaleRoomActionInput, now = state.at + 10): string {
  const result = applyRafaleRoomAction(state, userId, input, now)
  if (result.ok) throw new Error('l’action aurait dû être refusée')
  return result.error
}

/** L'échéance de la phase est passée : un arbitre, ou le serveur, fait avancer. */
const advance = (state: RafaleOnlineState) =>
  ok(state, '__service__', { type: 'advance', phaseKey: phaseKey(state) }, state.phaseEndsAt!)

/** Partie amenée au début d'une manche précise. */
function roundOf(id: RafaleRoundId, ids: string[], botsCount = 0): RafaleOnlineState {
  const built = buildRafaleOnlineState(members(...ids), { seed: 'soirée', botsCount, now: T0 })
  return advance({ ...built, order: [id, ...built.order.filter((other) => other !== id)].slice(0, RAFALE_ROUNDS) })
}

const planOf = (state: RafaleOnlineState): RafaleTablePlan =>
  drawTableRound(state.order[state.index] as RafaleTableRoundId, state.index, state.seed)

/** La meilleure mesure possible, ou la pire. */
function measureFor(plan: RafaleTablePlan, good: boolean): RafaleMeasure {
  if (isMiniPlan(plan)) return good ? perfectMini(plan) : miniIdle(plan)
  switch (plan.id) {
    case 'degaine':
    case 'trois':
      return { id: plan.id, rt: good ? 150 : null }
    case 'pile':
      return { id: 'pile', at: good ? plan.seconds * 1000 : null }
    case 'ballon':
      return good ? { id: 'ballon', pumps: plan.limit - 1, popped: false } : { id: 'ballon', pumps: plan.limit, popped: true }
    case 'hilo':
      return { id: 'hilo', up: plan.next.rank > plan.card.rank === good }
    case 'rien':
      return { id: 'rien', touched: !good }
    case 'compte':
      return { id: 'compte', taps: good ? plan.glasses.length : 0 }
    case 'coups':
      return { id: 'coups', taps: good ? plan.goal : 0, ms: good ? 1_500 : null }
  }
}

const post = (state: RafaleOnlineState, userId: string, good = true) =>
  ok(state, userId, { type: 'measure', index: state.index, measure: measureFor(planOf(state), good) })

describe('construction', () => {
  it('assied les membres, puis les bots, puis attend tout le monde', () => {
    const state = buildRafaleOnlineState(members('u1', 'u2'), { seed: 'x', botsCount: 3, now: T0 })
    expect(state.players.map((p) => p.id)).toEqual(['u1', 'u2', 'bot-1', 'bot-2', 'bot-3'])
    expect(new Set(state.players.map((p) => p.name)).size).toBe(5)
    expect(state).toMatchObject({ version: 1, phase: 'ready', phaseSeq: 1, phaseEndsAt: T0 + RAFALE_READY_MS, index: 0 })
    expect(state.order).toHaveLength(RAFALE_ROUNDS)
  })

  it('complète une table d’un seul joueur, et ne dépasse jamais douze', () => {
    expect(buildRafaleOnlineState(members('u1'), { seed: 'x' }).players).toHaveLength(2)
    expect(buildRafaleOnlineState(members('u1'), { seed: 'x', botsCount: 40 }).players).toHaveLength(12)
    expect(buildRafaleOnlineState(members('u1', 'u2'), { seed: 'x', botsCount: Number.NaN }).players).toHaveLength(2)
  })

  it('se relit à l’identique, et ne lève jamais', () => {
    const state = roundOf('patate', ['u1', 'u2', 'u3'], 1)
    expect(parseRafaleOnlineState(serializeRafaleOnlineState(state))).toEqual(state)
    for (const json of [null, '', 'oups', '{}', '[1]', '{"version":1,"phase":"round","phaseSeq":1}']) {
      expect(parseRafaleOnlineState(json)).toBeNull()
    }
  })
})

describe('une manche', () => {
  it('laisse la consigne et le temps du réseau avant de partir, puis le temps de jouer', () => {
    const state = roundOf('hilo', ['u1', 'u2'])
    const start = T0 + RAFALE_READY_MS
    const wait = RAFALE_LEAD_MS + rafaleBriefMs(0, 'hilo')
    expect(state).toMatchObject({ phase: 'round', index: 0, playAt: start + wait })
    expect(state.phaseEndsAt).toBe(start + wait + rafalePlayMs(planOf(state)) + RAFALE_POST_MS)
  })

  it('se révèle dès que toute la table a répondu', () => {
    let state = roundOf('hilo', ['u1', 'u2'])
    state = post(state, 'u1')
    expect(state).toMatchObject({ phase: 'round', version: 3 })
    state = post(state, 'u2', false)
    expect(state).toMatchObject({ phase: 'reveal', version: 4, scores: { u1: 100, u2: 0 }, sips: { u1: 0, u2: 1 }, best: { u1: 1, u2: 0 } })
    expect(state.reveal?.rows).toEqual([
      { playerId: 'u1', points: 100, label: { t: 'right' }, best: true, drinks: false },
      { playerId: 'u2', points: 0, label: { t: 'wrong' }, best: false, drinks: true },
    ])
    expect(state.reveal?.answer).toMatchObject({ t: 'card' })
    expect(state.phaseEndsAt! - state.at).toBe(RAFALE_REVEAL_MS)
  })

  it('n’attend pas un téléphone muet au-delà de l’échéance : zéro point, mais il ne boit pas', () => {
    let state = post(post(roundOf('compte', ['u1', 'u2', 'u3']), 'u1'), 'u2', false)
    expect(error(state, '__service__', { type: 'advance', phaseKey: phaseKey(state) }, state.phaseEndsAt! - 1)).toBe('NOT_EXPIRED')
    state = advance(state)
    expect(state.phase).toBe('reveal')
    expect(state.reveal?.rows[2]).toEqual({ playerId: 'u3', points: 0, label: { t: 'absent' }, best: false, drinks: false })
    expect(state.sips).toEqual({ u1: 0, u2: 1, u3: 0 })
    expect(state.reveal?.answer).toEqual({ t: 'glasses', n: (planOf(state) as Extract<RafaleTablePlan, { id: 'compte' }>).glasses.length })
  })

  it('refait les points elle-même : un téléphone n’annonce que ce qu’il a mesuré', () => {
    const state = roundOf('pile', ['u1', 'u2'])
    const { seconds } = planOf(state) as Extract<RafaleTablePlan, { id: 'pile' }>
    const next = ok(state, 'u1', { type: 'measure', index: 0, measure: { id: 'pile', at: seconds * 1000 + 500, points: 100 } })
    expect(next.measures.u1).toEqual({ id: 'pile', at: seconds * 1000 + 500 })
    expect(post(next, 'u2').scores).toEqual({ u1: 57, u2: 100 })
  })

  it('refuse une mesure impossible, une autre manche, un inconnu, un second envoi', () => {
    const state = roundOf('pile', ['u1', 'u2'])
    const measure = measureFor(planOf(state), true)
    expect(error(state, 'u1', { type: 'measure', index: 0, measure: { id: 'pile', at: 40 } })).toBe('BAD_MEASURE')
    expect(error(state, 'u1', { type: 'measure', index: 0, measure: { id: 'hilo', up: true } })).toBe('BAD_MEASURE')
    expect(error(state, 'u1', { type: 'measure', index: 1, measure })).toBe('WRONG_PHASE')
    expect(error(state, 'intrus', { type: 'measure', index: 0, measure })).toBe('UNKNOWN_PLAYER')
    expect(error(post(state, 'u1'), 'u1', { type: 'measure', index: 0, measure })).toBe('ALREADY_ANSWERED')
    expect(error(state, 'u1', { type: 'pass', index: 0, seq: 0, ms: 100, boom: false })).toBe('WRONG_PHASE')
  })

  it('fait jouer les bots à la révélation, avec des mesures plausibles et rejouables', () => {
    const play = () => post(roundOf('coups', ['u1'], 3), 'u1')
    const state = play()
    expect(state.phase).toBe('reveal')
    expect(state.reveal?.rows).toHaveLength(4)
    for (const row of state.reveal!.rows.slice(1)) expect(row.label.t).toBe('seconds')
    expect(play().reveal).toEqual(state.reveal)
  })

  it('passe un départ : la manche se ferme si on n’attendait que lui', () => {
    const state = post(post(roundOf('rien', ['u1', 'u2', 'u3']), 'u1'), 'u2')
    const left = markRafalePlayerLeft(state, 'u3', state.at + 50)!
    expect(left.phase).toBe('reveal')
    expect(left.reveal?.rows.map((row) => row.playerId)).toEqual(['u1', 'u2'])
    expect(markRafalePlayerLeft(left, 'u3', left.at)).toBeNull()
    const back = rejoinRafalePlayer(left, 'u3', left.at + 100)!
    expect(back.players[2].leftAt).toBeNull()
    expect(back.version).toBe(left.version + 1)
    expect(rejoinRafalePlayer(back, 'u3')).toBeNull()
  })

  it('remplace un joueur parti par un bot, qui garde ses points', () => {
    let state = post(post(roundOf('rien', ['u1', 'u2']), 'u1'), 'u2')
    state = markRafalePlayerLeft(state, 'u2', state.at)!
    expect(error(state, 'u1', { type: 'replace-left', graceMs: 1_000 }, state.at + 999)).toBe('NOTHING_TO_REPLACE')
    state = ok(state, 'u1', { type: 'replace-left', graceMs: 1_000 }, state.at + 1_000)
    expect(state.players[1]).toMatchObject({ id: 'u2', isBot: true, leftAt: null })
    expect(state.scores.u2).toBe(100)
    expect(convertRafalePlayerToBot(state, 'u2')).toBeNull()
    expect(convertRafalePlayerToBot(state, 'u1')?.players[0].isBot).toBe(true)
  })
})

describe('la patate passe de téléphone en téléphone', () => {
  const start = (ids = ['u1', 'u2', 'u3'], bots = 0) => roundOf('patate', ids, bots)
  const pass = (state: RafaleOnlineState, ms = 200, boom = false) =>
    ok(state, state.relay!.holder!, { type: 'pass', index: state.index, seq: state.relay!.seq, ms, boom }, state.at + 900)

  it('part après la consigne, et laisse au porteur sa mèche plus le temps du réseau', () => {
    const state = start()
    const relay = state.relay!
    expect(relay.holder).toBeTruthy()
    expect(state.phaseEndsAt! - state.playAt!).toBe(relayTravelMs(relay) + relayLeftMs(relay) + RAFALE_RELAY_POST_MS)
  })

  it('n’obéit qu’à celui qui la tient, une fois par passage', () => {
    const state = start()
    const holder = state.relay!.holder!
    const other = state.players.find((p) => p.id !== holder)!.id
    expect(error(state, other, { type: 'pass', index: 0, seq: 0, ms: 100, boom: false })).toBe('NOT_YOUR_TURN')
    const next = pass(state)
    expect(next.relay).toMatchObject({ seq: 1, from: holder, holds: { [holder]: [200] } })
    expect(next.phaseSeq).toBe(state.phaseSeq + 1)
    expect(error(next, holder, { type: 'pass', index: 0, seq: 0, ms: 100, boom: false })).toBe('WRONG_PHASE')
    expect(error(state, holder, { type: 'measure', index: 0, measure: { id: 'patate', holds: [1], early: 0, boom: false } })).toBe('WRONG_PHASE')
  })

  it('explose, se montre, puis compte les points : seul celui qui l’avait boit', () => {
    let state = start()
    state = pass(pass(state, 100), 300)
    const victim = state.relay!.holder!
    state = pass(state, 0, true)
    expect(state).toMatchObject({ phase: 'round', relay: { boomed: victim, holder: null } })
    expect(state.phaseEndsAt! - state.at).toBe(RAFALE_BLAST_MS)
    expect(error(state, victim, { type: 'pass', index: 0, seq: state.relay!.seq, ms: 0, boom: true })).toBe('NOT_YOUR_TURN')
    state = advance(state)
    expect(state.phase).toBe('reveal')
    const row = (id: string) => state.reveal!.rows.find((r) => r.playerId === id)!
    expect(row(victim)).toMatchObject({ points: 0, label: { t: 'boom' }, drinks: true })
    expect(state.reveal!.rows.filter((r) => r.drinks)).toHaveLength(1)
    const [first] = Object.entries(state.relay!.holds).find(([, holds]) => holds[0] === 100)!
    expect(row(first)).toMatchObject({ points: 92, label: { t: 'seconds', ms: 100 }, best: true })
  })

  it('saute dans les mains d’un téléphone qui ne répond plus', () => {
    const state = start()
    const holder = state.relay!.holder!
    const late = advance(state)
    expect(late.relay).toMatchObject({ boomed: holder, holder: null })
    expect(advance(late).phase).toBe('reveal')
  })

  it('repart sans celui qui quitte la table, sans raccourcir la consigne', () => {
    const state = start()
    const holder = state.relay!.holder!
    const left = markRafalePlayerLeft(state, holder, state.at + 100)!
    expect(left.relay!.holder).not.toBe(holder)
    expect(left.relay!.seq).toBe(1)
    expect(left.phaseEndsAt!).toBeGreaterThan(left.playAt! + RAFALE_RELAY_POST_MS)
    const spectator = state.players.find((p) => p.id !== holder)!.id
    expect(markRafalePlayerLeft(state, spectator, state.at + 100)!.relay).toEqual(state.relay)
  })

  it('s’arrête sans victime s’il ne reste qu’un joueur', () => {
    const state = start(['u1', 'u2'])
    const left = markRafalePlayerLeft(state, state.relay!.holder!, state.at + 100)!
    expect(left.relay).toMatchObject({ holder: null, boomed: null })
    const shown = advance(left)
    expect(shown.phase).toBe('reveal')
    expect(shown.reveal!.rows).toEqual([expect.objectContaining({ points: 60, label: { t: 'unserved' }, drinks: false, best: false })])
  })

  it('va toujours au bout quand la table joue, bots compris', () => {
    for (const bots of [0, 2, 9]) {
      let state = start(['u1', 'u2'], bots)
      for (let i = 0; state.phase === 'round'; i += 1) {
        if (i > 60) throw new Error('la patate tourne sans fin')
        state = state.relay!.holder ? pass(state, 180) : advance(state)
      }
      expect(state.relay!.boomed).toBeTruthy()
    }
  })
})

/** Joue une partie entière : u1 toujours parfait, u2 toujours nul, une patate renvoyée sans traîner. */
function playGame(state: RafaleOnlineState): RafaleOnlineState[] {
  const seen = [state]
  const push = (next: RafaleOnlineState) => {
    seen.push(next)
    return next
  }
  let now = state
  while (now.phase !== 'finished') {
    if (seen.length > 400) throw new Error('partie sans fin')
    const holder = now.relay?.holder
    const waiting = now.players.filter((p) => !p.isBot && !now.measures[p.id])
    if (now.phase === 'round' && holder) {
      now = push(ok(now, holder, { type: 'pass', index: now.index, seq: now.relay!.seq, ms: holder === 'u1' ? 60 : 320, boom: false }))
    } else if (now.phase === 'round' && !now.relay && waiting.length > 0) now = push(post(now, waiting[0].id, waiting[0].id === 'u1'))
    else now = push(advance(now))
  }
  return seen
}

describe('partie entière', () => {
  it('enchaîne huit manches, puis classe la table', () => {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const states = playGame(buildRafaleOnlineState(members('u1', 'u2', 'u3'), { seed, botsCount: 2, now: T0 }))
      const end = states[states.length - 1]
      expect(states.filter((s, i) => s.phase === 'reveal' && states[i - 1].phase !== 'reveal')).toHaveLength(RAFALE_ROUNDS)
      expect(end).toMatchObject({ phase: 'finished', phaseEndsAt: null, reveal: null, relay: null, playAt: null })
      expect(new Set(states.map((s) => s.version)).size).toBe(states.length)
      const ranking = rafaleRanking(end)
      expect(ranking[0]).toMatchObject({ playerId: 'u1', rank: 1, won: true })
      expect(ranking.map((row) => row.score)).toEqual([...ranking.map((row) => row.score)].sort((a, b) => b - a))
      expect(end.sips.u2 + end.sips.u3).toBeGreaterThan(0)
      expect(Math.max(...Object.values(end.sips))).toBeLessThanOrEqual(RAFALE_ROUNDS)
      expect(error(end, 'u1', { type: 'advance', phaseKey: phaseKey(end) })).toBe('NO_DEADLINE')
      expect(markRafalePlayerLeft(end, 'u1', end.at)).toBeNull()
    }
  })

  it('donne la victoire au premier rang, ex æquo compris, jamais avec zéro point', () => {
    const base = buildRafaleOnlineState(members('u1', 'u2', 'u3'), { seed: 'x', now: T0 })
    const tied = rafaleMatchOutcomes({ ...base, scores: { u1: 300, u2: 300, u3: 120 } })
    expect(tied).toEqual([
      { playerId: 'u1', isBot: false, won: true, rank: 1 },
      { playerId: 'u2', isBot: false, won: true, rank: 1 },
      { playerId: 'u3', isBot: false, won: false, rank: 3 },
    ])
    expect(rafaleMatchOutcomes(base).some((row) => row.won)).toBe(false)
  })
})

describe('ce que chacun voit', () => {
  it('ne montre ni la graine, ni les manches à venir, ni les mesures des autres', () => {
    const states = playGame(buildRafaleOnlineState(members('u1', 'u2'), { seed: 'graine-secrète', now: T0 }))
    for (const state of states) {
      for (const json of [rafaleClientViewJson(state, 'u1'), rafaleSpectatorViewJson(state)]) {
        expect(json).not.toContain('graine-secrète')
        expect(json).not.toContain('"order"')
        expect(json).not.toContain('"measures"')
        expect(json).not.toContain('fuseMs')
      }
    }
  })

  it('donne la manche au joueur assis, pas à la TV ni à un curieux ; Pile Poil annonce sa cible à tous', () => {
    const state = roundOf('pile', ['u1', 'u2'])
    expect(toRafaleClientView(state, 'u1')).toMatchObject({ plan: planOf(state), roundId: 'pile' })
    for (const viewer of ['', 'intrus']) {
      const view = toRafaleClientView(state, viewer)
      expect(view.plan).toBeNull()
      expect(view.seconds).toBe((planOf(state) as Extract<RafaleTablePlan, { id: 'pile' }>).seconds)
    }
    expect(toRafaleClientView(buildRafaleOnlineState(members('u1', 'u2'), { seed: 'x', now: T0 }), 'u1')).toMatchObject({ roundId: null, plan: null })
  })

  it('dit qui a fini, sans dire comment', () => {
    const view = toRafaleClientView(post(roundOf('hilo', ['u1', 'u2'], 1), 'u1'), 'u2')
    expect(view.players.map((p) => p.done)).toEqual([true, false, true])
    expect(view.reveal).toBeNull()
  })

  it('ne dit ce qu’il reste de mèche qu’à celui qui tient la patate', () => {
    const state = roundOf('patate', ['u1', 'u2', 'u3'])
    const holder = state.relay!.holder!
    const other = state.players.find((p) => p.id !== holder)!.id
    expect(toRafaleClientView(state, holder).potato?.hand).toEqual({ leftMs: relayLeftMs(state.relay!), next: state.relay!.queue[0] })
    expect(toRafaleClientView(state, other).potato?.hand).toBeNull()
    expect(toRafaleClientView(state, '').potato).toMatchObject({ hand: null, holder, seq: 0, from: null })
  })

  it('permet d’afficher les totaux d’avant la révélation', () => {
    const state = post(post(roundOf('hilo', ['u1', 'u2']), 'u1'), 'u2', false)
    const view = toRafaleClientView(state, 'u1')
    expect(view.ranking[0]).toMatchObject({ playerId: 'u1', score: 100 })
    expect(rafaleScoreBefore(view, 'u1')).toBe(0)
  })

  it('le classement d’avant la révélation ne trahit rien : ex æquo dans l’ordre de la table', () => {
    const first = post(post(roundOf('hilo', ['u1', 'u2']), 'u1', false), 'u2')
    const view = toRafaleClientView(first, 'u1')
    expect(view.ranking.map((row) => row.playerId)).toEqual(['u2', 'u1'])
    expect(rafaleRankingBefore(view)).toEqual([
      { playerId: 'u1', rank: 1, score: 0 },
      { playerId: 'u2', rank: 1, score: 0 },
    ])
    const later = { ...first, scores: { u1: 60, u2: 250 } }
    expect(rafaleRankingBefore(toRafaleClientView(later, 'u1')).map(({ playerId, rank }) => [playerId, rank])).toEqual([
      ['u2', 1],
      ['u1', 2],
    ])
  })
})
