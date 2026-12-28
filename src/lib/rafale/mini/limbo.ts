import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isHolds, trim, type Hold, type LiveHold, type MiniGame } from './kit'

/** Un obstacle : quand il passe au-dessus de lui, pendant combien de temps, et combien il faut se pencher (0 à 1). */
export type LimboBar = { atMs: number; wideMs: number; need: number }
/** Limbo : tenir pour se pencher sous les barres, se relever avant de tomber à la renverse. */
export type LimboPlan = { id: 'limbo'; durationMs: number; pace: number; bars: readonly LimboBar[] }
export type LimboMeasure = { id: 'limbo'; holds: readonly Hold[] }

/** Le temps de se pencher tout à fait, puis de se relever. */
const DOWN_MS = 300
const UP_MS = 210
/** Penché plus longtemps que ça, il tombe sur le dos. */
export const LIMBO_LIMIT_MS = 1_300
export const LIMBO_BACK_MS = 760
/** La moitié de sa largeur, en temps. */
const BODY_MS = 62
/** Frôler la barre n'est pas la faire tomber. */
const GRAZE = 0.07
const STEP_MS = 10
const BARS = 6
export const LIMBO_MAX_HOLDS = 60

export type LimboRun = {
  /** De 0, debout, à 1, plié au plus bas. */
  bend: number
  /** Depuis combien de temps il est penché. */
  heldMs: number
  /** Jusqu'à quand il reste sur le dos. */
  downUntil: number
  /** Pour chaque barre, l'instant du choc. */
  bumps: readonly (number | null)[]
  falls: readonly number[]
}

export const limboHalfMs = ({ wideMs }: LimboBar) => wideMs / 2 + BODY_MS

/** La danse, refaite par pas de dix millisecondes depuis les appuis. */
export function limboRun(plan: LimboPlan, holds: readonly LiveHold[], until = plan.durationMs): LimboRun {
  const bumps: (number | null)[] = plan.bars.map(() => null)
  const falls: number[] = []
  let bend = 0
  let heldMs = 0
  let downUntil = -1
  let h = 0
  for (let t = 0; t < until; t += STEP_MS) {
    while (h < holds.length && (holds[h][1] ?? Infinity) <= t) h += 1
    const held = h < holds.length && holds[h][0] <= t
    const down = t < downUntil
    if (down) heldMs = 0
    else if (held) {
      bend = Math.min(1, bend + STEP_MS / DOWN_MS)
      heldMs += STEP_MS
      if (heldMs > LIMBO_LIMIT_MS) {
        falls.push(t)
        downUntil = t + LIMBO_BACK_MS
      }
    } else {
      bend = Math.max(0, bend - STEP_MS / UP_MS)
      heldMs = 0
    }
    plan.bars.forEach((bar, i) => {
      if (bumps[i] !== null || Math.abs(t - bar.atMs) > limboHalfMs(bar)) return
      if (down || bend < bar.need - GRAZE) bumps[i] = t
    })
  }
  return { bend, heldMs, downUntil, bumps, falls }
}

/** Un appui par barre, de `early` ms d'avance ; `late` : de combien il se trompe. */
export const limboPilot = (plan: LimboPlan, early: number, late: () => number): Hold[] => {
  let free = 0
  return plan.bars.flatMap((bar): Hold[] => {
    const from = Math.round(Math.max(free, bar.atMs - limboHalfMs(bar) - bar.need * DOWN_MS - early + late()))
    const to = Math.round(Math.min(plan.durationMs, bar.atMs + limboHalfMs(bar) + 20 + Math.max(-140, late())))
    if (to <= from) return []
    free = to
    return [[from, to]]
  })
}

function draw(rng: SeededRng, speed: number): LimboPlan {
  const k = gentle(speed)
  const wides = [60, ...rng.shuffle([60, 60, rng.int(230, 320), rng.int(360, 440), rng.int(480, 560)])]
  let t = 1_850 * k
  const bars = wides.map((wide, i): LimboBar => {
    if (i > 0) t += (wides[i - 1] + wide) / 2 + between(rng, 850, 980) * k
    return { atMs: Math.round(t), wideMs: wide, need: trim(i === 0 ? 0.6 : between(rng, 0.45, 0.92), 2) }
  })
  return { id: 'limbo', durationMs: Math.round(bars[BARS - 1].atMs + limboHalfMs(bars[BARS - 1]) + 220), pace: trim(0.22 / k, 4), bars }
}

const count = (plan: LimboPlan, { holds }: LimboMeasure) => {
  const { bumps, falls } = limboRun(plan, holds)
  return { under: bumps.filter((bump) => bump === null).length, falls: falls.length }
}

export const limbo: MiniGame<LimboPlan, LimboMeasure> = {
  draw,
  points(plan, measure) {
    const { under, falls } = count(plan, measure)
    return clamp(Math.round((100 * under) / BARS) - 8 * falls, 0, 100)
  },
  word(plan, measure) {
    const { under, falls } = count(plan, measure)
    if (under === BARS && falls === 0) return { word: 'perfect' }
    return under === 0 ? { word: 'none' } : { word: 'under', n: under, total: BARS, more: falls }
  },
  label(plan, measure) {
    const { under, falls } = count(plan, measure)
    return { t: 'of', n: under, goal: BARS, misses: falls }
  },
  parse: (plan, { holds }) => (isHolds(holds, LIMBO_MAX_HOLDS, plan.durationMs) ? { id: 'limbo', holds } : null),
  idle: () => ({ id: 'limbo', holds: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot: (plan, rng, skill) => ({ id: 'limbo', holds: limboPilot(plan, 90, () => between(rng, -1, 1) * (420 - 380 * skill)) }),
}
