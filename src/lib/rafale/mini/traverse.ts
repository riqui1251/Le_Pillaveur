import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, gentle, isTimeline, paced, type MiniGame } from './kit'

/** Une allée : un serveur y repasse toutes les `everyMs`, et barre la route `busyMs`. `shiftMs` : son avance au départ. */
export type TraverseLane = { row: number; way: -1 | 1; everyMs: number; busyMs: number; shiftMs: number }
/** Traverse la salle : un pas par toucher, entre les serveurs et leurs plateaux. */
export type TraversePlan = {
  id: 'traverse'
  durationMs: number
  lanes: readonly TraverseLane[]
  /** Le temps d'une bonne traversée : il dépend des serveurs, pas du joueur. */
  parMs: number
}
/** L'instant de chaque pas. */
export type TraverseMeasure = { id: 'traverse'; steps: readonly number[] }

/** Le bar est à la sixième rangée ; la troisième est un tapis où l'on souffle. */
export const TRAVERSE_GOAL = 6
const LANE_ROWS = [1, 2, 4, 5]
export const TRAVERSE_HOP_MS = 150
/** Bousculé, il se retrouve à la porte, le temps de se relever. */
export const TRAVERSE_STUN_MS = 480
const PAR_SLACK_MS = 700
const MAX_STEPS = 60

export type TraverseRun = {
  row: number
  /** Le dernier pas compté : quand il a quitté sa rangée. */
  steppedAt: number
  hits: readonly { at: number; row: number }[]
  arrivedAt: number | null
  best: number
  freeAt: number
}

/** Le premier instant, à partir de `from`, où un serveur occupe le milieu de cette rangée. */
export function traverseBusyAt({ lanes }: Pick<TraversePlan, 'lanes'>, row: number, from: number): number {
  const lane = lanes.find((one) => one.row === row)
  if (!lane) return Infinity
  const phase = (from + lane.shiftMs) % lane.everyMs
  return phase < lane.busyMs ? from : from + lane.everyMs - phase
}

/** La traversée, refaite depuis les pas : à mi-saut, il change de rangée. */
export function traverseRun(plan: Omit<TraversePlan, 'parMs'>, steps: readonly number[], until = plan.durationMs): TraverseRun {
  const half = TRAVERSE_HOP_MS / 2
  const hits: { at: number; row: number }[] = []
  let row = 0
  let since = 0
  let steppedAt = -Infinity
  let freeAt = 0
  let best = 0
  const meet = (leave: number) => {
    const at = traverseBusyAt(plan, row, since)
    if (at >= leave) return
    hits.push({ at, row })
    row = 0
    freeAt = at + TRAVERSE_STUN_MS
  }
  for (const step of steps) {
    if (step > until) break
    meet(step + half)
    if (step < freeAt) continue
    row += 1
    best = Math.max(best, row)
    since = step + half
    steppedAt = step
    freeAt = step + TRAVERSE_HOP_MS
    if (row === TRAVERSE_GOAL) return { row, steppedAt, hits, arrivedAt: freeAt, best, freeAt }
  }
  meet(until)
  return { row, steppedAt, hits, arrivedAt: null, best, freeAt }
}

/**
 * Il attend devant chaque paire d'allées le premier moment où il peut les passer d'un trait, un pas tous les `pace` ms.
 * `margin` : il ne s'engage que s'il passerait aussi en partant d'autant plus tôt ou plus tard.
 */
export function traversePilot(plan: Omit<TraversePlan, 'parMs'>, pace: number, first: number, rash: () => boolean, margin = 0): number[] {
  let steps: number[] = []
  let t = first
  while (t < plan.durationMs - 3 * pace && steps.length < MAX_STEPS - 3) {
    const { row, hits, freeAt, arrivedAt } = traverseRun(plan, steps, t)
    if (arrivedAt !== null) break
    t = Math.max(t, freeAt + margin)
    const dash = Array.from({ length: row < 3 ? 3 - row : TRAVERSE_GOAL - row }, (_, i) => Math.round(t + i * pace))
    const last = dash[dash.length - 1]
    const clear = (shift: number) => traverseRun(plan, [...steps, ...dash.map((at) => at + shift)], last + shift + TRAVERSE_HOP_MS).hits.length === hits.length
    if (rash() || [-margin, 0, margin].every(clear)) {
      steps = [...steps, ...dash]
      t = last + TRAVERSE_HOP_MS + 40
    } else t += 30
  }
  return steps.filter((at) => at <= plan.durationMs)
}

/** Une bonne traversée, sans se presser ni jouer au cheveu près. */
export const traverseCalmly = (plan: Omit<TraversePlan, 'parMs'>) => traversePilot(plan, 260, 350, () => false, 80)

function draw(rng: SeededRng, speed: number): TraversePlan {
  const k = gentle(speed)
  const durationMs = Math.round(9_000 * k)
  for (;;) {
    let way: -1 | 1 = rng.chance(0.5) ? 1 : -1
    const lanes = LANE_ROWS.map((row): TraverseLane => {
      way = way === 1 ? -1 : 1
      const everyMs = Math.round(between(rng, 1_700, 2_350) * k)
      return { row, way, everyMs, busyMs: Math.round(everyMs * between(rng, 0.28, 0.34)), shiftMs: rng.int(0, everyMs) }
    })
    const plan = { id: 'traverse' as const, durationMs, lanes }
    const parMs = traverseRun(plan, traverseCalmly(plan)).arrivedAt
    // Des serveurs qui ne laissent jamais passer : on en tire d'autres.
    if (parMs !== null && parMs < durationMs * 0.55) return { ...plan, parMs }
  }
}

export const traverse: MiniGame<TraversePlan, TraverseMeasure> = {
  draw,
  points(plan, { steps }) {
    const { arrivedAt, best, hits } = traverseRun(plan, steps)
    if (arrivedAt === null) return Math.max(0, Math.round((42 * best) / TRAVERSE_GOAL) - 4 * hits.length)
    return Math.max(12, paced(arrivedAt, plan.parMs + PAR_SLACK_MS, 80, 52) - 13 * hits.length)
  },
  word(plan, { steps }) {
    const { arrivedAt, hits } = traverseRun(plan, steps)
    if (arrivedAt !== null) return { word: 'across', ms: arrivedAt, more: hits.length }
    return steps.length === 0 ? { word: 'none' } : { word: 'stuck', more: hits.length }
  },
  label(plan, { steps }) {
    const { arrivedAt, best, hits } = traverseRun(plan, steps)
    return arrivedAt === null ? { t: 'of', n: best, goal: TRAVERSE_GOAL, misses: hits.length } : { t: 'seconds', ms: arrivedAt, misses: hits.length }
  },
  parse: (plan, { steps }) => (isTimeline(steps, MAX_STEPS, plan.durationMs, TRAVERSE_HOP_MS) ? { id: 'traverse', steps } : null),
  idle: () => ({ id: 'traverse', steps: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs + TRAVERSE_HOP_MS,
  minMs: (plan, { steps }) => MINI_LEAD_IN_MS + (traverseRun(plan, steps).arrivedAt ?? plan.durationMs),
  bot: (plan, rng, skill) => ({
    id: 'traverse',
    steps: traversePilot(plan, Math.round(440 - 200 * skill), rng.int(250, 900), () => rng.chance(0.075 * (1 - skill))),
  }),
}
