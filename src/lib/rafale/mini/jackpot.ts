import { MINI_LEAD_IN_MS, between, clamp, gentle, isTimeline, trim, type MiniGame } from './kit'

/** Un rouleau : la case devant la ligne au départ, et le temps que chacune met à passer. */
export type JackpotReel = { from: number; stepMs: number }
/** Jackpot : arrêter trois rouleaux sur son propre pion. */
export type JackpotPlan = { id: 'jackpot'; durationMs: number; reels: readonly JackpotReel[] }
/** L'instant où chaque rouleau s'est arrêté, de gauche à droite. */
export type JackpotMeasure = { id: 'jackpot'; stops: readonly number[] }

export const JACKPOT_REELS = 3
/** Sept images par rouleau ; le pion est la première. */
export const JACKPOT_FACES = 7
export const JACKPOT_GAP_MS = 150
const PACES = [300, 262, 226]

/** Combien de cases ont défilé. */
export const reelAt = ({ from, stepMs }: JackpotReel, t: number) => from + t / stepMs
/** L'image qui s'arrête sur la ligne ; 0, c'est le pion. */
export const reelFace = (reel: JackpotReel, t: number) => ((Math.round(reelAt(reel, t)) % JACKPOT_FACES) + JACKPOT_FACES) % JACKPOT_FACES
const near = (face: number) => (face === 0 ? 1 : face === 1 || face === JACKPOT_FACES - 1 ? 0.4 : 0)

const lined = ({ reels }: JackpotPlan, { stops }: JackpotMeasure) => stops.filter((t, i) => reelFace(reels[i], t) === 0).length

export const jackpot: MiniGame<JackpotPlan, JackpotMeasure> = {
  draw: (rng, speed) => ({
    id: 'jackpot',
    durationMs: Math.round(9_000 * gentle(speed)),
    reels: PACES.map((ms) => ({ from: trim(between(rng, 0, JACKPOT_FACES), 2), stepMs: Math.round(ms * between(rng, 0.95, 1.05) * gentle(speed)) })),
  }),
  points: ({ reels }, { stops }) => Math.round((100 * stops.reduce((sum, t, i) => sum + near(reelFace(reels[i], t)), 0)) / JACKPOT_REELS),
  word(plan, measure) {
    const n = lined(plan, measure)
    if (n === JACKPOT_REELS) return { word: 'jackpot' }
    if (measure.stops.length === 0) return { word: 'idle' }
    return n === 0 ? { word: 'none' } : { word: 'lined', n, total: JACKPOT_REELS }
  },
  label: (plan, measure) => ({ t: 'of', n: lined(plan, measure), goal: JACKPOT_REELS }),
  parse: (plan, { stops }) => (isTimeline(stops, JACKPOT_REELS, plan.durationMs, JACKPOT_GAP_MS) ? { id: 'jackpot', stops } : null),
  idle: () => ({ id: 'jackpot', stops: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { stops }) => MINI_LEAD_IN_MS + (stops.length === JACKPOT_REELS ? stops[JACKPOT_REELS - 1] : plan.durationMs),
  bot(plan, rng, skill) {
    let t = between(rng, 300, 900)
    const stops = plan.reels.map((reel) => {
      // Il attend son pion, et tape un peu avant ou un peu après.
      while (reelFace(reel, t) !== 0) t += 10
      const at = t + reel.stepMs / 2 + between(rng, -1, 1) * reel.stepMs * (2.1 - 2 * skill)
      t = at + between(rng, 260, 620)
      return Math.round(clamp(at, 0, Infinity))
    })
    return { id: 'jackpot', stops: stops.filter((at, i) => at <= plan.durationMs && (i === 0 || at - stops[i - 1] >= JACKPOT_GAP_MS)) }
  },
}
