import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, trim, type MiniGame } from './kit'

/** Au trait : tenir pour servir, lâcher quand le verre est plein jusqu'au trait. */
export type PressionPlan = {
  id: 'pression'
  durationMs: number
  /** Part du verre remplie en une seconde. */
  flow: number
  mark: number
}
/** Durée de l'appui ; null : rien n'a été servi. */
export type PressionMeasure = { id: 'pression'; ms: number | null }

/** Un effleurement n'ouvre pas le robinet. */
export const POUR_SHORTEST_MS = 90
/** Ce qui est encore en l'air quand on lâche finit dans le verre. */
export const POUR_TAIL_MS = 90
/** Le temps de voir la mousse retomber. */
export const POUR_LAST_MS = 420

/** Hauteur du liquide après `ms` d'appui : le débit monte, puis le jet finit de tomber. */
export function pourLevel(plan: PressionPlan, ms: number): number {
  const t = (ms + POUR_TAIL_MS) / 1000
  return plan.flow * (t < 0.35 ? (t * t) / 0.7 : t - 0.175)
}

const offset = (plan: PressionPlan, ms: number) => Math.round((pourLevel(plan, ms) - plan.mark) * 100)

export const pression: MiniGame<PressionPlan, PressionMeasure> = {
  draw: (rng, speed) => ({
    id: 'pression',
    durationMs: 6_000,
    flow: trim(0.33 / gentle(speed), 4),
    mark: trim(between(rng, 0.56, 0.86), 2),
  }),
  points(plan, { ms }) {
    if (ms === null) return 0
    const level = pourLevel(plan, ms)
    return level > 1 ? 0 : clamp(Math.round(105 - 640 * Math.abs(level - plan.mark)), 5, 100)
  },
  word(plan, { ms }) {
    if (ms === null) return { word: 'none' }
    if (pourLevel(plan, ms) > 1) return { word: 'overflow' }
    const off = offset(plan, ms)
    if (Math.abs(off) <= 1) return { word: 'exact' }
    return off > 0 ? { word: 'above', n: off } : { word: 'below', n: -off }
  },
  label(plan, { ms }) {
    if (ms === null) return { t: 'none' }
    if (pourLevel(plan, ms) > 1) return { t: 'overflow' }
    const off = offset(plan, ms)
    return Math.abs(off) <= 1 ? { t: 'exact' } : { t: 'offset', n: off }
  },
  parse: (plan, { ms }) => (ms === null || isInt(ms, POUR_SHORTEST_MS, plan.durationMs) ? { id: 'pression', ms } : null),
  idle: () => ({ id: 'pression', ms: null }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { ms }) => MINI_LEAD_IN_MS + (ms ?? plan.durationMs),
  bot(plan, rng, skill) {
    let ms = 0
    while (pourLevel(plan, ms) < plan.mark) ms += 5
    const held = Math.round(ms + gauss(rng, 40 - 30 * skill, 260 - 180 * skill))
    return { id: 'pression', ms: clamp(held, POUR_SHORTEST_MS, plan.durationMs) }
  },
}
