/**
 * Moteur pur de « La Rafale » : un joueur, un gros pion, huit manches de quelques secondes
 * (`rounds.ts`), de plus en plus vite. Chacune vaut cent points (`solo.ts`) et la série est la même
 * pour tout le monde. Certaines se jouent contre trois bots : le joueur est la place 0, les bots les
 * places 1 à 3, et leurs gestes sont écrits d'avance dans le plan de la manche.
 *
 * Un mini-jeu dessiné pour La Rafale (`mini/`) a son propre geste : sa scène suit le doigt et ne rend
 * au moteur que sa mesure (`finishRafale`), qui passe par le même contrôle qu'au serveur.
 *
 * En ligne, chaque téléphone fait tourner ce même moteur, une manche à la fois (`openRafaleRound`) et
 * sans bots dans le plan : le joueur est seul à sa place, le serveur compare les mesures de la table.
 *
 * Horloge : celle de `performance.now()`. Le moteur ne lit aucune horloge : chaque instant est un
 * paramètre. `tapRafale` reçoit l'heure du toucher (`event.timeStamp`), `tickRafale` celle de l'image
 * en cours ; un signal porte l'heure de l'image qui le peint.
 *
 * Chaque transition rend aussi des événements ponctuels (sons, sauts, éclats) : l'état dit ce qui
 * est, les événements ce qui vient d'arriver.
 */

import { RAFALE_BOTS } from './bots'
import {
  isMiniMeasure,
  isMiniPlan,
  miniIdle,
  miniLabel,
  miniPlayMs,
  miniPoints,
  miniWord,
  parseMini,
  type MiniLabel,
  type MiniMeasure,
  type MiniPlan,
  type MiniWord,
  type RafaleMiniId,
} from './mini'
import {
  BALLON_LAST_MS,
  COMPTE_ANSWER_MS,
  COUPS_WINDOW_MS,
  HILO_REVEAL_MS,
  PATATE_BOUNCE_MS,
  PATATE_FIRST_FLIGHT_MS,
  PATATE_GRACE_MS,
  PATATE_PASS_FLIGHT_MS,
  PATATE_SLACK_MS,
  PILE_AFTER_MS,
  PILE_GRACE_MS,
  RIEN_LAST_MS,
  SIGNAL_ANTICIPATION_MS,
  SIGNAL_WINDOW_MS,
  drawSoloRound,
  type BallonPlan,
  type ComptePlan,
  type CoupsPlan,
  type DegainePlan,
  type HiloPlan,
  type PatatePlan,
  type PilePlan,
  type RafalePlan,
  type RafaleRoundId,
  type RafaleTablePlan,
  type RienPlan,
  type TroisPlan,
} from './rounds'
import {
  MAX_COUNT_TAPS,
  MAX_EARLY_TAPS,
  MAX_HOLD_MS,
  MIN_TAP_GAP_MS,
  RAFALE_GOOD_POINTS,
  averageHold,
  rafaleBotsAhead,
  rafaleRoundPoints,
  type RafaleMeasure,
} from './solo'
import { RAFALE_BEATS, RAFALE_BEAT_MS, RAFALE_GATHER_HOLD_MS, RAFALE_VERDICT_MS, rafaleBriefMs, rafaleSettleMs } from './timing'

export type RafalePhase = 'gather' | 'count' | 'brief' | 'play' | 'settle' | 'verdict' | 'end'

type Started = { startedAt: number }
/** `rt` : réaction en ms ; null : a touché avant le signal. */
export type SignalTap = { rt: number | null }
type SignalLive = Started & { step: number; stepAt: number; signalAt: number | null; taps: readonly (SignalTap | null)[] }

export type PotatoFlight = { from: number | null; to: number; at: number; ms: number }

export type RafaleRound =
  | (DegainePlan & SignalLive)
  | (TroisPlan & SignalLive)
  | (PilePlan & Started & { stop: number | null })
  | (PatatePlan &
      Started & {
        /** Rang dans `route` : la patate est chez `route[step]`, ou vole vers lui. */
        step: number
        flight: PotatoFlight | null
        landedAt: number
        /** Le joueur a touché juste avant qu'elle se pose : elle repart aussitôt. */
        queued: boolean
        /** Instant de la dernière relance du joueur. */
        passedAt: number | null
        holds: readonly number[]
        early: number
        /** Le dernier toucher était trop tôt : affiché jusqu'à ce que la patate se pose. */
        hasty: boolean
        /** Place où elle a explosé. */
        boomed: number | null
      })
  | (BallonPlan & Started & { pumps: readonly number[]; sent: number; popped: number | null })
  /** `vote` : null tant que le joueur n'a rien touché (il annonce donc « plus bas »). */
  | (HiloPlan & Started & { vote: boolean | null; revealedAt: number | null })
  | (RienPlan & Started & { step: number; stepAt: number; caved: boolean })
  | (ComptePlan & Started & { coveredAt: number | null; taps: number })
  | (CoupsPlan & Started & { taps: readonly number[]; done: readonly (number | null)[] })
  /** `measure` : null tant que la scène n'a pas fini. */
  | (MiniPlan & Started & { measure: MiniMeasure | null })

type RoundOf<Id extends RafaleRoundId> = Extract<RafaleRound, { id: Id }>

/** Ce qui s'écrit au-dessus d'un pion. */
export type RafaleLabel =
  | { t: 'early' | 'late' | 'never' | 'boom' | 'none' | 'pop' | 'right' | 'wrong' | 'caved' | 'still' | 'higher' | 'lower' }
  /** En ligne : la patate n'est jamais passée par lui ; son téléphone n'a rien envoyé. */
  | { t: 'unserved' | 'absent' }
  | { t: 'count'; n: number }
  | MiniLabel

export type RafaleTone = 'neutral' | 'bad' | 'top'

/** `down` : le pion se couche, son joueur s'est fait avoir. */
export type RafaleSeatResult = { label: RafaleLabel | null; tone: RafaleTone; down: boolean }

/** La ligne qui explique les points d'une manche. */
export type RafaleNote =
  | { t: 'higher' | 'lower' | 'first' }
  | { t: 'counted'; n: number }
  /** Places des bots passés devant. */
  | { t: 'beaten'; seats: readonly number[] }
  | { t: 'early'; n: number }
  | { t: 'hold'; ms: number }
  | { t: 'share'; n: number; limit: number }
  | ({ t: 'word'; id: RafaleMiniId } & MiniWord)

export type RafaleRoundResult = {
  id: RafaleRoundId
  /** Le joueur, puis les trois bots quand la manche en a. */
  seats: readonly RafaleSeatResult[]
  points: number
  note: RafaleNote | null
  /** Ce que le serveur recevra pour refaire le calcul. */
  measure: RafaleMeasure
}

export type RafaleState = {
  /** Graine de la série ; null tant que le serveur n'a pas répondu. */
  seed: string | null
  order: readonly RafaleRoundId[]
  phase: RafalePhase
  /** Instant où la phase en cours a commencé. */
  since: number
  index: number
  /** Instant où le joueur a touché son pion pour partir. */
  readyAt: number | null
  /** Chiffre affiché du décompte. */
  beat: number
  plan: RafalePlan | null
  round: RafaleRound | null
  result: RafaleRoundResult | null
  history: readonly RafaleRoundResult[]
}

export type RafaleEvent =
  | { t: 'beat' | 'go' | 'card' | 'signal' | 'roll' | 'pass' | 'pop' | 'boom' | 'cover' | 'flip' | 'tempt' | 'end' }
  /** Un bot enfonce son bouton. */
  | { t: 'press'; seat: number }
  | { t: 'ready' | 'catch' | 'good' | 'bad'; seat: number }
  | { t: 'pump'; fill: number }
  | { t: 'verdict'; good: boolean }

export type RafaleStep = { state: RafaleState; events: readonly RafaleEvent[] }

const PLAYER = 0
const SEATS = 1 + RAFALE_BOTS

const QUIET: readonly RafaleEvent[] = []
const still = (state: RafaleState): RafaleStep => ({ state, events: QUIET })

const fill = <T,>(n: number, value: T): T[] => Array.from({ length: n }, () => value)
const put = <T,>(list: readonly T[], at: number, value: T): T[] => list.map((x, i) => (i === at ? value : x))
const total = (list: readonly number[]) => list.reduce((sum, n) => sum + n, 0)

/** `seed` null : la graine du serveur n'est pas encore arrivée, le décompte l'attend (`seedRafale`). */
export function createRafale({ now, order, seed }: { now: number; order: readonly RafaleRoundId[]; seed: string | null }): RafaleState {
  return {
    seed,
    order,
    phase: 'gather',
    since: now,
    index: 0,
    readyAt: null,
    beat: RAFALE_BEATS,
    plan: null,
    round: null,
    result: null,
    history: [],
  }
}

/** La graine est arrivée (serveur, ou appareil hors ligne) : le décompte peut partir. */
export function seedRafale(state: RafaleState, seed: string, order: readonly RafaleRoundId[]): RafaleState {
  return state.phase === 'gather' ? { ...state, seed, order } : state
}

/** Une seule manche, tirée par le serveur d'une table en ligne : elle s'ouvre sur sa consigne et part à `playAt`. */
export function openRafaleRound({ plan, index, playAt }: { plan: RafaleTablePlan; index: number; playAt: number }): RafaleState {
  const since = playAt - rafaleBriefMs(index, plan.id)
  return { ...createRafale({ now: since, order: [plan.id], seed: null }), phase: 'brief', index, plan }
}

/* ── Déroulé ── */

function toBrief(state: RafaleState, index: number, now: number): RafaleStep {
  const plan = drawSoloRound(state.order[index], index, state.seed ?? '')
  return {
    state: { ...state, phase: 'brief', since: now, index, plan, round: null, result: null },
    events: [{ t: 'card' }],
  }
}

function beginRound(plan: RafalePlan, now: number): RafaleRound {
  const startedAt = now
  if (isMiniPlan(plan)) return { ...plan, startedAt, measure: null }
  switch (plan.id) {
    case 'degaine':
      return { ...plan, startedAt, step: 0, stepAt: now, signalAt: null, taps: fill(1 + plan.bots.length, null) }
    case 'trois':
      return { ...plan, startedAt, step: 0, stepAt: now, signalAt: null, taps: [null] }
    case 'pile':
      return { ...plan, startedAt, stop: null }
    case 'patate':
      return {
        ...plan,
        startedAt,
        step: 0,
        flight: { from: null, to: plan.route[0], at: now, ms: PATATE_FIRST_FLIGHT_MS },
        landedAt: now,
        queued: false,
        passedAt: null,
        holds: [],
        early: 0,
        hasty: false,
        boomed: null,
      }
    case 'ballon':
      return { ...plan, startedAt, pumps: fill(plan.schedule.length > 0 ? SEATS : 1, 0), sent: 0, popped: null }
    case 'hilo':
      return { ...plan, startedAt, vote: null, revealedAt: null }
    case 'rien':
      return { ...plan, startedAt, step: 0, stepAt: now, caved: false }
    case 'compte':
      return { ...plan, startedAt, coveredAt: null, taps: 0 }
    case 'coups':
      return { ...plan, startedAt, taps: fill(1 + plan.bots.length, 0), done: fill(1 + plan.bots.length, null) }
  }
}

const OPENING_SOUND: Partial<Record<RafaleRoundId, RafaleEvent>> = {
  degaine: { t: 'card' },
  trois: { t: 'roll' },
  coups: { t: 'signal' },
}

/** L'épreuve est finie : le résultat s'affiche sur les pions, les points suivent. */
function settle(state: RafaleState, round: RafaleRound, now: number, events: readonly RafaleEvent[] = QUIET): RafaleStep {
  return { state: { ...state, phase: 'settle', since: now, round, result: resolveRound(round) }, events }
}

const playing = (state: RafaleState, round: RafaleRound, events: readonly RafaleEvent[] = QUIET): RafaleStep =>
  round === state.round && events.length === 0 ? still(state) : { state: { ...state, round }, events }

export function tickRafale(state: RafaleState, now: number): RafaleStep {
  const elapsed = now - state.since
  switch (state.phase) {
    case 'gather': {
      if (state.readyAt === null || now - state.readyAt < RAFALE_GATHER_HOLD_MS || state.seed === null) return still(state)
      return { state: { ...state, phase: 'count', since: now, beat: RAFALE_BEATS }, events: [{ t: 'beat' }] }
    }
    case 'count': {
      const beat = RAFALE_BEATS - Math.floor(elapsed / RAFALE_BEAT_MS)
      if (beat <= 0) {
        const next = toBrief(state, 0, now)
        return { state: next.state, events: [{ t: 'go' }, ...next.events] }
      }
      return beat === state.beat ? still(state) : { state: { ...state, beat }, events: [{ t: 'beat' }] }
    }
    case 'brief': {
      if (!state.plan || elapsed < rafaleBriefMs(state.index, state.plan.id)) return still(state)
      const opening = OPENING_SOUND[state.plan.id]
      return {
        state: { ...state, phase: 'play', since: now, round: beginRound(state.plan, now) },
        events: opening ? [opening] : QUIET,
      }
    }
    case 'play':
      return state.round ? tickRound(state, state.round, now) : still(state)
    case 'settle': {
      const { result } = state
      if (!result || elapsed < rafaleSettleMs(result.id)) return still(state)
      return {
        state: { ...state, phase: 'verdict', since: now, history: [...state.history, result] },
        events: [{ t: 'verdict', good: result.points >= RAFALE_GOOD_POINTS }],
      }
    }
    case 'verdict': {
      if (elapsed < RAFALE_VERDICT_MS) return still(state)
      if (state.index + 1 < state.order.length) return toBrief(state, state.index + 1, now)
      return { state: { ...state, phase: 'end', since: now, plan: null, round: null, result: null }, events: [{ t: 'end' }] }
    }
    case 'end':
      return still(state)
  }
}

/* ── Le doigt du joueur ── */

export function tapRafale(state: RafaleState, at: number): RafaleStep {
  if (state.phase === 'gather') {
    return state.readyAt === null ? { state: { ...state, readyAt: at }, events: [{ t: 'ready', seat: PLAYER }] } : still(state)
  }
  if (state.phase !== 'play' || !state.round || at < state.round.startedAt) return still(state)
  return tapRound(state, state.round, at)
}

/** Une scène a fini. Sans nouvelle d'elle, `tickRound` clôt la manche comme si personne n'avait joué. */
export function finishRafale(state: RafaleState, measure: MiniMeasure, at: number): RafaleStep {
  const { round } = state
  if (state.phase !== 'play' || !round || !isMiniPlan(round) || round.id !== measure.id) return still(state)
  return settle(state, { ...round, measure: parseMini(round, { ...measure }) }, at)
}

function tapRound(state: RafaleState, round: RafaleRound, at: number): RafaleStep {
  if (isMiniPlan(round)) return still(state)
  switch (round.id) {
    case 'degaine':
    case 'trois': {
      if (round.taps[PLAYER]) return still(state)
      const rt = round.signalAt === null ? null : Math.round(at - round.signalAt)
      const early = rt === null || rt < SIGNAL_ANTICIPATION_MS
      const next = { ...round, taps: put(round.taps, PLAYER, { rt: early ? null : Math.min(rt, SIGNAL_WINDOW_MS) }) }
      const events: RafaleEvent[] = [{ t: early ? 'bad' : 'good', seat: PLAYER }]
      // Parti trop tôt, la manche est jouée ; sinon on laisse les bots dégainer à leur tour.
      return early || next.taps.every(Boolean) ? settle(state, next, at, events) : playing(state, next, events)
    }
    case 'pile': {
      const ms = Math.round(at - round.startedAt)
      if (ms < PILE_GRACE_MS) return still(state)
      return settle(state, { ...round, stop: Math.min(ms, round.seconds * 1000 + PILE_AFTER_MS) }, at)
    }
    case 'patate':
      return tapPotato(state, round, at)
    case 'ballon': {
      const before = runPumps(state, round, at)
      if (before.state.phase !== 'play') return before
      const step = pump(before.state, before.state.round as RoundOf<'ballon'>, PLAYER, at)
      return { state: step.state, events: [...before.events, ...step.events] }
    }
    case 'hilo':
      return round.revealedAt !== null ? still(state) : playing(state, { ...round, vote: !round.vote })
    case 'rien':
      return settle(state, { ...round, caved: true }, at, [{ t: 'bad', seat: PLAYER }])
    case 'compte':
      if (round.coveredAt === null || at < round.coveredAt) return still(state)
      return playing(state, { ...round, taps: round.taps + 1 })
    case 'coups': {
      // Un bot a pu arriver depuis la dernière image : il passe la ligne avant le joueur.
      const before = tickRace(state, round, at)
      if (before.state.phase !== 'play') return before
      const race = before.state.round as RoundOf<'coups'>
      const n = race.taps[PLAYER] + 1
      const next = { ...race, taps: put(race.taps, PLAYER, n) }
      if (n < race.goal) return playing(before.state, next, before.events)
      next.done = put(race.done, PLAYER, Math.round(at - race.startedAt))
      return settle(before.state, next, at, [...before.events, { t: 'good', seat: PLAYER }])
    }
  }
}

/* ── Patate Chaude ── */

/** La patate quitte la place où elle est posée. */
function relay(round: RoundOf<'patate'>, at: number): RoundOf<'patate'> {
  const from = round.route[round.step]
  const step = round.step + 1
  const next = { ...round, step, queued: false, flight: { from, to: round.route[step], at, ms: PATATE_PASS_FLIGHT_MS } }
  if (from !== PLAYER) return next
  const hold = Math.min(MAX_HOLD_MS, Math.max(0, Math.round(at - round.landedAt)))
  return { ...next, passedAt: at, holds: [...round.holds, hold] }
}

/**
 * Fait vivre la patate jusqu'à `until`. Chaque vol et chaque tenue partent de l'instant prévu, pas de
 * l'image qui les découvre : un téléphone qui rame joue la même manche qu'un téléphone rapide.
 */
function runPotato(state: RafaleState, start: RoundOf<'patate'>, until: number): RafaleStep {
  const fuse = start.startedAt + start.fuseMs
  const events: RafaleEvent[] = []
  let round = start
  for (;;) {
    const seat = round.route[round.step]
    if (round.flight) {
      const landedAt = round.flight.at + round.flight.ms
      if (landedAt > until) return playing(state, round, events)
      round = { ...round, flight: null, landedAt, hasty: false }
      events.push({ t: 'catch', seat })
      if (round.queued) {
        round = relay(round, landedAt)
        events.push({ t: 'pass' })
      }
      continue
    }
    const leaves = seat === PLAYER ? Infinity : round.landedAt + round.botHolds[round.step]
    const blows = Math.max(fuse, round.landedAt + (seat === PLAYER ? PATATE_GRACE_MS : 0))
    if (Math.min(leaves, blows) > until) return playing(state, round, events)
    if (blows <= leaves) return settle(state, { ...round, boomed: seat }, until, [...events, { t: 'boom' }, { t: 'bad', seat }])
    round = relay(round, leaves)
    events.push({ t: 'press', seat }, { t: 'pass' })
  }
}

function tapPotato(state: RafaleState, start: RoundOf<'patate'>, at: number): RafaleStep {
  const moved = runPotato(state, start, at)
  if (moved.state.phase !== 'play') return moved
  const round = moved.state.round as RoundOf<'patate'>
  const then = (next: RoundOf<'patate'>, events: readonly RafaleEvent[] = QUIET) =>
    playing(moved.state, next, [...moved.events, ...events])

  // Elle part à peine, ou le doigt rebondit sur sa propre relance : rien à lui reprocher.
  if (round.step === 0 && round.flight) return moved
  if (round.passedAt !== null && at - round.passedAt < PATATE_BOUNCE_MS) return moved

  if (round.route[round.step] === PLAYER) {
    if (!round.flight) return then(relay(round, Math.max(at, round.landedAt)), [{ t: 'pass' }])
    if (round.queued) return moved
    if (round.flight.at + round.flight.ms - at <= PATATE_SLACK_MS) return then({ ...round, queued: true })
  }
  // Toucher à l'aveugle suffirait à la renvoyer sans la regarder : trop tôt se paie.
  return then({ ...round, early: Math.min(MAX_EARLY_TAPS, round.early + 1), hasty: true }, [{ t: 'bad', seat: PLAYER }])
}

/* ── Ballon Surprise ── */

function pump(state: RafaleState, round: RoundOf<'ballon'>, seat: number, now: number): RafaleStep {
  const pumps = put(round.pumps, seat, round.pumps[seat] + 1)
  const blown = total(pumps)
  if (blown >= round.limit) return settle(state, { ...round, pumps, popped: seat }, now, [{ t: 'pop' }, { t: 'bad', seat }])
  return playing(state, { ...round, pumps }, [{ t: 'pump', fill: blown / round.limit }])
}

/** Les coups de pompe des bots dus à `now`. À eux seuls ils atteignent la limite : la manche finit toujours. */
function runPumps(state: RafaleState, start: RoundOf<'ballon'>, now: number): RafaleStep {
  let step = still(state)
  let round = start
  while (round.sent < round.schedule.length && start.startedAt + round.schedule[round.sent].ms <= now) {
    const { seat } = round.schedule[round.sent]
    const pumped = pump(step.state, { ...round, sent: round.sent + 1 }, seat, now)
    step = { state: pumped.state, events: [...step.events, { t: 'press', seat }, ...pumped.events] }
    if (step.state.phase !== 'play') return step
    round = step.state.round as RoundOf<'ballon'>
  }
  return step
}

/* ── Dégaine et Course PMU : les bots suivent leur plan ── */

/** Ce que les bots ont dégainé jusqu'à `now`. */
function runDrawers(round: RoundOf<'degaine'>, now: number): { round: RoundOf<'degaine'>; events: RafaleEvent[] } {
  const events: RafaleEvent[] = []
  let { taps } = round
  round.bots.forEach(({ rt, fooledAt }, i) => {
    const seat = i + 1
    if (taps[seat]) return
    const fooled = fooledAt !== null
    const due = fooled ? round.startedAt + fooledAt : round.signalAt === null ? Infinity : round.signalAt + rt
    if (now < due) return
    taps = put(taps, seat, { rt: fooled ? null : rt })
    events.push({ t: 'press', seat }, { t: fooled ? 'bad' : 'good', seat })
  })
  return { round: events.length > 0 ? { ...round, taps } : round, events }
}

function tickRace(state: RafaleState, start: RoundOf<'coups'>, now: number): RafaleStep {
  const elapsed = now - start.startedAt
  const events: RafaleEvent[] = []
  let { taps, done } = start
  start.bots.forEach((finish, i) => {
    const seat = i + 1
    const n = Math.min(start.goal, Math.floor((start.goal * elapsed) / finish))
    if (n <= taps[seat]) return
    taps = put(taps, seat, n)
    events.push({ t: 'press', seat })
    if (n < start.goal) return
    done = put(done, seat, finish)
    events.push({ t: 'good', seat })
  })
  const round = events.length > 0 ? { ...start, taps, done } : start
  return elapsed >= COUPS_WINDOW_MS ? settle(state, round, now, events) : playing(state, round, events)
}

/* ── Le temps qui passe pendant une épreuve ── */

/** Une scène qui n'a rien rendu si longtemps après son gong ne rendra plus rien. */
const SCENE_SILENT_MS = 1_500

function tickRound(state: RafaleState, start: RafaleRound, now: number): RafaleStep {
  const elapsed = now - start.startedAt
  if (isMiniPlan(start)) return elapsed >= miniPlayMs(start) + SCENE_SILENT_MS ? settle(state, start, now) : still(state)
  switch (start.id) {
    case 'degaine':
    case 'trois': {
      const { round, events } = start.id === 'degaine' ? runDrawers(start, now) : { round: start, events: [] }
      if (round.signalAt !== null) {
        const over = now - round.signalAt >= SIGNAL_WINDOW_MS || round.taps.every(Boolean)
        return over ? settle(state, round, now, events) : playing(state, round, events)
      }
      if (now - round.stepAt < round.decoys[round.step].ms) return playing(state, round, events)
      const step = round.step + 1
      const signal = step === round.decoys.length
      const next = { ...round, step, stepAt: now, signalAt: signal ? now : null }
      return playing(state, next, [...events, { t: round.id === 'trois' ? 'roll' : signal ? 'signal' : 'card' }])
    }
    case 'pile':
      return elapsed >= start.seconds * 1000 + PILE_AFTER_MS ? settle(state, start, now) : still(state)
    case 'patate':
      return runPotato(state, start, now)
    case 'ballon':
      if (start.schedule.length === 0) return elapsed >= BALLON_LAST_MS ? settle(state, start, now) : still(state)
      return runPumps(state, start, now)
    case 'hilo':
      if (start.revealedAt !== null) return now - start.revealedAt >= HILO_REVEAL_MS ? settle(state, start, now) : still(state)
      return elapsed >= start.durationMs ? playing(state, { ...start, revealedAt: now }, [{ t: 'flip' }]) : still(state)
    case 'rien': {
      const last = start.step === start.temptations.length
      if (now - start.stepAt < (last ? RIEN_LAST_MS : start.stepMs)) return still(state)
      return last ? settle(state, start, now) : playing(state, { ...start, step: start.step + 1, stepAt: now }, [{ t: 'tempt' }])
    }
    case 'compte':
      if (start.coveredAt === null) return elapsed >= start.showMs ? playing(state, { ...start, coveredAt: now }, [{ t: 'cover' }]) : still(state)
      return now - start.coveredAt >= COMPTE_ANSWER_MS ? settle(state, start, now) : still(state)
    case 'coups':
      return tickRace(state, start, now)
  }
}

/* ── Résultats ── */

/** Ce que le joueur a fait : la seule chose que le serveur recevra. */
export function measureOf(round: RafaleRound): RafaleMeasure {
  if (isMiniPlan(round)) return round.measure ?? miniIdle(round)
  switch (round.id) {
    case 'degaine':
    case 'trois': {
      const tap = round.taps[PLAYER]
      return tap ? { id: round.id, rt: tap.rt } : { id: round.id, rt: null, late: true }
    }
    case 'pile':
      return { id: 'pile', at: round.stop }
    case 'patate':
      return { id: 'patate', holds: round.holds, early: round.early, boom: round.boomed === PLAYER }
    case 'ballon':
      return { id: 'ballon', pumps: round.pumps[PLAYER], popped: round.popped === PLAYER }
    case 'hilo':
      return { id: 'hilo', up: round.vote ?? false }
    case 'rien':
      return { id: 'rien', touched: round.caved }
    case 'compte':
      return { id: 'compte', taps: Math.min(round.taps, MAX_COUNT_TAPS) }
    case 'coups': {
      // Une cadence impossible vaut déjà cent points : on la ramène à ce que le serveur accepte.
      const ms = round.done[PLAYER]
      return { id: 'coups', taps: round.taps[PLAYER], ms: ms === null ? null : Math.min(COUPS_WINDOW_MS, Math.max(ms, round.goal * MIN_TAP_GAP_MS)) }
    }
  }
}

type Mark = { label: RafaleLabel | null; down?: boolean }

/** Un mini-jeu n'a pas de piège : le pion ne se couche que s'il est passé à côté. */
const SHAMEFUL_POINTS = 30

/** Ce qui s'écrit au-dessus de chaque pion quand l'épreuve est finie : le joueur, puis les bots. */
function marks(round: RafaleRound, measure: RafaleMeasure): Mark[] {
  if (isMiniPlan(round)) {
    return isMiniMeasure(measure) ? [{ label: miniLabel(round, measure), down: miniPoints(round, measure) < SHAMEFUL_POINTS }] : []
  }
  switch (round.id) {
    case 'degaine':
    case 'trois':
      return round.taps.map((tap, seat) => {
        if (!tap) return { label: seat === PLAYER ? { t: 'late' } : null }
        return tap.rt === null ? { label: { t: 'early' }, down: true } : { label: { t: 'seconds', ms: tap.rt } }
      })
    case 'pile':
      return [{ label: round.stop === null ? { t: 'never' } : { t: 'seconds', ms: round.stop } }]
    case 'patate':
      return fill(SEATS, null).map((_, seat) => {
        if (seat === round.boomed) return { label: { t: 'boom' }, down: true }
        return { label: seat === PLAYER && measure.id === 'patate' ? { t: 'seconds', ms: averageHold(measure.holds) } : null }
      })
    case 'ballon':
      return round.pumps.map((n, seat) =>
        seat === round.popped ? { label: { t: 'pop' }, down: true } : { label: n === 0 ? { t: 'none' } : { t: 'count', n } }
      )
    case 'hilo':
      return [(round.vote ?? false) === round.next.rank > round.card.rank ? { label: { t: 'right' } } : { label: { t: 'wrong' }, down: true }]
    case 'rien':
      return [round.caved ? { label: { t: 'caved' }, down: true } : { label: { t: 'still' } }]
    case 'compte':
      return [{ label: round.taps === 0 ? { t: 'none' } : { t: 'count', n: round.taps } }]
    case 'coups':
      return round.done.map((ms, seat) => ({ label: ms === null ? { t: 'of', n: round.taps[seat], goal: round.goal } : { t: 'seconds', ms } }))
  }
}

function noteOf(round: RafaleRound, measure: RafaleMeasure): RafaleNote | null {
  if (isMiniPlan(round)) return isMiniMeasure(measure) ? { t: 'word', id: round.id, ...miniWord(round, measure) } : null
  switch (measure.id) {
    case 'degaine':
    case 'coups': {
      if (measure.id === 'degaine' && measure.rt === null) return null
      const seats = rafaleBotsAhead(round, measure)
      if (seats.length > 0) return { t: 'beaten', seats }
      // En ligne, les adversaires sont sur leur téléphone : le classement de la manche vient du serveur.
      return 'bots' in round && round.bots.length > 0 ? { t: 'first' } : null
    }
    case 'patate':
      if (measure.boom) return null
      return measure.early > 0 ? { t: 'early', n: measure.early } : { t: 'hold', ms: averageHold(measure.holds) }
    case 'ballon':
      return measure.popped || round.id !== 'ballon' ? null : { t: 'share', n: measure.pumps, limit: round.limit }
    case 'hilo':
      return round.id === 'hilo' ? { t: round.next.rank > round.card.rank ? 'higher' : 'lower' } : null
    case 'compte':
      return round.id === 'compte' ? { t: 'counted', n: round.glasses.length } : null
    default:
      return null
  }
}

function resolveRound(round: RafaleRound): RafaleRoundResult {
  const measure = measureOf(round)
  const points = rafaleRoundPoints(round, measure)
  const mine: RafaleTone = points >= RAFALE_GOOD_POINTS ? 'top' : points > 0 ? 'neutral' : 'bad'
  return {
    id: round.id,
    seats: marks(round, measure).map(({ label, down = false }, seat) => ({
      label,
      down,
      tone: seat === PLAYER ? mine : down ? 'bad' : 'neutral',
    })),
    points,
    note: noteOf(round, measure),
    measure,
  }
}
