import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isAnswers, isInt, type MiniGame } from './kit'

/** Une fusée : quand elle part, d'où, et la hauteur de son sommet. */
export type ArtificeRocket = { atMs: number; x: number; top: number }
/** Feu d'artifice : toucher chaque fusée au sommet de sa course. */
export type ArtificePlan = { id: 'artifice'; durationMs: number; riseMs: number; rockets: readonly ArtificeRocket[] }
/** Pour chaque fusée : combien de temps après son départ le doigt l'a touchée. */
export type ArtificeMeasure = { id: 'artifice'; lit: readonly (number | null)[] }

const ROCKETS = 9
export const ARTIFICE_GROUND = 418
/** Passé son sommet, elle retombe et s'éteint. */
export const ARTIFICE_LIFE = 1.5
/** Plus tôt, elle sort à peine de son mortier. */
export const ARTIFICE_FUSE_MS = 160

export function rocketAt({ riseMs }: ArtificePlan, { atMs, x, top }: ArtificeRocket, t: number) {
  const k = (t - atMs) / riseMs
  return { x, y: ARTIFICE_GROUND - (ARTIFICE_GROUND - top) * (1 - (1 - k) ** 2), k }
}
/** De 0,3 pour une fusée touchée n'importe quand à 1 au sommet. */
export const rocketBloom = ({ riseMs }: ArtificePlan, ms: number) => clamp(1 - (Math.abs(ms - riseMs) - 110) / 420, 0.3, 1)

const blooms = (plan: ArtificePlan, { lit }: ArtificeMeasure) => lit.map((ms) => (ms === null ? 0 : rocketBloom(plan, ms)))

export const artifice: MiniGame<ArtificePlan, ArtificeMeasure> = {
  draw(rng, speed) {
    const k = gentle(speed)
    const riseMs = Math.round(1_260 * k)
    let t = 300
    let x = rng.int(110, 250)
    const rockets = Array.from({ length: ROCKETS }, (): ArtificeRocket => {
      const rocket = { atMs: Math.round(t), x, top: rng.int(96, 214) }
      t += between(rng, 560, 780) * k
      // Jamais deux de suite au même endroit.
      const shift = rng.int(86, 170) * (rng.chance(0.5) ? 1 : -1)
      x = x + shift < 46 || x + shift > 314 ? x - shift : x + shift
      x = clamp(x, 46, 314)
      return rocket
    })
    return { id: 'artifice', durationMs: rockets[ROCKETS - 1].atMs + Math.round(riseMs * ARTIFICE_LIFE), riseMs, rockets }
  },
  points: (plan, measure) => Math.round((100 * blooms(plan, measure).reduce((sum, bloom) => sum + bloom, 0)) / ROCKETS),
  word(plan, measure) {
    const all = blooms(plan, measure)
    if (all.every((bloom) => bloom === 0)) return { word: 'none' }
    const n = all.filter((bloom) => bloom >= 0.8).length
    return n === ROCKETS ? { word: 'perfect' } : { word: 'bloomed', n, total: ROCKETS }
  },
  label: (plan, measure) => ({ t: 'of', n: blooms(plan, measure).filter((bloom) => bloom >= 0.8).length, goal: ROCKETS }),
  parse: (plan, { lit }) =>
    isAnswers(lit, ROCKETS, (ms) => isInt(ms, ARTIFICE_FUSE_MS, Math.round(plan.riseMs * ARTIFICE_LIFE))) ? { id: 'artifice', lit } : null,
  idle: () => ({ id: 'artifice', lit: Array.from({ length: ROCKETS }, () => null) }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot: (plan, rng, skill) => ({
    id: 'artifice',
    lit: plan.rockets.map(() =>
      rng.chance(0.62 + 0.4 * skill)
        ? Math.round(clamp(gauss(rng, plan.riseMs, 440 - 420 * skill), ARTIFICE_FUSE_MS, plan.riseMs * ARTIFICE_LIFE - 1))
        : null
    ),
  }),
}
