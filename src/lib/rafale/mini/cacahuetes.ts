import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, type MiniGame } from './kit'

/** Cacahuètes : le pion porte un bol, les cacahuètes tombent dedans, les glaçons à côté. */
export type CacahuetesPlan = {
  id: 'cacahuetes'
  durationMs: number
  /** Temps de chute, du haut de l'écran au bol. */
  fallMs: number
  drops: readonly { atMs: number; x: number; ice: boolean }[]
}
/** Où était le bol à l'arrivée de chaque chose, dans l'ordre du plan. */
export type CacahuetesMeasure = { id: 'cacahuetes'; xs: readonly number[] }

const NUTS = 9
const BOWL_REACH = 38
const BOWL_LEFT = 34
const BOWL_RIGHT = 326
/** La dernière chose est tombée : le temps de la voir se poser. */
export const NUTS_LAST_MS = 420

export const nutCaught = (x: number, bowl: number) => Math.abs(bowl - x) <= BOWL_REACH
export const bowlWithin = (x: number) => clamp(x, BOWL_LEFT, BOWL_RIGHT)

function draw(rng: SeededRng, speed: number): CacahuetesPlan {
  const k = gentle(speed)
  const drops: { atMs: number; x: number; ice: boolean }[] = []
  let x = 180
  let t = 1_100 * k
  for (let i = 0; i < NUTS; i += 1) {
    const step = between(rng, 46, 150) * (rng.chance(0.5) ? 1 : -1)
    const next = x + step < 48 || x + step > 312 ? x - step : x + step
    x = Math.round(clamp(next, 48, 312))
    drops.push({ atMs: Math.round(t), x, ice: false })
    // Un glaçon tombe à côté : jamais là où il faut être pour la cacahuète.
    if (i % 2 === 1) {
      const beside = x + (x > 180 ? -1 : 1) * between(rng, BOWL_REACH * 2 + 14, 150)
      drops.push({ atMs: Math.round(t + between(rng, -160, 200) * k), x: Math.round(clamp(beside, 40, 320)), ice: true })
    }
    t += between(rng, 610, 760) * k
  }
  drops.sort((a, b) => a.atMs - b.atMs)
  return { id: 'cacahuetes', durationMs: Math.round(7_600 * k), fallMs: Math.round(1_250 * k), drops }
}

const haul = (plan: CacahuetesPlan, measure: CacahuetesMeasure) => {
  const caught = plan.drops.filter((drop, i) => nutCaught(drop.x, measure.xs[i]))
  const ice = caught.filter((drop) => drop.ice).length
  return { nuts: caught.length - ice, ice }
}

export const cacahuetes: MiniGame<CacahuetesPlan, CacahuetesMeasure> = {
  draw,
  points(plan, measure) {
    const { nuts, ice } = haul(plan, measure)
    return clamp(Math.round((100 * nuts) / NUTS) - 15 * ice, 0, 100)
  },
  word(plan, measure) {
    const { nuts, ice } = haul(plan, measure)
    return { word: 'caught', n: nuts, total: NUTS, more: ice }
  },
  label(plan, measure) {
    const { nuts, ice } = haul(plan, measure)
    return { t: 'of', n: nuts, goal: NUTS, misses: ice }
  },
  parse: (plan, { xs }) =>
    Array.isArray(xs) && xs.length === plan.drops.length && xs.every((x) => isInt(x, BOWL_LEFT, BOWL_RIGHT)) ? { id: 'cacahuetes', xs } : null,
  idle: (plan) => ({ id: 'cacahuetes', xs: plan.drops.map(() => 180) }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + Math.min(plan.durationMs, plan.drops[plan.drops.length - 1].atMs + NUTS_LAST_MS),
  bot(plan, rng, skill) {
    let aim = 180
    const xs = plan.drops.map((drop) => {
      if (!drop.ice) aim = drop.x
      return Math.round(bowlWithin(aim + gauss(rng, 0, drop.ice ? 46 - 20 * skill : 46 - 24 * skill)))
    })
    return { id: 'cacahuetes', xs }
  },
}
