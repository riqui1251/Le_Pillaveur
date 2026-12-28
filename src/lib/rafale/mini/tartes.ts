import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isMoves, type MiniGame } from './kit'

/** Une volée : quand elle s'écrase. La première tarte vise le pion là où il est ; `other` : l'écart d'une seconde, 0 s'il n'y en a pas. */
export type TartesVolley = { atMs: number; other: 0 | 1 | 2 }
/** Tarte à la crème : trois places, et il ne fait jamais bon rester sur la sienne. */
export type TartesPlan = { id: 'tartes'; durationMs: number; flyMs: number; volleys: readonly TartesVolley[] }
/** Chaque pas de côté : quand, et vers où. */
export type TartesMove = readonly [at: number, way: number]
export type TartesMeasure = { id: 'tartes'; moves: readonly TartesMove[] }

export const TARTES_LANES = 3
const VOLLEYS = 9
const MAX_MOVES = 80

/** Sa place à cet instant, de 0 à gauche à 2 à droite. */
export const tartesLane = (moves: readonly TartesMove[], t: number) =>
  moves.reduce((lane, [at, way]) => (at <= t ? clamp(lane + way, 0, TARTES_LANES - 1) : lane), 1)

/** Les places visées par cette volée : elles se décident au moment du lancer. */
export function tartesAim({ flyMs, volleys }: TartesPlan, moves: readonly TartesMove[], volley: number): number[] {
  const { atMs, other } = volleys[volley]
  const lane = tartesLane(moves, atMs - flyMs)
  return other === 0 ? [lane] : [lane, (lane + other) % TARTES_LANES]
}
export const tartesHits = (plan: TartesPlan, moves: readonly TartesMove[], volley: number) =>
  tartesAim(plan, moves, volley).includes(tartesLane(moves, plan.volleys[volley].atMs))

function draw(rng: SeededRng, speed: number): TartesPlan {
  const k = gentle(speed)
  const flyMs = Math.round(800 * k)
  let t = 480 + flyMs
  // Une tarte à la fois pour commencer, puis presque toujours deux : il ne reste qu'une place.
  const volleys = Array.from({ length: VOLLEYS }, (_, i): TartesVolley => {
    const volley = { atMs: Math.round(t), other: i < 2 || rng.chance(0.15) ? 0 : rng.pick([1, 2] as const) } as const
    t += flyMs + between(rng, 60, 150)
    return volley
  })
  return { id: 'tartes', durationMs: volleys[VOLLEYS - 1].atMs + 240, flyMs, volleys }
}

const dodged = (plan: TartesPlan, { moves }: TartesMeasure) => plan.volleys.filter((_, volley) => !tartesHits(plan, moves, volley)).length

/** La place libre la plus proche. */
export function tartesEscape(plan: TartesPlan, moves: readonly TartesMove[], volley: number): number {
  const aim = tartesAim(plan, moves, volley)
  const lane = aim[0]
  return Array.from({ length: TARTES_LANES }, (_, i) => i)
    .filter((i) => !aim.includes(i))
    .reduce((a, b) => (Math.abs(b - lane) < Math.abs(a - lane) ? b : a))
}

export const tartes: MiniGame<TartesPlan, TartesMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * dodged(plan, measure)) / VOLLEYS),
  word(plan, measure) {
    const n = dodged(plan, measure)
    if (n === VOLLEYS) return { word: 'perfect' }
    return n === 0 ? { word: 'none' } : { word: 'dodged', n, total: VOLLEYS }
  },
  label: (plan, measure) => ({ t: 'of', n: dodged(plan, measure), goal: VOLLEYS }),
  parse: (plan, { moves }) => (isMoves(moves, MAX_MOVES, plan.durationMs, (way) => way === 1 || way === -1) ? { id: 'tartes', moves } : null),
  idle: () => ({ id: 'tartes', moves: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot(plan, rng, skill) {
    const moves: TartesMove[] = []
    plan.volleys.forEach(({ atMs }, i) => {
      if (rng.chance(0.62 - 0.62 * skill)) return
      const from = tartesLane(moves, atMs - plan.flyMs)
      const to = rng.chance(0.4 - 0.42 * skill) ? rng.int(0, TARTES_LANES - 1) : tartesEscape(plan, moves, i)
      const start = atMs - plan.flyMs * between(rng, 0.45, 0.7)
      for (let step = 0; step < Math.abs(to - from); step += 1) moves.push([Math.round(start + 150 * step), Math.sign(to - from)])
    })
    return { id: 'tartes', moves }
  },
}
