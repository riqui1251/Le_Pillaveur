import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, gentle, isInt, trim, type MiniGame } from './kit'

/** -1 : à gauche, 1 : à droite. */
export type StoolSide = -1 | 1
export type StoolPush = readonly [at: number, side: StoolSide]
/** Tiens debout : un tabouret qui penche, une main de chaque côté. */
export type DeboutPlan = {
  id: 'debout'
  durationMs: number
  angle: number
  /** À quelle vitesse la chute s'emballe. */
  slope: number
  gusts: readonly { atMs: number; push: number }[]
}
export type DeboutMeasure = { id: 'debout'; pushes: readonly StoolPush[] }

export const STOOL_FALL_DEG = 46
const STEP_MS = 10
const HAND_PUSH = 46
const MAX_PUSHES = 140

export type StoolState = { angle: number; spin: number; fellAt: number | null }

/** Le tabouret, refait par pas de dix millisecondes : il penche tout seul, chaque main le renvoie. */
export function stoolAt(plan: DeboutPlan, pushes: readonly StoolPush[], until = plan.durationMs): StoolState {
  let angle = plan.angle
  let spin = 0
  let p = 0
  let g = 0
  for (let t = 0; t < until; t += STEP_MS) {
    while (p < pushes.length && pushes[p][0] < t + STEP_MS) {
      // La main arrête la chute de ce côté, puis renvoie : un toucher a toujours le même effet visible.
      const side = pushes[p][1]
      p += 1
      spin = Math.min(spin * side, 0) * 0.5 * side - side * HAND_PUSH
    }
    while (g < plan.gusts.length && plan.gusts[g].atMs < t + STEP_MS) {
      spin += plan.gusts[g].push
      g += 1
    }
    spin += ((plan.slope * angle - 0.55 * spin) * STEP_MS) / 1000
    angle += (spin * STEP_MS) / 1000
    if (Math.abs(angle) >= STOOL_FALL_DEG) return { angle: Math.sign(angle) * STOOL_FALL_DEG, spin, fellAt: t + STEP_MS }
  }
  return { angle, spin, fellAt: null }
}

function draw(rng: SeededRng, speed: number): DeboutPlan {
  const k = gentle(speed)
  const durationMs = Math.round(7_200 * k)
  const gusts: { atMs: number; push: number }[] = []
  let side = rng.chance(0.5) ? 1 : -1
  // Les secousses grossissent : tenir au début est facile, à la fin beaucoup moins.
  for (let t = between(rng, 900, 1_300); t < durationMs - 500; t += between(rng, 720, 1_250) * k) {
    gusts.push({ atMs: Math.round(t), push: Math.round(side * between(rng, 20, 32) * (1 + (0.75 * t) / durationMs)) })
    if (rng.chance(0.65)) side = -side
  }
  const lean = Math.round(between(rng, 4, 6)) * (rng.chance(0.5) ? 1 : -1)
  return { id: 'debout', durationMs, angle: lean, slope: trim(7.5 / (k * k), 3), gusts }
}

const isPush = (push: unknown, from: number, until: number): push is StoolPush =>
  Array.isArray(push) && push.length === 2 && isInt(push[0], from, until) && (push[1] === 1 || push[1] === -1)

export const debout: MiniGame<DeboutPlan, DeboutMeasure> = {
  draw,
  points(plan, measure) {
    const { fellAt } = stoolAt(plan, measure.pushes)
    return fellAt === null ? 100 : Math.max(5, Math.round((85 * fellAt) / plan.durationMs))
  },
  word(plan, measure) {
    const { fellAt } = stoolAt(plan, measure.pushes)
    return fellAt === null ? { word: 'standing' } : { word: 'fallen', ms: fellAt }
  },
  label(plan, measure) {
    const { fellAt } = stoolAt(plan, measure.pushes)
    return fellAt === null ? { t: 'standing' } : { t: 'seconds', ms: fellAt }
  },
  parse: (plan, { pushes }) =>
    Array.isArray(pushes) &&
    pushes.length <= MAX_PUSHES &&
    pushes.every((push, i) => isPush(push, i === 0 ? 0 : pushes[i - 1][0], plan.durationMs))
      ? { id: 'debout', pushes: pushes.map(([at, side]) => [at, side] as const) }
      : null,
  idle: () => ({ id: 'debout', pushes: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, measure) => MINI_LEAD_IN_MS + (stoolAt(plan, measure.pushes).fellAt ?? plan.durationMs),
  bot(plan, rng, skill) {
    const pushes: StoolPush[] = []
    const late = 300 - 90 * skill
    const alarm = 12 - 3 * skill
    let next = 0
    for (let t = 340; t < plan.durationMs; t += 20) {
      if (t < next) continue
      const seen = stoolAt(plan, pushes, t - late)
      if (seen.fellAt !== null) break
      // On voit le tabouret avec un temps de retard, et on devine plus ou moins bien où il va.
      const guess = seen.angle + (seen.spin * late * (0.25 + 0.65 * skill)) / 1000
      if (Math.abs(guess) <= alarm) continue
      const wrongHand = rng.chance(0.05 * (1.2 - skill))
      pushes.push([t, guess > 0 !== wrongHand ? 1 : -1])
      next = t + between(rng, 260, 480 - 100 * skill)
    }
    return { id: 'debout', pushes }
  },
}
