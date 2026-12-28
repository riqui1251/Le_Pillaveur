import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, gauss, gentle, isInt, isMoves, paced, type MiniGame } from './kit'

/** Un nœud de pailles. `levels[étage][colonne]` : la colonne où passe, à l'étage suivant, la paille de cette colonne. */
export type PaillesKnot = { mine: number; levels: readonly (readonly number[])[] }
/** Pailles emmêlées : au bout de quelle paille est son verre ? */
export type PaillesPlan = { id: 'pailles'; durationMs: number; knots: readonly PaillesKnot[] }
/** Pour chaque nœud : quand, et le verre touché. */
export type PaillesPick = readonly [at: number, glass: number]
export type PaillesMeasure = { id: 'pailles'; picks: readonly PaillesPick[] }

/** Une paille de plus à chaque nœud. */
export const PAILLES_COUNTS = [3, 4, 5] as const
const KNOTS = PAILLES_COUNTS.length
const FLOORS = 3
/** Le verre se lève, puis le nœud suivant arrive. */
export const PAILLES_NEXT_MS = 520
const EASY_MS = 4_800

/** Le verre au bout de cette paille. */
export const strawEnd = ({ levels }: PaillesKnot, column: number) => levels.reduce((at, level) => level[at], column)

function tangle(rng: SeededRng, count: number): PaillesKnot {
  const straight = Array.from({ length: count }, (_, i) => i)
  for (let attempt = 0; ; attempt += 1) {
    const knot = { mine: rng.int(0, count - 1), levels: Array.from({ length: FLOORS }, () => rng.shuffle(straight)) }
    let at = knot.mine
    const bends = knot.levels.filter((level) => {
      const from = at
      at = level[at]
      return at !== from
    }).length
    // La sienne serpente et n'arrive jamais tout droit ; aucun étage n'est presque rangé.
    const tangled = knot.levels.every((level) => level.filter((to, i) => to !== i).length >= Math.min(3, count - 1))
    if (attempt >= 200 || (bends === FLOORS && at !== knot.mine && tangled)) return knot
  }
}

const rights = ({ knots }: PaillesPlan, { picks }: PaillesMeasure) => picks.filter(([, glass], i) => glass === strawEnd(knots[i], knots[i].mine)).length

export const pailles: MiniGame<PaillesPlan, PaillesMeasure> = {
  draw: (rng, speed) => ({
    id: 'pailles',
    durationMs: Math.round(9_900 * gentle(speed)),
    knots: PAILLES_COUNTS.map((count) => tangle(rng, count)),
  }),
  points(plan, measure) {
    const right = rights(plan, measure)
    const { picks } = measure
    if (picks.length < KNOTS) return Math.round((66 * right) / KNOTS)
    return Math.round((paced(picks[KNOTS - 1][0], EASY_MS, 90, 66) * right) / KNOTS)
  },
  word(plan, measure) {
    const n = rights(plan, measure)
    const { picks } = measure
    if (picks.length === 0) return { word: 'none' }
    return n === KNOTS ? { word: 'perfect', ms: picks[KNOTS - 1][0] } : { word: 'right', n, total: KNOTS }
  },
  label: (plan, measure) => ({ t: 'of', n: rights(plan, measure), goal: KNOTS, misses: measure.picks.length - rights(plan, measure) }),
  parse: (plan, { picks }) =>
    isMoves(picks, KNOTS, plan.durationMs, (glass) => isInt(glass, 0, 9), PAILLES_NEXT_MS) && picks.every(([, glass], i) => glass < PAILLES_COUNTS[i])
      ? { id: 'pailles', picks }
      : null,
  idle: () => ({ id: 'pailles', picks: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { picks }) => MINI_LEAD_IN_MS + (picks.length === KNOTS ? picks[KNOTS - 1][0] : plan.durationMs),
  bot(plan, rng, skill) {
    let t = between(rng, 200, 500)
    const picks = plan.knots.map((knot, i): PaillesPick => {
      t += Math.max(700, gauss(rng, 2_700 - 1_500 * skill + 160 * i, 260)) + (i > 0 ? PAILLES_NEXT_MS : 0)
      const right = strawEnd(knot, knot.mine)
      return [Math.round(t), rng.chance(0.5 - 0.5 * skill) ? (right + 1) % PAILLES_COUNTS[i] : right]
    })
    return { id: 'pailles', picks: picks.filter(([at]) => at <= plan.durationMs) }
  },
}
