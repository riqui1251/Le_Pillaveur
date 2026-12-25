import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isTimeline, type MiniGame } from './kit'

/** Toc toc : la porte frappe, on refait les mêmes coups. */
export type TocPlan = {
  id: 'toc'
  unitMs: number
  /** Instants des coups de la porte, le premier à 0. */
  knocks: readonly number[]
  answerMs: number
}
/** Les coups du joueur, comptés depuis son premier. */
export type TocMeasure = { id: 'toc'; knocks: readonly number[] }

/** La porte laisse le temps de se taire avant de frapper, puis très peu : qui répond du tac au tac ne perd pas son premier coup. */
export const TOC_HUSH_MS = 420
export const TOC_TURN_MS = 180
/** Après le dernier coup attendu, le temps de voir son rond se remplir. */
export const TOC_LAST_MS = 180
/** Un coup tombe dans son rond à un quart de temps près ; tous dans les ronds, la porte s'ouvre toujours. */
export const TOC_RING = 0.25

/** Des coups serrés et de vraies attentes, rien entre les deux : le rythme s'entend du premier coup. */
const SHORT_PATTERNS = [[1, 2.5], [2.5, 1], [1, 4], [4, 1]] as const
const LONG_PATTERNS = [[1, 1, 2.5], [1, 2.5, 1], [2.5, 1, 1], [1, 2.5, 2.5], [2.5, 1, 2.5], [2.5, 2.5, 1]] as const

const gaps = (knocks: readonly number[]) => knocks.slice(1).map((t, i) => t - knocks[i])
const sum = (list: readonly number[]) => list.reduce((total, x) => total + x, 0)
const longestGap = (plan: TocPlan) => Math.max(...gaps(plan.knocks))

/** Sans nouveau coup après cette attente, on n'attend plus les suivants. */
export const tocPatienceMs = (plan: TocPlan) => Math.round(longestGap(plan) * 1.7 + 500)

/** Écart moyen entre les deux rythmes, à tempo égal : toquer un peu plus vite partout ne coûte rien. */
function drift(plan: TocPlan, knocks: readonly number[]): number {
  const wanted = gaps(plan.knocks)
  const mine = gaps(knocks)
  const total = sum(wanted)
  const tempo = clamp(sum(mine) / total, 0.6, 1.7)
  return sum(wanted.map((gap, i) => Math.abs(mine[i] / tempo - gap))) / total
}

function draw(rng: SeededRng, speed: number): TocPlan {
  const unitMs = Math.round(340 * gentle(speed))
  const pattern: readonly number[] = rng.pick<readonly number[]>(speed > 0.86 ? SHORT_PATTERNS : LONG_PATTERNS)
  const knocks = [0]
  for (const beats of pattern) knocks.push(knocks[knocks.length - 1] + Math.round(beats * unitMs))
  return { id: 'toc', unitMs, knocks, answerMs: knocks[knocks.length - 1] + 2_800 }
}

function points(plan: TocPlan, measure: TocMeasure): number {
  const wanted = plan.knocks.length
  if (measure.knocks.length < wanted) return Math.round((45 * measure.knocks.length) / wanted)
  return clamp(Math.round(120 - 190 * drift(plan, measure.knocks)), 10, 100)
}

export const toc: MiniGame<TocPlan, TocMeasure> = {
  draw,
  points,
  word(plan, measure) {
    if (measure.knocks.length === 0) return { word: 'none' }
    const missing = plan.knocks.length - measure.knocks.length
    if (missing > 0) return { word: 'missing', n: missing }
    const score = points(plan, measure)
    if (score >= 90) return { word: 'same' }
    if (score >= 60) return { word: 'close' }
    return { word: score >= 35 ? 'far' : 'other' }
  },
  label(plan, measure) {
    if (measure.knocks.length === 0) return { t: 'none' }
    if (measure.knocks.length < plan.knocks.length) return { t: 'of', n: measure.knocks.length, goal: plan.knocks.length }
    return { t: points(plan, measure) >= 60 ? 'right' : 'wrong' }
  },
  parse: (plan, { knocks }) =>
    isTimeline(knocks, plan.knocks.length, plan.answerMs) && (knocks.length === 0 || knocks[0] === 0) ? { id: 'toc', knocks } : null,
  idle: () => ({ id: 'toc', knocks: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + TOC_HUSH_MS + plan.knocks[plan.knocks.length - 1] + TOC_TURN_MS + plan.answerMs,
  minMs(plan, measure) {
    const heard = MINI_LEAD_IN_MS + TOC_HUSH_MS + plan.knocks[plan.knocks.length - 1] + TOC_TURN_MS
    return heard + (measure.knocks.length === 0 ? plan.answerMs : measure.knocks[measure.knocks.length - 1])
  },
  bot(plan, rng, skill) {
    const tempo = between(rng, 0.92, 1.1)
    const knocks = [0]
    for (const gap of gaps(plan.knocks)) {
      const heard = gap * tempo + gauss(rng, 0, (0.86 - 0.68 * skill) * plan.unitMs)
      knocks.push(Math.round(knocks[knocks.length - 1] + Math.max(70, heard)))
    }
    return { id: 'toc', knocks: knocks.filter((t) => t <= plan.answerMs) }
  },
}
