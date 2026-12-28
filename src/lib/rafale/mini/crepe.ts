import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isAnswers, isInt, type MiniGame } from './kit'

/** La crêpe : la faire sauter quand elle est dorée, ni blanche ni brûlée. */
export type CrepePlan = {
  id: 'crepe'
  /** Pour chaque crêpe, le temps qu'il lui faut pour être dorée. */
  goldens: readonly number[]
}
/** Pour chaque crêpe : combien de temps elle a cuit avant de sauter ; null : elle a brûlé sur le feu. */
export type CrepeMeasure = { id: 'crepe'; flips: readonly (number | null)[] }

const CREPES = 4
/** À une fois et demie sa cuisson, elle est en charbon et la suivante prend sa place. */
export const CREPE_COAL = 1.5
/** Elle saute, retombe, et la louche verse la suivante. */
export const CREPE_NEXT_MS = 460
/** Une louche de pâte qui vient d'être versée ne se retourne pas. */
export const CREPE_RAW_MS = 150

/** De 0, blanche ou brûlée, à 1, dorée. */
export const crepeGold = (goldenMs: number, ms: number) => clamp(1 - (Math.abs(ms / goldenMs - 1) - 0.11) / 0.27, 0, 1)
export const crepeCoalMs = (goldenMs: number) => Math.round(goldenMs * CREPE_COAL)

function draw(rng: SeededRng, speed: number): CrepePlan {
  const k = gentle(speed)
  // La première prend son temps : on y apprend sa couleur. Puis chaque poêle chauffe à sa façon.
  const goldens = [Math.round(1_680 * k)]
  while (goldens.length < CREPES) {
    const last = goldens[goldens.length - 1] / k
    let next = between(rng, 880, 1_780)
    if (Math.abs(next - last) < 260) next = last > 1_330 ? last - 420 : last + 420
    goldens.push(Math.round(next * k))
  }
  return { id: 'crepe', goldens }
}

const golds = ({ goldens }: CrepePlan, { flips }: CrepeMeasure) => flips.map((ms, i) => (ms === null ? 0 : crepeGold(goldens[i], ms)))
const cookedMs = ({ goldens }: CrepePlan, flips: readonly (number | null)[]) =>
  goldens.reduce((sum, golden, i) => sum + (flips[i] ?? crepeCoalMs(golden)) + CREPE_NEXT_MS, 0)

export const crepe: MiniGame<CrepePlan, CrepeMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * golds(plan, measure).reduce((sum, gold) => sum + gold, 0)) / CREPES),
  word(plan, measure) {
    const n = golds(plan, measure).filter((gold) => gold >= 0.7).length
    if (n === CREPES) return { word: 'perfect' }
    if (n > 0) return { word: 'golden', n, total: CREPES }
    return { word: measure.flips.every((ms) => ms === null) ? 'coal' : 'none' }
  },
  label: (plan, measure) => ({ t: 'of', n: golds(plan, measure).filter((gold) => gold >= 0.7).length, goal: CREPES }),
  parse: (plan, { flips }) =>
    isAnswers(flips, CREPES, (ms, i) => isInt(ms, CREPE_RAW_MS, crepeCoalMs(plan.goldens[i]))) ? { id: 'crepe', flips } : null,
  idle: (plan) => ({ id: 'crepe', flips: plan.goldens.map(() => null) }),
  playMs: (plan) => MINI_LEAD_IN_MS + cookedMs(plan, []),
  minMs: (plan, { flips }) => MINI_LEAD_IN_MS + cookedMs(plan, flips),
  bot: (plan, rng, skill) => ({
    id: 'crepe',
    flips: plan.goldens.map((golden) => Math.round(clamp(golden * gauss(rng, 1.03, 0.4 - 0.38 * skill), CREPE_RAW_MS, crepeCoalMs(golden)))),
  }),
}
