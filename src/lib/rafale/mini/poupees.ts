import { MINI_LEAD_IN_MS, between, clamp, gentle, isInt, isTimeline, type MiniGame } from './kit'

/** Poupées russes : le pion en plusieurs tailles, à toucher de la plus petite à la plus grande. */
export type PoupeesPlan = {
  id: 'poupees'
  durationMs: number
  /** De la plus petite à la plus grande : la place de chacune sur les étagères. */
  spots: readonly number[]
}
/** L'instant de chaque poupée, dans l'ordre ; `misses` : les fois où une plus petite attendait encore. */
export type PoupeesMeasure = { id: 'poupees'; times: readonly number[]; misses: number }

/** Trois étagères de trois places. */
export const DOLL_SPOTS = 9
const MAX_MISSES = 60

const easyMs = (plan: PoupeesPlan) => 600 + 360 * plan.spots.length

export const poupees: MiniGame<PoupeesPlan, PoupeesMeasure> = {
  draw: (rng, speed) => ({
    id: 'poupees',
    durationMs: Math.round(8_800 * gentle(speed)),
    spots: rng.shuffle(Array.from({ length: DOLL_SPOTS }, (_, i) => i)).slice(0, speed > 0.85 ? 6 : 7),
  }),
  points(plan, { times, misses }) {
    const { length } = plan.spots
    if (times.length < length) return Math.max(0, Math.round((50 * times.length) / length) - 10 * misses)
    return Math.max(5, clamp(Math.round(100 - (times[length - 1] - easyMs(plan)) / 55), 30, 100) - 10 * misses)
  },
  word(plan, { times, misses }) {
    if (times.length === plan.spots.length) return { word: 'nested', ms: times[times.length - 1], more: misses }
    return times.length > 0 ? { word: 'left', n: plan.spots.length - times.length } : { word: 'none' }
  },
  label(plan, { times, misses }) {
    if (times.length === plan.spots.length) return { t: 'seconds', ms: times[times.length - 1], misses }
    return { t: 'of', n: times.length, goal: plan.spots.length, misses }
  },
  parse: (plan, { times, misses }) =>
    isTimeline(times, plan.spots.length, plan.durationMs) && isInt(misses, 0, MAX_MISSES) ? { id: 'poupees', times, misses } : null,
  idle: () => ({ id: 'poupees', times: [], misses: 0 }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { times }) => MINI_LEAD_IN_MS + (times.length === plan.spots.length ? times[times.length - 1] : plan.durationMs),
  bot(plan, rng, skill) {
    let t = between(rng, 420, 900)
    const times = plan.spots.map(() => Math.round((t += between(rng, 300, 1_150 - 750 * skill))))
    return {
      id: 'poupees',
      times: times.filter((at) => at <= plan.durationMs),
      misses: plan.spots.filter(() => rng.chance(0.14 - 0.14 * skill)).length,
    }
  },
}
