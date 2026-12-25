import { createRng, randomSeed } from '@/lib/petit-buveur/rng'
import { checkAdvance, enterPhase, phaseKey } from '@/lib/online/phase-clock'
import { botDisplayName, pickBotPersonas } from '@/lib/online/bot-personas'
import type { RafaleLabel } from './engine'
import {
  RAFALE_BLAST_MS,
  RAFALE_LEAD_MS,
  RAFALE_ONLINE_MAX_PLAYERS,
  RAFALE_ONLINE_MIN_PLAYERS,
  RAFALE_POST_MS,
  RAFALE_READY_MS,
  RAFALE_RELAY_POST_MS,
  RAFALE_REVEAL_MS,
  rafalePresentHumans,
  type RafaleAnswer,
  type RafaleClientView,
  type RafaleOnlinePhase,
  type RafaleOnlinePlayer,
  type RafalePotatoView,
  type RafaleRankingRow,
  type RafaleReveal,
} from './online-view'
import { openRelay, passRelay, relayLeftMs, relayTravelMs, skipHolder, type RafaleRelay, type RelaySeat } from './relay'
import { drawTableRound, rafalePlayMs, rafaleTableOrder, type RafaleRoundId, type RafaleTablePlan } from './rounds'
import { MAX_HOLD_MS, averageHold, keptPoints, parseRafaleMeasure, rafaleRoundPoints, type RafaleMeasure } from './solo'
import { rafaleBotMeasure, rafaleDrinkers, rafaleMeasureLabel, rafaleSeatPace } from './table-rounds'
import { rafaleBriefMs } from './timing'

/**
 * La Rafale EN LIGNE : tout le salon joue les mêmes huit manches au même moment, chacun sur son
 * téléphone. Le serveur tire la manche, attend les mesures, refait les points et dit qui boit.
 *
 * Déroulé : `ready` → `round` (fin anticipée quand toute la table présente a répondu) → `reveal`
 * (avance toute seule) → manche suivante… → `finished`.
 *
 * Les épreuves se mesurent au centième : elles se jouent donc sur le téléphone, qui reçoit la manche
 * entière. Le serveur ne peut vérifier qu'une chose, que la mesure est possible (`parseRafaleMeasure`),
 * et ne montre celles des autres qu'à la révélation. Une seule manche passe par lui coup par coup :
 * la patate, qui voyage d'un téléphone à l'autre (`relay.ts`).
 */

export type RafaleOnlineState = {
  /** +1 à chaque écriture acceptée. */
  version: number
  phase: RafaleOnlinePhase
  phaseSeq: number
  phaseEndsAt: number | null
  /** Heure de la dernière écriture. */
  at: number
  /** Humain = userId brut, bot = `bot-N` (match-results les distingue ainsi). */
  players: RafaleOnlinePlayer[]
  rematchVotes: string[]
  /** SECRET : retrouve toutes les manches de la partie. */
  seed: string
  order: RafaleRoundId[]
  index: number
  playAt: number | null
  /** Mesures reçues pour la manche en cours ; celles des bots se tirent à la révélation. */
  measures: Record<string, RafaleMeasure>
  relay: RafaleRelay | null
  reveal: RafaleReveal | null
  scores: Record<string, number>
  sips: Record<string, number>
  best: Record<string, number>
}

export interface RafaleRoomMember {
  userId: string
  user: { displayName: string }
}

export type RafaleBuildOptions = { botsCount?: number; seed?: string | number; now?: number }

/** Les champs à poser en entrant dans une phase. */
const enter = (state: { phaseSeq: number }, phase: RafaleOnlinePhase, ms: number | null, now: number) => ({
  ...enterPhase(state.phaseSeq, phase, ms, now),
  phase,
})

/**
 * Les membres, puis les bots choisis par l'hôte, puis de quoi atteindre le minimum (filet d'un
 * « Rejouer » après des départs). Personnages sans doublon, reproductibles à graine égale.
 */
export function buildRafaleOnlineState(members: readonly RafaleRoomMember[], options: RafaleBuildOptions = {}): RafaleOnlineState {
  const players: RafaleOnlinePlayer[] = members.map((m) => ({ id: m.userId, name: m.user.displayName, isBot: false, leftAt: null }))
  const requested = Number.isFinite(options.botsCount) ? Math.floor(options.botsCount ?? 0) : 0
  const wanted = Math.max(0, Math.min(requested, RAFALE_ONLINE_MAX_PLAYERS - players.length))
  const totalBots = Math.max(wanted, RAFALE_ONLINE_MIN_PLAYERS - players.length)
  const seed = String(options.seed ?? randomSeed())
  pickBotPersonas(totalBots, createRng(`${seed}#bots`).next).forEach((persona, i) => {
    players.push({ id: `bot-${i + 1}`, name: botDisplayName(persona), isBot: true, leftAt: null })
  })
  const zeros = () => Object.fromEntries(players.map((p) => [p.id, 0]))
  const now = options.now ?? Date.now()
  return {
    version: 1,
    ...enter({ phaseSeq: 0 }, 'ready', RAFALE_READY_MS, now),
    at: now,
    players,
    rematchVotes: [],
    seed,
    order: rafaleTableOrder(seed),
    index: 0,
    playAt: null,
    measures: {},
    relay: null,
    reveal: null,
    scores: zeros(),
    sips: zeros(),
    best: zeros(),
  }
}

export function serializeRafaleOnlineState(state: RafaleOnlineState): string {
  return JSON.stringify(state)
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Ne lève jamais : null si absent ou illisible. */
export function parseRafaleOnlineState(json: string | null): RafaleOnlineState | null {
  if (!json) return null
  try {
    const raw: unknown = JSON.parse(json)
    if (!isRecord(raw) || typeof raw.version !== 'number' || typeof raw.phase !== 'string' || typeof raw.phaseSeq !== 'number') return null
    if (!Array.isArray(raw.players) || !Array.isArray(raw.order) || typeof raw.seed !== 'string' || typeof raw.index !== 'number') return null
    if (![raw.measures, raw.scores, raw.sips, raw.best].every(isRecord)) return null
    const state = raw as unknown as RafaleOnlineState
    return { ...state, rematchVotes: Array.isArray(raw.rematchVotes) ? (raw.rematchVotes as string[]) : [] }
  } catch {
    return null
  }
}

/* ── Manches ── */

const seatedPlayers = (state: RafaleOnlineState) => state.players.filter((p) => !p.leftAt)

const relaySeats = (state: RafaleOnlineState): RelaySeat[] =>
  seatedPlayers(state).map((p) => ({ id: p.id, pace: p.isBot ? rafaleSeatPace(p.name) : null }))

const roundSeed = (state: RafaleOnlineState) => `${state.seed}:${state.index}`

/** La manche en cours, telle que tous les téléphones la jouent ; null pour la patate. */
function currentPlan(state: RafaleOnlineState): RafaleTablePlan | null {
  const id = state.order[state.index]
  return id === undefined || id === 'patate' ? null : drawTableRound(id, state.index, state.seed)
}

/** Temps laissé à la patate en vol ou en main avant que le serveur reprenne la manche. */
function relayWindowMs(relay: RafaleRelay): number {
  return relayTravelMs(relay) + (relay.holder === null ? RAFALE_BLAST_MS : relayLeftMs(relay) + RAFALE_RELAY_POST_MS)
}

function startRound(state: RafaleOnlineState, index: number, now: number): RafaleOnlineState {
  const base: RafaleOnlineState = { ...state, index, measures: {}, relay: null, reveal: null }
  const waitMs = RAFALE_LEAD_MS + rafaleBriefMs(index, state.order[index])
  const plan = currentPlan(base)
  const relay = plan ? null : openRelay(relaySeats(base), roundSeed(base))
  const lastsMs = plan ? rafalePlayMs(plan) + RAFALE_POST_MS : relay ? relayWindowMs(relay) : 0
  return { ...base, relay, playAt: now + waitMs, ...enter(state, 'round', waitMs + lastsMs, now) }
}

type Performance = { points: number; label: RafaleLabel; played: boolean }

function relayPerformance(relay: RafaleRelay, id: string): Performance {
  if (relay.boomed === id) return { points: 0, label: { t: 'boom' }, played: true }
  const holds = relay.holds[id]
  // Pas de chance ni de malchance : la patate n'est jamais passée par lui.
  if (!holds?.length) return { points: 60, label: { t: 'unserved' }, played: false }
  const ms = averageHold(holds)
  return { points: keptPoints(ms), label: { t: 'seconds', ms }, played: true }
}

function answerOf(plan: RafaleTablePlan | null): RafaleAnswer | null {
  switch (plan?.id) {
    case 'compte':
      return { t: 'glasses', n: plan.glasses.length }
    case 'ballon':
      return { t: 'limit', n: plan.limit }
    case 'pile':
      return { t: 'target', seconds: plan.seconds }
    case 'hilo':
      return { t: 'card', card: plan.next, up: plan.next.rank > plan.card.rank }
    default:
      return null
  }
}

/** Compte les points de la manche, échéance ou pas : un téléphone muet marque zéro. */
function revealRound(state: RafaleOnlineState, now: number): RafaleOnlineState {
  const { relay } = state
  const plan = currentPlan(state)
  const rng = createRng(`${roundSeed(state)}:bots`)
  const performanceOf = (player: RafaleOnlinePlayer): Performance => {
    if (relay) return relayPerformance(relay, player.id)
    const measure = plan && (player.isBot ? rafaleBotMeasure(plan, rafaleSeatPace(player.name), rng) : state.measures[player.id])
    if (!plan || !measure) return { points: 0, label: { t: 'absent' }, played: false }
    return { points: rafaleRoundPoints(plan, measure), label: rafaleMeasureLabel(plan, measure), played: true }
  }
  const results = seatedPlayers(state).map((p) => ({ id: p.id, ...performanceOf(p) }))
  // À la patate, seul celui à qui elle a explosé boit : les autres l'ont bien renvoyée.
  const drinkers = new Set(relay ? (relay.boomed ? [relay.boomed] : []) : rafaleDrinkers(results.filter((row) => row.played)))
  const top = Math.max(0, ...results.filter((row) => row.played).map((row) => row.points))
  const rows = results.map(({ id, points, label, played }) => ({
    playerId: id,
    points,
    label,
    best: played && points > 0 && points === top,
    drinks: drinkers.has(id),
  }))
  const add = (totals: Record<string, number>, gain: (row: (typeof rows)[number]) => number) => {
    const next = { ...totals }
    for (const row of rows) next[row.playerId] = (next[row.playerId] ?? 0) + gain(row)
    return next
  }
  return {
    ...state,
    scores: add(state.scores, (row) => row.points),
    sips: add(state.sips, (row) => (row.drinks ? 1 : 0)),
    best: add(state.best, (row) => (row.best ? 1 : 0)),
    reveal: { rows, answer: answerOf(plan) },
    playAt: null,
    ...enter(state, 'reveal', RAFALE_REVEAL_MS, now),
  }
}

/** Toute la table présente a répondu : on n'attend pas l'échéance. */
function settleRound(state: RafaleOnlineState, now: number): RafaleOnlineState {
  if (state.phase !== 'round' || state.relay) return state
  const present = rafalePresentHumans(state.players)
  return present.length > 0 && present.every((p) => state.measures[p.id]) ? revealRound(state, now) : state
}

/** La patate a bougé : la même manche, une nouvelle échéance. Un départ pendant la consigne ne la raccourcit pas. */
function withRelay(state: RafaleOnlineState, relay: RafaleRelay, now: number): RafaleOnlineState {
  const waitMs = Math.max(0, (state.playAt ?? now) - now)
  return { ...state, relay, ...enter(state, 'round', waitMs + relayWindowMs(relay), now) }
}

function advance(state: RafaleOnlineState, now: number): RafaleOnlineState | null {
  switch (state.phase) {
    case 'ready':
      return startRound(state, 0, now)
    case 'round': {
      const { relay } = state
      // Celui qui la tient ne répond plus : elle lui explose dans les mains.
      if (relay?.holder) return withRelay(state, passRelay(relay, relaySeats(state), { ms: 0, boom: true }, roundSeed(state)), now)
      return revealRound(state, now)
    }
    case 'reveal':
      if (state.index + 1 < state.order.length) return startRound(state, state.index + 1, now)
      return { ...state, playAt: null, reveal: null, relay: null, measures: {}, ...enter(state, 'finished', null, now) }
    case 'finished':
      return null
  }
}

/* ── Actions ── */

export type RafaleRoomActionInput =
  | { type: 'measure'; index: number; measure: unknown }
  | { type: 'pass'; index: number; seq: number; ms: number; boom: boolean }
  | { type: 'advance'; phaseKey: string }
  | { type: 'replace-left'; graceMs: number }

export type RafaleRoomActionResult = { ok: true; state: RafaleOnlineState } | { ok: false; error: string }

const done = (state: RafaleOnlineState): RafaleRoomActionResult => ({ ok: true, state })
const refuse = (error: string): RafaleRoomActionResult => ({ ok: false, error })

const bump = (state: RafaleOnlineState, now: number): RafaleOnlineState => ({ ...state, version: state.version + 1, at: now })

/** Un joueur s'en va ou devient un bot : la manche ne l'attend plus, et la patate qu'il tenait repart. */
function withoutHuman(state: RafaleOnlineState, ids: ReadonlySet<string>, now: number): RafaleOnlineState {
  if (state.phase === 'round' && state.relay?.holder && ids.has(state.relay.holder)) {
    return withRelay(state, skipHolder(state.relay, relaySeats(state), roundSeed(state)), now)
  }
  return settleRound(state, now)
}

function step(state: RafaleOnlineState, userId: string, input: RafaleRoomActionInput, now: number): RafaleRoomActionResult {
  switch (input.type) {
    case 'measure': {
      if (state.phase !== 'round' || state.relay || input.index !== state.index) return refuse('WRONG_PHASE')
      if (!rafalePresentHumans(state.players).some((p) => p.id === userId)) return refuse('UNKNOWN_PLAYER')
      // Renvoi d'un téléphone qui n'a pas lu la première réponse : sa mesure est déjà là.
      if (state.measures[userId]) return refuse('ALREADY_ANSWERED')
      const plan = currentPlan(state)
      const measure = plan && parseRafaleMeasure(plan, input.measure)
      if (!measure) return refuse('BAD_MEASURE')
      return done(settleRound({ ...state, measures: { ...state.measures, [userId]: measure } }, now))
    }
    case 'pass': {
      const { relay } = state
      if (state.phase !== 'round' || !relay || input.index !== state.index || input.seq !== relay.seq) return refuse('WRONG_PHASE')
      if (relay.holder !== userId) return refuse('NOT_YOUR_TURN')
      return done(withRelay(state, passRelay(relay, relaySeats(state), { ms: input.ms, boom: input.boom }, roundSeed(state)), now))
    }
    case 'advance': {
      // Tous les arbitres tirent à l'échéance : le premier passe, les autres prennent PHASE_CHANGED.
      const check = checkAdvance(state, input.phaseKey, now)
      if (!check.ok) return refuse(check.error)
      const next = advance(state, now)
      return next ? done(next) : refuse('NOTHING_TO_ADVANCE')
    }
    case 'replace-left': {
      if (state.phase === 'finished') return refuse('NOTHING_TO_REPLACE')
      const expired = new Set(state.players.filter((p) => !p.isBot && p.leftAt !== null && now - p.leftAt >= input.graceMs).map((p) => p.id))
      if (expired.size === 0) return refuse('NOTHING_TO_REPLACE')
      return done({ ...state, players: state.players.map((p) => (expired.has(p.id) ? { ...p, isBot: true, leftAt: null } : p)) })
    }
  }
}

/** `userId` vaut '__service__' pour `advance` tiré par le serveur : ce chemin ne dépend pas de l'acteur. */
export function applyRafaleRoomAction(
  state: RafaleOnlineState,
  userId: string,
  input: RafaleRoomActionInput,
  now: number = Date.now()
): RafaleRoomActionResult {
  const result = step(state, userId, input, now)
  return result.ok ? done(bump(result.state, now)) : result
}

/** Temps qu'un téléphone peut annoncer pour la patate. */
export const isRafaleHoldMs = (ms: unknown): ms is number =>
  typeof ms === 'number' && Number.isInteger(ms) && ms >= 0 && ms <= MAX_HOLD_MS

/* ── Départs, retours, remplacements ── */

/** Quitter en partie → « parti » ; la manche n'attend plus que les autres. Null = rien à faire. */
export function markRafalePlayerLeft(state: RafaleOnlineState, playerId: string, at: number): RafaleOnlineState | null {
  const player = state.players.find((p) => p.id === playerId)
  if (!player || player.isBot || player.leftAt || state.phase === 'finished') return null
  const left = { ...state, players: state.players.map((p) => (p.id === playerId ? { ...p, leftAt: at } : p)) }
  return bump(withoutHuman(left, new Set([playerId]), at), at)
}

export function rejoinRafalePlayer(state: RafaleOnlineState, playerId: string, now: number = Date.now()): RafaleOnlineState | null {
  const player = state.players.find((p) => p.id === playerId)
  if (!player || player.isBot || !player.leftAt) return null
  return bump({ ...state, players: state.players.map((p) => (p.id === playerId ? { ...p, leftAt: null } : p)) }, now)
}

/** Remplacement direct par un bot (déserteur : il garde son id, et sa défaite). */
export function convertRafalePlayerToBot(state: RafaleOnlineState, playerId: string, now: number = Date.now()): RafaleOnlineState | null {
  const player = state.players.find((p) => p.id === playerId)
  if (!player || player.isBot || state.phase === 'finished') return null
  const converted = { ...state, players: state.players.map((p) => (p.id === playerId ? { ...p, isBot: true, leftAt: null } : p)) }
  return bump(withoutHuman(converted, new Set([playerId]), now), now)
}

/* ── Classement et vues ── */

/** Rangs « compétition » sur le total ; à égalité, l'ordre de la table. */
export function rafaleRanking(state: Pick<RafaleOnlineState, 'players' | 'scores' | 'sips' | 'best'>): RafaleRankingRow[] {
  const scoreOf = (id: string) => state.scores[id] ?? 0
  return state.players
    .map((p) => {
      const score = scoreOf(p.id)
      const rank = 1 + state.players.filter((other) => scoreOf(other.id) > score).length
      return { playerId: p.id, rank, score, sips: state.sips[p.id] ?? 0, best: state.best[p.id] ?? 0, won: rank === 1 && score > 0 }
    })
    .sort((a, b) => a.rank - b.rank)
}

function potatoView(relay: RafaleRelay, viewerId: string): RafalePotatoView {
  return {
    seq: relay.seq,
    from: relay.from,
    hops: relay.hops,
    holder: relay.holder,
    boomed: relay.boomed,
    heat: Math.min(1, Math.round((10 * relay.burntMs) / relay.fuseMs) / 10),
    hand: relay.holder !== null && relay.holder === viewerId ? { leftMs: relayLeftMs(relay), next: relay.queue[0] ?? null } : null,
  }
}

/**
 * Vue d'un téléphone (`viewerId`) ou de la TV (''). Jamais : la graine, les manches suivantes, les
 * mesures des autres avant la révélation, la mèche de la patate à qui ne la tient pas.
 */
export function toRafaleClientView(state: RafaleOnlineState, viewerId: string): RafaleClientView {
  const inRound = state.phase === 'round'
  const plan = inRound ? currentPlan(state) : null
  const seated = rafalePresentHumans(state.players).some((p) => p.id === viewerId)
  return {
    version: state.version,
    phase: state.phase,
    phaseSeq: state.phaseSeq,
    phaseEndsAt: state.phaseEndsAt,
    phaseKey: phaseKey(state),
    at: state.at,
    players: state.players.map((p) => ({ ...p, done: inRound && (p.isBot || Boolean(state.measures[p.id])) })),
    rematchVotes: state.rematchVotes,
    index: state.index,
    total: state.order.length,
    roundId: inRound || state.phase === 'reveal' ? state.order[state.index] : null,
    seconds: plan?.id === 'pile' ? plan.seconds : null,
    playAt: inRound ? state.playAt : null,
    plan: seated ? plan : null,
    potato: inRound && state.relay ? potatoView(state.relay, viewerId) : null,
    reveal: state.phase === 'reveal' ? state.reveal : null,
    ranking: rafaleRanking(state),
  }
}

export function rafaleClientViewJson(state: RafaleOnlineState, viewerId: string): string {
  return JSON.stringify(toRafaleClientView(state, viewerId))
}

export function rafaleSpectatorViewJson(state: RafaleOnlineState): string {
  return rafaleClientViewJson(state, '')
}
