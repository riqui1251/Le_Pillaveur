import { MINI_LEAD_IN_MS, clamp, gauss, gentle, isInt, type MiniGame } from './kit'

/** À ras bord : porter les verres d'une table à l'autre sans les renverser. */
export type RasbordPlan = {
  id: 'rasbord'
  durationMs: number
  /** La table d'où il part : 0 à gauche, 1 à droite. */
  from: 0 | 1
}
/** Ce qui reste dans chaque verre posé, en pour cent ; `ms` : l'instant du dernier. */
export type RasbordMeasure = { id: 'rasbord'; served: readonly number[]; ms: number }

export const RASBORD_GLASSES = 4
/** Où il s'arrête, contre chaque table. */
export const RASBORD_ENDS = [84, 276] as const
/** Le verre se pose quand il est arrivé, presque à l'arrêt. */
export const RASBORD_THERE = 7
export const RASBORD_STILL = 70
/** Le temps de prendre le verre suivant. */
export const RASBORD_TAKE_MS = 260
export const RASBORD_STEP_MS = 8

/** Le verre et son liquide. `tilt` : 1, il affleure au bord ; positif, il monte du côté droit. */
export type Carried = { x: number; speed: number; tilt: number; swing: number; level: number }
export const fullGlass = (x: number): Carried => ({ x, speed: 0, tilt: 0, swing: 0, level: 100 })

/** La main suit le doigt sans à-coup, et ne tire jamais plus fort que ça. */
const GRIP = 15
const STRONGEST = 3_400
/** L'accélération qui amène le liquide au bord, la cadence de sa houle, et ce qui la calme. */
const RIM = 960
const SLOSH = 14
const CALM = 4.4
/** Un verre entamé laisse de la place ; ce qui dépasse coule à cette vitesse. */
const ROOM = 34
const POUR = 105

/** Un pas de huit millisecondes : le doigt tire le verre vers `goal`. */
export function carry({ x, speed, tilt, swing, level }: Carried, goal: number): Carried {
  const dt = RASBORD_STEP_MS / 1000
  const push = clamp(GRIP * GRIP * (goal - x) - 2 * GRIP * speed, -STRONGEST, STRONGEST)
  const faster = speed + push * dt
  const wave = swing + (SLOSH * SLOSH * (-push / RIM - tilt) - CALM * swing) * dt
  const now = tilt + wave * dt
  const over = Math.abs(now) - 1 - (100 - level) / ROOM
  return { x: x + faster * dt, speed: faster, tilt: now, swing: wave, level: over > 0 ? Math.max(0, level - over * POUR * dt) : level }
}

const kept = ({ served }: RasbordMeasure) => served.reduce((sum, level) => sum + level, 0)

export const rasbord: MiniGame<RasbordPlan, RasbordMeasure> = {
  draw: (rng, speed) => ({ id: 'rasbord', durationMs: Math.round(8_600 * gentle(speed)), from: rng.chance(0.5) ? 1 : 0 }),
  // Trois gouttes de moins par verre ne se voient pas.
  points: (_plan, measure) => Math.round((100 * measure.served.reduce((sum, level) => sum + Math.min(1, level / 97), 0)) / RASBORD_GLASSES),
  word(_plan, measure) {
    const n = measure.served.length
    if (n === 0) return { word: 'none' }
    const full = Math.round(kept(measure) / n)
    return n === RASBORD_GLASSES && full >= 97 ? { word: 'perfect' } : { word: 'served', n, total: RASBORD_GLASSES, more: full }
  },
  label: (_plan, measure) => ({ t: 'percent', n: Math.round(kept(measure) / RASBORD_GLASSES) }),
  parse: (plan, { served, ms }) =>
    Array.isArray(served) &&
    served.length <= RASBORD_GLASSES &&
    served.every((level) => isInt(level, 0, 100)) &&
    isInt(ms, served.length * RASBORD_TAKE_MS, plan.durationMs)
      ? { id: 'rasbord', served, ms }
      : null,
  idle: () => ({ id: 'rasbord', served: [], ms: 0 }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { served, ms }) => MINI_LEAD_IN_MS + (served.length === RASBORD_GLASSES ? ms : plan.durationMs),
  bot(plan, rng, skill) {
    const glasses = rng.chance(1.15 - skill) ? RASBORD_GLASSES - 1 : RASBORD_GLASSES
    return {
      id: 'rasbord',
      served: Array.from({ length: glasses }, () => Math.round(clamp(gauss(rng, 58 + 44 * skill, 24 - 22 * skill), 0, 100))),
      ms: Math.round(plan.durationMs * (glasses === RASBORD_GLASSES ? 0.9 : 0.78)),
    }
  },
}
