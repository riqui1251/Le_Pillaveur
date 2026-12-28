import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, clamp, gauss, gentle, isInt, trim, type MiniGame } from './kit'

export type StrawSpan = readonly [gap: number, wide: number]
/** Pont de paille : tenir pour allonger la paille, lâcher quand elle atteint le tonneau d'en face. */
export type PontPlan = {
  id: 'pont'
  durationMs: number
  /** Ce que la paille gagne par milliseconde. */
  grow: number
  /** Pour chaque pont, l'eau à franchir puis la largeur du tonneau d'en face. */
  spans: readonly StrawSpan[]
}
/** La durée de chaque appui. */
export type PontMeasure = { id: 'pont'; holds: readonly number[] }

/** Un effleurement ne sort pas la paille. */
export const STRAW_SHORTEST_MS = 60
export const STRAW_LONGEST = 290
/** La paille bascule, puis le pion traverse ou plonge. */
export const STRAW_FALL_MS = 190
export const BRIDGE_MS = 640
const BRIDGES = 5
/** Posée d'un cheveu, elle tient. */
const SLACK = 3

export const strawLength = (plan: PontPlan, ms: number) => Math.min(STRAW_LONGEST, plan.grow * ms)
/** -1 : trop courte, 1 : trop longue, 0 : elle tient. */
export function strawLands(plan: PontPlan, bridge: number, ms: number): -1 | 0 | 1 {
  const [gap, wide] = plan.spans[bridge]
  const length = strawLength(plan, ms)
  return length < gap - SLACK ? -1 : length > gap + wide + SLACK ? 1 : 0
}
/** Au-delà, elle ne pousse plus : elle bascule toute seule. */
export const strawLongestMs = (plan: PontPlan) => Math.ceil(STRAW_LONGEST / plan.grow)

function draw(rng: SeededRng, speed: number): PontPlan {
  const k = gentle(speed)
  let last = 0
  const spans = Array.from({ length: BRIDGES }, (_, i): StrawSpan => {
    let gap: number
    // Jamais deux fois presque la même : le doigt la referait sans regarder.
    do gap = rng.int(78, 200)
    while (Math.abs(gap - last) < 30)
    last = gap
    return [gap, Math.round(66 - 4 * i - 20 * (1 - speed))]
  })
  return { id: 'pont', durationMs: Math.round(10_200 * k), grow: trim(0.33 / k, 4), spans }
}

const held = (plan: PontPlan, { holds }: PontMeasure) => holds.filter((ms, i) => strawLands(plan, i, ms) === 0).length

export const pont: MiniGame<PontPlan, PontMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * held(plan, measure)) / BRIDGES),
  word(plan, measure) {
    const n = held(plan, measure)
    if (n === BRIDGES) return { word: 'perfect' }
    if (measure.holds.length === 0) return { word: 'idle' }
    return n === 0 ? { word: 'none' } : { word: 'held', n, total: BRIDGES }
  },
  label: (plan, measure) => ({ t: 'of', n: held(plan, measure), goal: BRIDGES }),
  parse: (plan, { holds }) =>
    Array.isArray(holds) &&
    holds.length <= BRIDGES &&
    holds.every((ms) => isInt(ms, STRAW_SHORTEST_MS, strawLongestMs(plan))) &&
    holds.reduce((sum, ms) => sum + ms, 0) + BRIDGE_MS * Math.max(0, holds.length - 1) <= plan.durationMs
      ? { id: 'pont', holds }
      : null,
  idle: () => ({ id: 'pont', holds: [] }),
  // Un pont lancé au gong va au bout.
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs + BRIDGE_MS,
  minMs(plan, { holds }) {
    if (holds.length < BRIDGES) return MINI_LEAD_IN_MS + plan.durationMs
    return MINI_LEAD_IN_MS + Math.min(plan.durationMs, holds.reduce((sum, ms) => sum + ms + BRIDGE_MS, 0))
  },
  bot: (plan, rng, skill) => ({
    id: 'pont',
    holds: plan.spans.map(([gap, wide]) =>
      Math.round(clamp((gap + wide / 2) / plan.grow + gauss(rng, 0, 150 - 115 * skill), STRAW_SHORTEST_MS, strawLongestMs(plan)))
    ),
  }),
}
