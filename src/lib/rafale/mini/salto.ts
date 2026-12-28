import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isHolds, type Hold, type LiveHold, type MiniGame } from './kit'

/** Un saut : quand il quitte la toile, combien de temps il vole, et la durée d'un tour complet. */
export type SaltoLeap = { atMs: number; airMs: number; turnMs: number }
/** Salto : tenir pour tourner, lâcher pour retomber sur ses pieds. */
export type SaltoPlan = { id: 'salto'; durationMs: number; leaps: readonly SaltoLeap[] }
export type SaltoMeasure = { id: 'salto'; holds: readonly Hold[] }

const LEAPS = 5
/** Le temps passé dans la toile. */
export const SALTO_DIP_MS = 170
const MAX_HOLDS = 60

/** De combien de degrés il a tourné pendant ce saut, à cet instant. */
export const saltoAngle = ({ atMs, airMs, turnMs }: SaltoLeap, holds: readonly LiveHold[], t = Infinity) =>
  holds.reduce((sum, [from, to]) => sum + Math.max(0, Math.min(to ?? t, t, atMs + airMs) - Math.max(from, atMs)), 0) * (360 / turnMs)

/** Ce qui manque ou dépasse, en degrés, au plus proche d'un tour complet. */
const off = (angle: number) => Math.abs(angle - 360 * Math.max(1, Math.round(angle / 360)))
/** De 1, debout, à 0, sur la tête ou pas même tourné. */
export const saltoLanding = (angle: number) => clamp(1 - (off(angle) - 32) / 46, 0, 1)

function draw(rng: SeededRng, speed: number): SaltoPlan {
  const k = gentle(speed)
  let t = 520
  const leaps = Array.from({ length: LEAPS }, (): SaltoLeap => {
    const airMs = Math.round(between(rng, 1_320, 1_460) * k)
    const leap = { atMs: Math.round(t), airMs, turnMs: Math.round(between(rng, 620, 1_000) * k) }
    t = leap.atMs + airMs + SALTO_DIP_MS
    return leap
  })
  return { id: 'salto', durationMs: Math.round(t), leaps }
}

const landings = ({ leaps }: SaltoPlan, { holds }: SaltoMeasure) => leaps.map((leap) => saltoLanding(saltoAngle(leap, holds)))

export const salto: MiniGame<SaltoPlan, SaltoMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * landings(plan, measure).reduce((sum, landing) => sum + landing, 0)) / LEAPS),
  word(plan, measure) {
    if (measure.holds.length === 0) return { word: 'idle' }
    const n = landings(plan, measure).filter((landing) => landing >= 0.6).length
    if (n === LEAPS) return { word: 'perfect' }
    return n === 0 ? { word: 'none' } : { word: 'landed', n, total: LEAPS }
  },
  label: (plan, measure) => ({ t: 'of', n: landings(plan, measure).filter((landing) => landing >= 0.6).length, goal: LEAPS }),
  parse: (plan, { holds }) => (isHolds(holds, MAX_HOLDS, plan.durationMs) ? { id: 'salto', holds } : null),
  idle: () => ({ id: 'salto', holds: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot: (plan, rng, skill) => ({
    id: 'salto',
    holds: plan.leaps.map(({ atMs, airMs, turnMs }): Hold => {
      const from = Math.round(atMs + between(rng, 60, 240))
      const held = turnMs * gauss(rng, 1, 0.3 - 0.28 * skill)
      return [from, Math.round(clamp(from + held, from + 40, atMs + airMs))]
    }),
  }),
}
