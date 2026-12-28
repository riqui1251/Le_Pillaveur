import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isTimeline, trim, type MiniGame } from './kit'

/** Une porte : l'instant où il passe à sa hauteur, et le milieu de ses deux fanions. */
export type SlalomGate = { atMs: number; x: number }
/** Slalom : il file tout seul en biais, chaque toucher le fait virer de l'autre côté. */
export type SlalomPlan = {
  id: 'slalom'
  durationMs: number
  /** Le côté vers lequel il part. */
  way: -1 | 1
  /** Unités par milliseconde : en descente, puis de côté. */
  pace: number
  side: number
  /** Du milieu d'une porte à chacun de ses fanions. */
  half: number
  gates: readonly SlalomGate[]
}
/** L'instant de chaque virage. */
export type SlalomMeasure = { id: 'slalom'; turns: readonly number[] }

const GATES = 8
/** Les congères qui bordent la piste. */
export const SLALOM_EDGES = [26, 334] as const
const MAX_TURNS = 80

/** Où il est à cet instant, et vers quel côté il glisse. */
export function slalomAt({ way, side }: SlalomPlan, turns: readonly number[], t: number): { x: number; way: number } {
  const [left, right] = SLALOM_EDGES
  let x = 180
  let from = 0
  let heading: number = way
  for (const turn of turns) {
    if (turn >= t) break
    x = clamp(x + heading * side * (turn - from), left, right)
    from = turn
    heading = -heading
  }
  return { x: clamp(x + heading * side * (t - from), left, right), way: heading }
}

export const slalomPasses = (plan: SlalomPlan, turns: readonly number[], gate: number) =>
  Math.abs(slalomAt(plan, turns, plan.gates[gate].atMs).x - plan.gates[gate].x) < plan.half

/** Un virage par porte, juste ce qu'il faut pour passer au milieu ; `late` : de combien il se trompe. */
export function slalomPilot(plan: SlalomPlan, late: () => number): number[] {
  const turns: number[] = []
  let from = 0
  for (const { atMs, x } of plan.gates) {
    const here = slalomAt(plan, turns, from)
    const until = atMs - from
    const straight = (until + (here.way * (x - here.x)) / plan.side) / 2
    if (straight < until - 20) turns.push(Math.round(clamp(from + straight + late(), (turns[turns.length - 1] ?? 0) + 20, plan.durationMs)))
    from = Math.max(atMs, turns[turns.length - 1] ?? 0)
  }
  return turns
}

function draw(rng: SeededRng, speed: number): SlalomPlan {
  const k = gentle(speed)
  const way = rng.chance(0.5) ? 1 : -1
  let side: number = -way
  let x = 180
  let t = 1_500 * k
  const gates = Array.from({ length: GATES }, (): SlalomGate => {
    if (rng.chance(0.84)) side = -side
    const step = rng.int(62, 118)
    if (x + side * step < 78 || x + side * step > 282) side = -side
    x = clamp(x + side * step, 78, 282)
    const gate = { atMs: Math.round(t), x }
    t += between(rng, 880, 960) * k
    return gate
  })
  return {
    id: 'slalom',
    durationMs: gates[GATES - 1].atMs + Math.round(300 * k),
    way,
    pace: trim(0.2 / k, 4),
    side: trim(0.155 / k, 4),
    half: Math.round(26 + 14 * speed),
    gates,
  }
}

const passed = (plan: SlalomPlan, { turns }: SlalomMeasure) => plan.gates.filter((_, gate) => slalomPasses(plan, turns, gate)).length

export const slalom: MiniGame<SlalomPlan, SlalomMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * passed(plan, measure)) / GATES),
  word(plan, measure) {
    const n = passed(plan, measure)
    if (n === GATES) return { word: 'perfect' }
    return n === 0 ? { word: 'none' } : { word: 'passed', n, total: GATES }
  },
  label: (plan, measure) => ({ t: 'of', n: passed(plan, measure), goal: GATES }),
  parse: (plan, { turns }) => (isTimeline(turns, MAX_TURNS, plan.durationMs) ? { id: 'slalom', turns } : null),
  idle: () => ({ id: 'slalom', turns: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot: (plan, rng, skill) => ({ id: 'slalom', turns: slalomPilot(plan, () => gauss(rng, 0, 250 - 230 * skill)) }),
}
