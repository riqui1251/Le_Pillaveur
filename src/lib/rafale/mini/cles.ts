import { MINI_LEAD_IN_MS, between, gauss, gentle, isTimeline, paced, scatter, type MiniGame, type Spot } from './kit'

/** Mes clés ! : retrouver ses affaires dans le noir, à la lampe de poche. */
export type ClesPlan = {
  id: 'cles'
  durationMs: number
  /** Où se cachent ses clés, son téléphone et ses lunettes. */
  spots: readonly Spot[]
  /** La graine du bazar tout autour. */
  mess: number
}
/** L'instant de chaque trouvaille, dans l'ordre où il est tombé dessus. */
export type ClesMeasure = { id: 'cles'; found: readonly number[] }

export const CLES_THINGS = 3
/** Le rond de lumière. */
export const CLES_BEAM = 58
/** Au milieu du rond, le temps de la reconnaître : elle est à lui. */
export const CLES_REACH = 34
export const CLES_LOOK_MS = 240
export const CLES_START: Spot = [180, 440]
const FIELD = { left: 48, right: 312, top: 96, bottom: 372 }
const EASY_MS = 3_000

/** Des coussins, des coupes et le reste : jamais sur ce qu'on cherche. */
export const CLES_JUNK = 9

const all = ({ found }: ClesMeasure) => found.length === CLES_THINGS

export const cles: MiniGame<ClesPlan, ClesMeasure> = {
  draw: (rng, speed) => ({
    id: 'cles',
    durationMs: Math.round(9_000 * gentle(speed)),
    spots: scatter(rng, CLES_THINGS, FIELD, [CLES_START]),
    mess: rng.int(1, 1e9),
  }),
  points: (_plan, measure) =>
    all(measure) ? paced(measure.found[CLES_THINGS - 1], EASY_MS, 80, 50) : Math.round((48 * measure.found.length) / CLES_THINGS),
  word(_plan, measure) {
    if (all(measure)) return { word: 'found', ms: measure.found[CLES_THINGS - 1] }
    return measure.found.length > 0 ? { word: 'left', n: CLES_THINGS - measure.found.length } : { word: 'none' }
  },
  label: (_plan, measure) =>
    all(measure) ? { t: 'seconds', ms: measure.found[CLES_THINGS - 1] } : { t: 'of', n: measure.found.length, goal: CLES_THINGS },
  parse: (plan, { found }) =>
    isTimeline(found, CLES_THINGS, plan.durationMs, CLES_LOOK_MS) && (found.length === 0 || found[0] >= CLES_LOOK_MS) ? { id: 'cles', found } : null,
  idle: () => ({ id: 'cles', found: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, measure) => MINI_LEAD_IN_MS + (all(measure) ? measure.found[CLES_THINGS - 1] : plan.durationMs),
  bot(plan, rng, skill) {
    let t = between(rng, 300, 700)
    const found = plan.spots.map(() => {
      t += Math.max(420, gauss(rng, 3_350 - 2_700 * skill, 480))
      return Math.round(t)
    })
    return { id: 'cles', found: found.filter((at) => at <= plan.durationMs) }
  },
}
