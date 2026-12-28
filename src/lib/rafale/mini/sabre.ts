import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isAnswers, isInt, type MiniGame } from './kit'

/** Ce qui vole : 0, le pion lui-même ; 1 à 5, un fruit. */
export type SabreFlight = {
  atMs: number
  x: number
  /** De combien il dérive d'un bout à l'autre de son vol. */
  drift: number
  /** Le haut de sa course. */
  top: number
  kind: number
}
/** Salade de fruits : trancher ce qui vole, sauf son propre pion. */
export type SabrePlan = { id: 'sabre'; durationMs: number; airMs: number; flights: readonly SabreFlight[] }
/** Pour chaque vol, dans l'ordre du plan : au bout de combien de temps le doigt l'a tranché. */
export type SabreMeasure = { id: 'sabre'; cuts: readonly (number | null)[] }

export const SABRE_FRUITS = 5
/** Ils partent d'en dessous de la scène. */
const FLOOR = 530
/** Combien de fruits et de pions à chaque volée. */
const VOLLEYS = [[1, 0], [2, 0], [2, 1], [3, 0], [2, 1], [3, 1]] as const
const FRUITS = VOLLEYS.reduce((sum, [fruits]) => sum + fruits, 0)

export function sabreAt({ airMs }: SabrePlan, { atMs, x, drift, top }: SabreFlight, t: number) {
  const k = (t - atMs) / airMs
  return { x: x + drift * k, y: FLOOR - (FLOOR - top) * 4 * k * (1 - k), k }
}

function draw(rng: SeededRng, speed: number): SabrePlan {
  const k = gentle(speed)
  const airMs = Math.round(1_800 * k)
  const flights = VOLLEYS.flatMap(([fruits, selves], volley) => {
    const count = fruits + selves
    const kinds = rng.shuffle([...Array.from({ length: fruits }, () => rng.int(1, SABRE_FRUITS)), ...Array.from({ length: selves }, () => 0)])
    // Une colonne chacun : deux choses qui se croisent, et trancher l'une sans l'autre serait un coup de chance.
    return kinds.map((kind, i): SabreFlight => {
      const x = Math.round(count === 1 ? rng.int(130, 230) : 62 + (236 * (i + between(rng, -0.12, 0.12))) / (count - 1))
      const drift = Math.round(between(rng, 6, 34) * (x > 180 ? -1 : 1))
      return { atMs: Math.round((220 + 1_120 * volley + between(rng, 0, 150)) * k), x, drift, top: rng.int(92, 200), kind }
    })
  })
  return { id: 'sabre', durationMs: Math.max(...flights.map(({ atMs }) => atMs)) + airMs, airMs, flights }
}

const count = ({ flights }: SabrePlan, { cuts }: SabreMeasure) => ({
  fruits: flights.filter(({ kind }, i) => kind > 0 && cuts[i] !== null).length,
  selves: flights.filter(({ kind }, i) => kind === 0 && cuts[i] !== null).length,
})

export const sabre: MiniGame<SabrePlan, SabreMeasure> = {
  draw,
  points(plan, measure) {
    const { fruits, selves } = count(plan, measure)
    return clamp(Math.round((100 * fruits) / FRUITS) - 15 * selves, 0, 100)
  },
  word(plan, measure) {
    const { fruits, selves } = count(plan, measure)
    return { word: 'sliced', n: fruits, total: FRUITS, more: selves }
  },
  label(plan, measure) {
    const { fruits, selves } = count(plan, measure)
    return { t: 'of', n: fruits, goal: FRUITS, misses: selves }
  },
  parse: (plan, { cuts }) => (isAnswers(cuts, plan.flights.length, (ms) => isInt(ms, 0, plan.airMs)) ? { id: 'sabre', cuts } : null),
  idle: (plan) => ({ id: 'sabre', cuts: plan.flights.map(() => null) }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot: (plan, rng, skill) => ({
    id: 'sabre',
    cuts: plan.flights.map(({ kind }) => (rng.chance(kind > 0 ? 0.42 + 0.55 * skill : 0.4 - 0.42 * skill) ? Math.round(plan.airMs * between(rng, 0.35, 0.72)) : null)),
  }),
}
