import { createRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, type MiniGame } from './kit'

/** Où es-tu ? : retrouver son pion au milieu des sosies. La foule se redessine partout à partir de sa graine. */
export type FoulePlan = { id: 'foule'; durationMs: number; crowd: number; me: number }
export type FouleMeasure = { id: 'foule'; ms: number | null; misses: number }

export type CrowdPlace = { x: number; y: number; mirrored: boolean; size: number; beat: number }

const ROWS = 6
const PER_ROW = 5
const MAX_MISSES = 60

/** Des rangées en quinconce : chaque pion laisse voir le visage de celui de derrière. */
export function crowdPlaces(crowd: number): CrowdPlace[] {
  const rng = createRng(crowd)
  const places: CrowdPlace[] = []
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < PER_ROW + (row % 2); col += 1) {
      const x = row % 2 ? 24 + col * 62.4 : 52 + col * 64
      places.push({
        x: Math.round(x + between(rng, -8, 8)),
        y: Math.round(116 + row * 66 + between(rng, -7, 7)),
        mirrored: rng.chance(0.5),
        size: between(rng, 0.94, 1.06),
        beat: rng.next(),
      })
    }
  }
  return places
}

export const foule: MiniGame<FoulePlan, FouleMeasure> = {
  draw(rng, speed) {
    const crowd = rng.int(1, 1e9)
    // Ni au bord ni au premier rang : là, on se trouverait sans chercher.
    const hidden = crowdPlaces(crowd).flatMap(({ x, y }, i) => (x > 40 && x < 320 && y < 420 ? [i] : []))
    return { id: 'foule', durationMs: Math.round(7_000 * gentle(speed)), crowd, me: rng.pick(hidden) }
  },
  points: (_plan, { ms, misses }) =>
    ms === null ? 0 : Math.max(5, clamp(Math.round(100 - (ms - 900) / 42), 20, 100) - 12 * misses),
  word: (_plan, { ms, misses }) => (ms === null ? { word: 'lost' } : { word: 'found', ms, more: misses }),
  label: (_plan, { ms, misses }) => (ms === null ? { t: 'never' } : { t: 'seconds', ms, misses }),
  parse: (plan, { ms, misses }) =>
    (ms === null || isInt(ms, 0, plan.durationMs)) && isInt(misses, 0, MAX_MISSES) ? { id: 'foule', ms, misses } : null,
  idle: () => ({ id: 'foule', ms: null, misses: 0 }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { ms }) => MINI_LEAD_IN_MS + (ms ?? plan.durationMs),
  bot(plan, rng, skill) {
    const ms = Math.round(Math.max(620, gauss(rng, 3_300 - 1_900 * skill, 700)))
    return { id: 'foule', ms: ms > plan.durationMs ? null : ms, misses: rng.chance(0.3 - 0.25 * skill) ? 1 : 0 }
  },
}
