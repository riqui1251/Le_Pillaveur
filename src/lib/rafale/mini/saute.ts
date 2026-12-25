import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, gauss, gentle, isTimeline, trim, type MiniGame } from './kit'

export type HurdleKind = 'cork' | 'lime' | 'chips' | 'bottle'
/** Saute-bouchon : sauter par-dessus ce qui roule sur le comptoir. */
export type SautePlan = {
  id: 'saute'
  durationMs: number
  jumpMs: number
  /** Unités de scène parcourues par milliseconde. */
  pace: number
  hurdles: readonly { atMs: number; kind: HurdleKind }[]
}
export type SauteMeasure = { id: 'saute'; jumps: readonly number[] }

/** Demi-largeur et hauteur de ce qui roule. */
export const HURDLES: Readonly<Record<HurdleKind, { half: number; tall: number }>> = {
  cork: { half: 17, tall: 24 },
  lime: { half: 21, tall: 36 },
  chips: { half: 18, tall: 52 },
  bottle: { half: 44, tall: 30 },
}
const HURDLE_KINDS = Object.keys(HURDLES) as HurdleKind[]
const JUMP_HEIGHT = 118
const MAX_JUMPS = 40

export function jumpAltitude(plan: SautePlan, jumps: readonly number[], t: number): number {
  for (const from of jumps) {
    const k = (t - from) / plan.jumpMs
    if (k >= 0 && k < 1) return 4 * JUMP_HEIGHT * k * (1 - k)
  }
  return 0
}

/** Le temps, avant et après, pendant lequel le pion et l'obstacle se croisent. */
export const hurdleCrossMs = (plan: SautePlan, kind: HurdleKind) => (HURDLES[kind].half + 11) / plan.pace
/** L'altitude qui suffit : le dessin a un peu de marge. */
export const hurdleClear = (kind: HurdleKind) => HURDLES[kind].tall - 6

function cleared(plan: SautePlan, jumps: readonly number[], hurdle: SautePlan['hurdles'][number]): boolean {
  const around = hurdleCrossMs(plan, hurdle.kind)
  for (let t = hurdle.atMs - around; t <= hurdle.atMs + around; t += 5) {
    if (jumpAltitude(plan, jumps, t) < hurdleClear(hurdle.kind)) return false
  }
  return true
}

const count = (plan: SautePlan, measure: SauteMeasure) => plan.hurdles.filter((hurdle) => cleared(plan, measure.jumps, hurdle)).length

function draw(rng: SeededRng, speed: number): SautePlan {
  const k = gentle(speed)
  const jumpMs = Math.round(640 * k)
  const twice = rng.shuffle(HURDLE_KINDS).slice(0, 2)
  let t = 1_200 * k
  const hurdles = rng.shuffle([...HURDLE_KINDS, ...twice]).map((kind, i) => {
    const atMs = Math.round(t)
    t += jumpMs + between(rng, 150, i > 2 ? 340 : 520) * k
    return { atMs, kind }
  })
  return { id: 'saute', durationMs: Math.round(t + 250 * k), jumpMs, pace: trim(0.25 / k, 4), hurdles }
}

export const saute: MiniGame<SautePlan, SauteMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * count(plan, measure)) / plan.hurdles.length),
  word(plan, measure) {
    const n = count(plan, measure)
    if (n === plan.hurdles.length) return { word: 'perfect' }
    return n === 0 ? { word: 'none' } : { word: 'cleared', n, total: plan.hurdles.length }
  },
  label: (plan, measure) => ({ t: 'of', n: count(plan, measure), goal: plan.hurdles.length }),
  parse: (plan, { jumps }) => (isTimeline(jumps, MAX_JUMPS, plan.durationMs, plan.jumpMs) ? { id: 'saute', jumps } : null),
  idle: () => ({ id: 'saute', jumps: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot(plan, rng, skill) {
    const jumps: number[] = []
    for (const hurdle of plan.hurdles) {
      const from = Math.max(0, Math.round(hurdle.atMs - plan.jumpMs / 2 + gauss(rng, 0, 145 - 95 * skill)))
      if (jumps.length === 0 || from >= jumps[jumps.length - 1] + plan.jumpMs) jumps.push(from)
    }
    return { id: 'saute', jumps: jumps.filter((t) => t <= plan.durationMs) }
  },
}
