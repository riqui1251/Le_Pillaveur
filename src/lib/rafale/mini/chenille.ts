import { MINI_LEAD_IN_MS, between, gauss, gentle, isInt, paced, scatter, type MiniGame, type Spot } from './kit'

/** La chenille : aller chercher ses amis un par un, sans jamais couper sa propre file. */
export type ChenillePlan = {
  id: 'chenille'
  durationMs: number
  /** Où chacun attend. */
  friends: readonly Spot[]
}
/** `joined` : ceux qui tiennent encore la file à la fin ; `cuts` : les fois où il est passé au travers. */
export type ChenilleMeasure = { id: 'chenille'; ms: number | null; joined: number; cuts: number }

export const CHENILLE_START: Spot = [180, 432]
export const CHENILLE_FIELD = { left: 26, right: 334, top: 92, bottom: 452 } as const
/** Unités par milliseconde : le doigt peut aller plus vite, pas la file. */
export const CHENILLE_PACE = 0.3
/** D'un danseur au suivant, le long du chemin. */
export const CHENILLE_GAP = 27
/** Assez près pour l'emmener. */
export const CHENILLE_REACH = 32
/** À cette distance du cordon, il passe au travers. */
export const CHENILLE_CROSS = 9
const FRIENDS = 7
const EASY_MS = 4_300
const FASTEST_MS = 1_200
const MAX_CUTS = 60

export const chenille: MiniGame<ChenillePlan, ChenilleMeasure> = {
  draw: (rng, speed) => ({
    id: 'chenille',
    durationMs: Math.round(9_000 * gentle(speed)),
    friends: scatter(rng, FRIENDS, { left: 48, right: 312, top: 118, bottom: 402 }, [CHENILLE_START]),
  }),
  points(_plan, { ms, joined, cuts }) {
    if (ms === null) return Math.max(0, Math.round((45 * joined) / FRIENDS) - 5 * cuts)
    return Math.max(10, paced(ms, EASY_MS, 65, 45) - 10 * cuts)
  },
  word(_plan, { ms, joined, cuts }) {
    if (ms !== null) return { word: 'whole', ms, more: cuts }
    return joined > 0 ? { word: 'joined', n: joined, total: FRIENDS, more: cuts } : { word: 'none' }
  },
  label: (_plan, { ms, joined, cuts }) =>
    ms === null ? { t: 'of', n: joined, goal: FRIENDS, misses: cuts } : { t: 'seconds', ms, misses: cuts },
  parse: (plan, { ms, joined, cuts }) =>
    (ms === null || isInt(ms, FASTEST_MS, plan.durationMs)) && isInt(joined, ms === null ? 0 : FRIENDS, FRIENDS) && isInt(cuts, 0, MAX_CUTS)
      ? { id: 'chenille', ms, joined, cuts }
      : null,
  idle: () => ({ id: 'chenille', ms: null, joined: 0, cuts: 0 }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { ms }) => MINI_LEAD_IN_MS + (ms ?? plan.durationMs),
  bot(plan, rng, skill) {
    const ms = Math.round(Math.max(3_200, gauss(rng, 9_300 - 5_600 * skill, 700)))
    const cuts = rng.chance(0.5 - 0.5 * skill) ? 1 : 0
    if (ms <= plan.durationMs) return { id: 'chenille', ms, joined: FRIENDS, cuts }
    return { id: 'chenille', ms: null, joined: Math.round(between(rng, 3, FRIENDS - 1)), cuts }
  },
}
