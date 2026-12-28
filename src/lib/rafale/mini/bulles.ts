import { MINI_LEAD_IN_MS, between, gauss, gentle, isInt, paced, type MiniGame } from './kit'

/** Papier bulle : tout faire éclater. */
export type BullesPlan = {
  id: 'bulles'
  durationMs: number
  /** Les bulles encore gonflées de la feuille ; quelqu'un a déjà crevé les autres. */
  full: readonly number[]
}
export type BullesMeasure = { id: 'bulles'; popped: number; ms: number | null }

/** Des rangées en quinconce, de haut en bas. */
export const BULLES_ROWS = [5, 4, 5, 4, 5, 4] as const
const CELLS = BULLES_ROWS.reduce<number>((sum, row) => sum + row, 0)
const FULL = 22
const EASY_MS = 4_300
/** Même à dix doigts. */
const FASTEST_MS = 700

export const bulles: MiniGame<BullesPlan, BullesMeasure> = {
  draw: (rng, speed) => ({
    id: 'bulles',
    durationMs: Math.round(9_000 * gentle(speed)),
    full: rng.shuffle(Array.from({ length: CELLS }, (_, i) => i)).slice(0, FULL).sort((a, b) => a - b),
  }),
  points: (_plan, { popped, ms }) => (ms === null ? Math.round((48 * popped) / FULL) : paced(ms, EASY_MS, 80, 50)),
  word(_plan, { popped, ms }) {
    if (ms !== null) return { word: 'flat', ms }
    return popped > 0 ? { word: 'left', n: FULL - popped } : { word: 'none' }
  },
  label: (_plan, { popped, ms }) => (ms === null ? { t: 'of', n: popped, goal: FULL } : { t: 'seconds', ms }),
  parse: (plan, { popped, ms }) =>
    (ms === null || isInt(ms, FASTEST_MS, plan.durationMs)) && isInt(popped, ms === null ? 0 : FULL, ms === null ? FULL - 1 : FULL)
      ? { id: 'bulles', popped, ms }
      : null,
  idle: () => ({ id: 'bulles', popped: 0, ms: null }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { ms }) => MINI_LEAD_IN_MS + (ms ?? plan.durationMs),
  bot(plan, rng, skill) {
    const ms = Math.round(Math.max(3_100, gauss(rng, 9_700 - 5_900 * skill, 520)))
    if (ms <= plan.durationMs) return { id: 'bulles', popped: FULL, ms }
    return { id: 'bulles', popped: Math.round(between(rng, 0.7, 0.95) * FULL), ms: null }
  },
}
