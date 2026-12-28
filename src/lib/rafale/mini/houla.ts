import { MINI_LEAD_IN_MS, clamp, gauss, gentle, isTimeline, type MiniGame } from './kit'

/** Houla-hoop : dessiner des ronds sans s'arrêter, sinon le cerceau tombe. */
export type HoulaPlan = { id: 'houla'; durationMs: number; goal: number }
/** L'instant où chaque tour se referme. */
export type HoulaMeasure = { id: 'houla'; laps: readonly number[] }

/** Le temps de poser le doigt, puis de quoi garder le cerceau en l'air. */
const FIRST_MS = 1_900
export const HOULA_DROP_MS = 1_050
/** Aucun doigt ne tourne plus vite. */
export const HOULA_FASTEST_MS = 110

/** Les instants où le cerceau est tombé à ses pieds. */
export function houlaDrops({ durationMs, goal }: HoulaPlan, laps: readonly number[], until = durationMs): number[] {
  const over = laps.length >= goal ? laps[goal - 1] : until
  let from = 0
  let patience = FIRST_MS
  const drops: number[] = []
  for (const lap of [...laps, over]) {
    if (lap - from > patience) drops.push(from + patience)
    from = lap
    patience = HOULA_DROP_MS
  }
  return drops
}

export const houla: MiniGame<HoulaPlan, HoulaMeasure> = {
  draw: (rng, speed) => ({ id: 'houla', durationMs: Math.round(8_000 * gentle(speed)), goal: Math.round(rng.int(17, 19) * gentle(speed)) }),
  points: (plan, { laps }) => clamp(Math.round((100 * laps.length) / plan.goal) - 8 * houlaDrops(plan, laps).length, 0, 100),
  word(plan, { laps }) {
    if (laps.length === 0) return { word: 'none' }
    const more = houlaDrops(plan, laps).length
    return laps.length === plan.goal && more === 0 ? { word: 'perfect', n: plan.goal } : { word: 'laps', n: laps.length, total: plan.goal, more }
  },
  label: (plan, { laps }) => ({ t: 'of', n: laps.length, goal: plan.goal, misses: laps.length === 0 ? 0 : houlaDrops(plan, laps).length }),
  parse: (plan, { laps }) =>
    isTimeline(laps, plan.goal, plan.durationMs, HOULA_FASTEST_MS) && (laps.length === 0 || laps[0] >= HOULA_FASTEST_MS) ? { id: 'houla', laps } : null,
  idle: () => ({ id: 'houla', laps: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { laps }) => MINI_LEAD_IN_MS + (laps.length === plan.goal ? laps[plan.goal - 1] : plan.durationMs),
  bot(plan, rng, skill) {
    let t = 420
    const laps = Array.from({ length: plan.goal }, () => Math.round((t += Math.max(HOULA_FASTEST_MS + 1, gauss(rng, 860 - 560 * skill, 70 + 60 * (1 - skill))))))
    return { id: 'houla', laps: laps.filter((at) => at <= plan.durationMs) }
  },
}
