import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, gentle, isInt, isMoves, paced, type MiniGame } from './kit'

/** Pas de danse : glisser le doigt vers la dalle qui s'allume, et le pion y saute. */
export type DansePlan = {
  id: 'danse'
  durationMs: number
  /** Le chemin du pion sur la piste : 0 en haut, 1 à droite, 2 en bas, 3 à gauche. */
  steps: readonly number[]
}
/** Chaque glissé : quand, et vers où. */
export type DanseMove = readonly [at: number, way: number]
export type DanseMeasure = { id: 'danse'; moves: readonly DanseMove[] }

/** Une piste de trois dalles sur trois ; il part du milieu. */
export const DANSE_SIDE = 3
export const DANSE_START = [1, 1] as const
export const DANSE_WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const
/** Deux glissés ne se suivent pas de plus près. */
export const DANSE_GAP_MS = 60
const STEPS = 14
const MAX_MOVES = 60
const EASY_MS = 5_300

/** Où il en est : les pas justes, les faux, et l'instant du dernier pas juste. */
export function danseRun({ steps }: DansePlan, moves: readonly DanseMove[]) {
  let done = 0
  let misses = 0
  let ms = 0
  for (const [at, way] of moves) {
    if (done === steps.length) break
    if (way === steps[done]) {
      done += 1
      ms = at
    } else misses += 1
  }
  return { done, misses, ms }
}

function draw(rng: SeededRng, speed: number): DansePlan {
  let [x, y]: readonly number[] = DANSE_START
  let last = -1
  const steps = Array.from({ length: STEPS }, () => {
    // Jamais un pas en arrière : il se devinerait sans regarder.
    const ways = DANSE_WAYS.flatMap(([dx, dy], way) =>
      way !== (last + 2) % 4 || last === -1 ? (x + dx >= 0 && x + dx < DANSE_SIDE && y + dy >= 0 && y + dy < DANSE_SIDE ? [way] : []) : []
    )
    last = rng.pick(ways)
    x += DANSE_WAYS[last][0]
    y += DANSE_WAYS[last][1]
    return last
  })
  return { id: 'danse', durationMs: Math.round(9_200 * gentle(speed)), steps }
}

export const danse: MiniGame<DansePlan, DanseMeasure> = {
  draw,
  points(plan, { moves }) {
    const { done, misses, ms } = danseRun(plan, moves)
    if (done < STEPS) return Math.max(0, Math.round((55 * done) / STEPS) - 6 * misses)
    return Math.max(10, paced(ms, EASY_MS, 75, 55) - 8 * misses)
  },
  word(plan, { moves }) {
    const { done, misses, ms } = danseRun(plan, moves)
    if (done === STEPS) return { word: 'danced', ms, more: misses }
    return done > 0 ? { word: 'steps', n: done, total: STEPS, more: misses } : { word: 'none' }
  },
  label(plan, { moves }) {
    const { done, misses, ms } = danseRun(plan, moves)
    return done === STEPS ? { t: 'seconds', ms, misses } : { t: 'of', n: done, goal: STEPS, misses }
  },
  parse: (plan, { moves }) =>
    isMoves(moves, MAX_MOVES, plan.durationMs, (way) => isInt(way, 0, 3), DANSE_GAP_MS) && danseRun(plan, moves.slice(0, -1)).done < STEPS
      ? { id: 'danse', moves }
      : null,
  idle: () => ({ id: 'danse', moves: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs(plan, { moves }) {
    const { done, ms } = danseRun(plan, moves)
    return MINI_LEAD_IN_MS + (done === STEPS ? ms : plan.durationMs)
  },
  bot(plan, rng, skill) {
    let t = between(rng, 250, 550)
    const moves = plan.steps.flatMap((way): DanseMove[] => {
      t += between(rng, 300, 860 - 480 * skill)
      const step: DanseMove = [Math.round(t), way]
      if (!rng.chance(0.2 - 0.2 * skill)) return [step]
      t += 260
      return [[step[0], (way + 1) % 4], [Math.round(t), way]]
    })
    return { id: 'danse', moves: moves.filter(([at]) => at <= plan.durationMs) }
  },
}
