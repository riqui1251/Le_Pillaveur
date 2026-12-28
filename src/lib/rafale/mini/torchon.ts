import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, type MiniGame } from './kit'

export type Stain = { x: number; y: number; r: number }
/** Coup de torchon : frotter chaque tache jusqu'à ce qu'elle parte. */
export type TorchonPlan = { id: 'torchon'; durationMs: number; stains: readonly Stain[] }
/** Ce qui est parti de chaque tache, en pour cent ; `ms` : quand la dernière a disparu. */
export type TorchonMeasure = { id: 'torchon'; rubbed: readonly number[]; ms: number | null }

/** Le chemin à frotter pour effacer une tache : tant de fois son rayon. */
const RUB = 9
/** Un comptoir impeccable en moins que ça : le maximum. */
const EASY_MS = 3_200
/** Aucun bras ne frotte cinq taches plus vite. */
export const TORCHON_FASTEST_MS = 600

/** Distance à parcourir dessus, en unités de scène. */
export const stainRub = (stain: Stain) => stain.r * RUB

function draw(rng: SeededRng, speed: number): TorchonPlan {
  // Une tache par case, une case vide : jamais l'une sur l'autre.
  const cells = [104, 256].flatMap((x) => [128, 252, 376].map((y) => ({ x, y })))
  const stains = rng
    .shuffle(cells)
    .slice(0, 5)
    .map(({ x, y }) => ({
      x: Math.round(x + between(rng, -22, 22)),
      y: Math.round(y + between(rng, -14, 14)),
      r: rng.int(36, 52),
    }))
  return { id: 'torchon', durationMs: Math.round(7_800 * gentle(speed)), stains }
}

const share = ({ rubbed }: TorchonMeasure) => rubbed.reduce((sum, part) => sum + part, 0) / (100 * rubbed.length)

export const torchon: MiniGame<TorchonPlan, TorchonMeasure> = {
  draw,
  points: (_plan, measure) =>
    measure.ms === null ? Math.round(50 * share(measure)) : clamp(Math.round(100 - (measure.ms - EASY_MS) / 85), 55, 100),
  word(_plan, measure) {
    if (measure.ms !== null) return { word: 'clean', ms: measure.ms }
    return share(measure) > 0 ? { word: 'left', n: measure.rubbed.filter((part) => part < 100).length } : { word: 'none' }
  },
  label: (_plan, measure) =>
    measure.ms === null ? { t: 'percent', n: Math.floor(100 * share(measure)) } : { t: 'seconds', ms: measure.ms },
  parse: (plan, { rubbed, ms }) =>
    Array.isArray(rubbed) &&
    rubbed.length === plan.stains.length &&
    rubbed.every((part) => isInt(part, 0, 100)) &&
    (rubbed.every((part) => part === 100) ? isInt(ms, TORCHON_FASTEST_MS, plan.durationMs) : ms === null)
      ? { id: 'torchon', rubbed, ms: ms as number | null }
      : null,
  idle: (plan) => ({ id: 'torchon', rubbed: plan.stains.map(() => 0), ms: null }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { ms }) => MINI_LEAD_IN_MS + (ms ?? plan.durationMs),
  bot(plan, rng, skill) {
    const ms = Math.round(Math.max(2_600, gauss(rng, 7_900 - 4_700 * skill, 700)))
    if (ms <= plan.durationMs) return { id: 'torchon', rubbed: plan.stains.map(() => 100), ms }
    const done = (plan.stains.length * plan.durationMs) / ms
    return { id: 'torchon', rubbed: plan.stains.map((_, i) => Math.floor(100 * clamp(done - i, 0, 1))), ms: null }
  },
}
