import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, gentle, isInt, isMoves, type MiniGame } from './kit'

/** Une vague : les dalles rougissent à `atMs`, s'enfoncent à `sinkMs` ; celles de `cool` ne bougent pas. */
export type LaveWave = { atMs: number; sinkMs: number; cool: readonly number[] }
/** Le sol, c'est de la lave : être sur une dalle froide quand les autres s'enfoncent. */
export type LavePlan = { id: 'lave'; durationMs: number; waves: readonly LaveWave[] }
/** Chaque saut : quand, et sur quelle dalle. */
export type LaveHop = readonly [at: number, tile: number]
export type LaveMeasure = { id: 'lave'; hops: readonly LaveHop[] }

export const LAVE_TILES = 9
/** Il part de la dalle du milieu, qui rougit à chaque vague. */
export const LAVE_START = 4
/** Le temps passé sous la lave. */
export const LAVE_UNDER_MS = 380
const PAUSE_MS = 120
/** Sauter à peine trop tard compte encore. */
const GRACE_MS = 70
const MAX_HOPS = 60
/** Combien de dalles restent froides, vague après vague. */
const COOL = [4, 3, 2, 2, 1, 1]

/** La dalle sous ses pieds à cet instant. */
export const laveTile = (hops: readonly LaveHop[], t: number) => hops.reduce((tile, [at, to]) => (at <= t ? to : tile), LAVE_START)

/** Pour chaque vague, l'instant où il s'est brûlé, ou null. */
export function laveBurns({ waves }: LavePlan, hops: readonly LaveHop[], until = Infinity): (number | null)[] {
  return waves.map(({ sinkMs, cool }) => {
    const from = sinkMs + GRACE_MS
    if (until < from) return null
    if (!cool.includes(laveTile(hops, from))) return from
    const dip = hops.find(([at, tile]) => at > from && at <= Math.min(until, sinkMs + LAVE_UNDER_MS) && !cool.includes(tile))
    return dip ? dip[0] : null
  })
}

function draw(rng: SeededRng, speed: number): LavePlan {
  const k = gentle(speed)
  let t = 480
  let last: readonly number[] = []
  const waves = COOL.map((count, i): LaveWave => {
    const atMs = Math.round(t)
    const sinkMs = Math.round(t + (1_060 - 40 * i) * k)
    // Une dalle froide rougit toujours à la vague suivante : personne ne garde sa place.
    const cool = rng.shuffle(Array.from({ length: LAVE_TILES }, (_, tile) => tile).filter((tile) => tile !== LAVE_START && !last.includes(tile))).slice(0, count)
    last = cool
    t = sinkMs + LAVE_UNDER_MS + PAUSE_MS
    return { atMs, sinkMs, cool }
  })
  return { id: 'lave', durationMs: waves[waves.length - 1].sinkMs + LAVE_UNDER_MS, waves }
}

const safe = (plan: LavePlan, { hops }: LaveMeasure) => laveBurns(plan, hops).filter((burn) => burn === null).length

export const lave: MiniGame<LavePlan, LaveMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * safe(plan, measure)) / plan.waves.length),
  word(plan, measure) {
    const n = safe(plan, measure)
    if (n === plan.waves.length) return { word: 'perfect' }
    return n === 0 ? { word: 'none' } : { word: 'safe', n, total: plan.waves.length }
  },
  label: (plan, measure) => ({ t: 'of', n: safe(plan, measure), goal: plan.waves.length }),
  parse: (plan, { hops }) =>
    isMoves(hops, MAX_HOPS, plan.durationMs, (tile) => isInt(tile, 0, LAVE_TILES - 1)) ? { id: 'lave', hops } : null,
  idle: () => ({ id: 'lave', hops: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot: (plan, rng, skill) => ({
    id: 'lave',
    hops: plan.waves.map(({ atMs, sinkMs, cool }, i): LaveHop => {
      const slip = rng.chance((0.5 - 0.5 * skill) * (0.6 + 0.16 * i))
      const at = atMs + between(rng, 260, 480)
      return [Math.round(Math.min(at, sinkMs)), slip ? (rng.pick(cool) + 1 + rng.int(0, 2)) % LAVE_TILES : rng.pick(cool)]
    }),
  }),
}
