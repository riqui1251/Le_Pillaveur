import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isTimeline, type MiniGame } from './kit'

/** Cible vivante : le pion est attaché à une roue qui tourne, on lance des ventouses tout autour de lui. */
export type CiblePlan = {
  id: 'cible'
  durationMs: number
  /** Où pointe sa tête au départ, en degrés depuis le haut de la roue. */
  from: number
  /** Degrés par seconde. */
  turn: number
  /** La roue s'emballe puis ralentit : de combien de degrés, et à quel rythme. */
  sway: number
  swayMs: number
}
/** L'instant de chaque lancer. */
export type CibleMeasure = { id: 'cible'; throws: readonly number[] }

export const DARTS = 8
/** Du doigt à la roue. */
export const DART_FLIGHT_MS = 120
/** Le temps de prendre la ventouse suivante. */
export const DART_GAP_MS = 190
/** De part et d'autre de sa tête, en degrés, la part de la roue où une ventouse le touche. */
export const PAWN_HALF = 30
/** Deux ventouses plus proches que ça se cognent. */
const DART_ROOM = 15

const around = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180

/** La tête du pion à cet instant, en degrés depuis le haut de la roue. */
export const wheelTurn = (plan: CiblePlan, t: number) =>
  plan.from + (plan.turn * t) / 1000 + plan.sway * Math.sin((2 * Math.PI * t) / plan.swayMs)

export type DartFate = 'stuck' | 'self' | 'clash'
/** Où tombe chaque ventouse (en degrés, depuis la tête du pion) et ce qu'elle y rencontre. */
export function dartsThrown(plan: CiblePlan, throws: readonly number[]): { spot: number; fate: DartFate }[] {
  const stuck: number[] = []
  return throws.map((t) => {
    // Elle arrive toujours par le bas de la roue.
    const spot = around(180 - wheelTurn(plan, t + DART_FLIGHT_MS))
    if (Math.abs(spot) <= PAWN_HALF) return { spot, fate: 'self' }
    if (stuck.some((other) => Math.abs(around(spot - other)) < DART_ROOM)) return { spot, fate: 'clash' }
    stuck.push(spot)
    return { spot, fate: 'stuck' }
  })
}

const count = (plan: CiblePlan, { throws }: CibleMeasure) => {
  const fates = dartsThrown(plan, throws).map(({ fate }) => fate)
  return { stuck: fates.filter((fate) => fate === 'stuck').length, self: fates.filter((fate) => fate === 'self').length }
}

function draw(rng: SeededRng, speed: number): CiblePlan {
  const k = gentle(speed)
  return {
    id: 'cible',
    durationMs: Math.round(7_600 * k),
    from: rng.int(-60, 60),
    turn: Math.round((between(rng, 92, 118) * (rng.chance(0.5) ? 1 : -1)) / k),
    sway: rng.int(26, 44),
    swayMs: Math.round(between(rng, 2_500, 3_400) * k),
  }
}

export const cible: MiniGame<CiblePlan, CibleMeasure> = {
  draw,
  points(plan, measure) {
    const { stuck, self } = count(plan, measure)
    return clamp(Math.round((100 * stuck) / DARTS) - 10 * self, 0, 100)
  },
  word(plan, measure) {
    const { stuck, self } = count(plan, measure)
    if (measure.throws.length === 0) return { word: 'none' }
    return stuck === DARTS ? { word: 'perfect' } : { word: 'stuck', n: stuck, total: DARTS, more: self }
  },
  label(plan, measure) {
    const { stuck, self } = count(plan, measure)
    return { t: 'of', n: stuck, goal: DARTS, misses: self }
  },
  parse: (plan, { throws }) => (isTimeline(throws, DARTS, plan.durationMs, DART_GAP_MS) ? { id: 'cible', throws } : null),
  idle: () => ({ id: 'cible', throws: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs + DART_FLIGHT_MS,
  minMs: (plan, { throws }) => MINI_LEAD_IN_MS + (throws.length === DARTS ? throws[DARTS - 1] + DART_FLIGHT_MS : plan.durationMs),
  bot(plan, rng, skill) {
    const throws: number[] = []
    let t = between(rng, 380, 760)
    while (throws.length < DARTS && t <= plan.durationMs) {
      // Il attend que la place soit libre, quand il y pense.
      const looks = rng.chance(0.1 + 0.75 * skill)
      let at = Math.round(t)
      while (looks && at <= plan.durationMs && dartsThrown(plan, [...throws, at])[throws.length].fate !== 'stuck') at += 40
      if (at > plan.durationMs) break
      throws.push(at)
      t = at + between(rng, DART_GAP_MS + 110, 960 - 420 * skill)
    }
    return { id: 'cible', throws }
  },
}
