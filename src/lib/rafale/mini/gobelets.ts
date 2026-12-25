import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isInt, type MiniGame } from './kit'

export type CupSwap = readonly [left: number, right: number]
/** Trois gobelets : suivre des yeux celui où le pion se cache. */
export type GobeletsPlan = {
  id: 'gobelets'
  start: number
  swaps: readonly CupSwap[]
  stepsMs: readonly number[]
  /** Où il est à la fin. */
  end: number
  answerMs: number
}
export type GobeletsMeasure = { id: 'gobelets'; cup: number | null; ms: number }

/** Le pion se montre, les gobelets se posent, puis le bonneteau commence. */
export const CUPS_SHOW_MS = 260
export const CUPS_COVER_MS = 360
export const CUPS_HUSH_MS = 200
export const CUPS_GAP_MS = 26
const PAIRS: readonly CupSwap[] = [[0, 1], [1, 2], [0, 2]]

function draw(rng: SeededRng, speed: number): GobeletsPlan {
  const count = speed > 0.93 ? 5 : speed > 0.8 ? 6 : 7
  const start = rng.int(0, 2)
  const swaps: CupSwap[] = []
  let at = start
  while (swaps.length < count) {
    const swap = rng.pick(PAIRS)
    if (swap === swaps[swaps.length - 1]) continue
    const [a, b] = swap
    // Un échange qui ne concerne pas le pion est un leurre : pas trop souvent.
    if (a !== at && b !== at && rng.chance(0.45)) continue
    swaps.push(swap)
    if (at === a) at = b
    else if (at === b) at = a
  }
  const stepsMs = swaps.map((_, i) => Math.round(Math.max(215, (440 - 32 * i) * gentle(speed))))
  return { id: 'gobelets', start, swaps, stepsMs, end: at, answerMs: 3_200 }
}

/** Du départ au premier choix possible. */
export const cupsShuffleMs = (plan: GobeletsPlan) =>
  CUPS_SHOW_MS + CUPS_COVER_MS + CUPS_HUSH_MS + plan.stepsMs.reduce((sum, ms) => sum + ms + CUPS_GAP_MS, 0)

export const gobelets: MiniGame<GobeletsPlan, GobeletsMeasure> = {
  draw,
  points: (plan, { cup, ms }) => (cup === null || cup !== plan.end ? 0 : 100 - clamp(Math.round((ms - 700) / 45), 0, 30)),
  word: (plan, { cup, ms }) => (cup === null ? { word: 'none' } : cup === plan.end ? { word: 'found', ms } : { word: 'empty' }),
  label: (plan, { cup, ms }) => (cup === null ? { t: 'none' } : cup === plan.end ? { t: 'seconds', ms } : { t: 'empty' }),
  parse: (plan, { cup, ms }) =>
    (cup === null || isInt(cup, 0, 2)) && isInt(ms, 0, plan.answerMs) ? { id: 'gobelets', cup, ms } : null,
  idle: () => ({ id: 'gobelets', cup: null, ms: 0 }),
  playMs: (plan) => MINI_LEAD_IN_MS + cupsShuffleMs(plan) + plan.answerMs,
  minMs: (plan, { cup, ms }) => MINI_LEAD_IN_MS + cupsShuffleMs(plan) + (cup === null ? plan.answerMs : ms),
  bot: (plan, rng, skill) => ({
    id: 'gobelets',
    cup: rng.chance(0.5 + 0.46 * skill) ? plan.end : (plan.end + rng.int(1, 2)) % 3,
    ms: Math.round(between(rng, 500, 1_900 - 800 * skill)),
  }),
}
