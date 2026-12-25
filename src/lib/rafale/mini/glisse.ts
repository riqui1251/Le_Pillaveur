import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, trim, type MiniGame } from './kit'

type Vector = readonly [dx: number, dy: number]

/** Glissade : tirer le pion vers soi, le lâcher, l'arrêter sur le sous-bock. */
export type GlissePlan = { id: 'glisse'; durationMs: number; target: Vector }
/** De combien il a été tiré à chaque lâcher, au dixième d'unité. */
export type GlisseMeasure = { id: 'glisse'; pulls: readonly Vector[] }

export const SLIDE_START: Vector = [180, 356]
export const SLIDE_BAR = { left: 34, right: 326, top: 34 } as const
export const SLIDE_PULL_MAX = 96
/** En dessous, le pion revient à sa place : ce n'était pas un tir. */
export const SLIDE_PULL_MIN = 9
export const SLIDE_TRIES = 2
/** Un tir à moins de ça du centre n'appelle pas de second essai. */
export const SLIDE_BULLSEYE = 7
const SLIDE_POWER = 3.3
/** Unités de scène par centimètre annoncé. */
const UNITS_PER_CM = 4

export type Slide = { x: number; y: number; fallen: boolean; gap: number }

/** Où s'arrête le pion ; `fallen` : il a quitté le comptoir. */
export function slideTo(plan: GlissePlan, [dx, dy]: Vector): Slide {
  const x = SLIDE_START[0] - dx * SLIDE_POWER
  const y = SLIDE_START[1] - dy * SLIDE_POWER
  const fallen = y < SLIDE_BAR.top || x < SLIDE_BAR.left || x > SLIDE_BAR.right
  return { x, y, fallen, gap: Math.hypot(x - plan.target[0], y - plan.target[1]) }
}

export const slideFlightMs = (slide: Slide, [dx, dy]: Vector) =>
  480 + 2.5 * Math.hypot(slide.x - SLIDE_START[0] - dx, slide.y - SLIDE_START[1] - dy)

export const slideCm = (gap: number) => Math.round(gap / UNITS_PER_CM)

/** Le tir qui reste sur le comptoir, au plus près ; null : tous par terre. */
function nearest(plan: GlissePlan, measure: GlisseMeasure): number | null {
  const kept = measure.pulls.map((pull) => slideTo(plan, pull)).filter((slide) => !slide.fallen)
  return kept.length > 0 ? slideCm(Math.min(...kept.map((slide) => slide.gap))) : null
}

const roundPull = ([dx, dy]: Vector): Vector => [trim(dx, 1), trim(dy, 1)]
const isPull = (pull: unknown): pull is Vector =>
  Array.isArray(pull) &&
  pull.length === 2 &&
  pull.every((v) => typeof v === 'number' && Number.isFinite(v)) &&
  pull[1] >= 0 &&
  Math.hypot(pull[0], pull[1]) >= SLIDE_PULL_MIN &&
  Math.hypot(pull[0], pull[1]) <= SLIDE_PULL_MAX + 0.2

export const glisse: MiniGame<GlissePlan, GlisseMeasure> = {
  draw: (rng, speed) => ({
    id: 'glisse',
    durationMs: Math.round(8_200 * gentle(speed)),
    target: [Math.round(between(rng, 104, 256)), Math.round(between(rng, 92, 196))],
  }),
  points: (plan, measure) =>
    measure.pulls.reduce((best, pull) => {
      const slide = slideTo(plan, pull)
      return Math.max(best, slide.fallen ? 0 : clamp(Math.round(107 - 0.95 * slide.gap), 0, 100))
    }, 0),
  word(plan, measure) {
    if (measure.pulls.length === 0) return { word: 'none' }
    const cm = nearest(plan, measure)
    if (cm === null) return { word: 'fallen', n: measure.pulls.length }
    return cm <= 1 ? { word: 'bullseye' } : { word: 'away', n: cm }
  },
  label(plan, measure) {
    if (measure.pulls.length === 0) return { t: 'none' }
    const cm = nearest(plan, measure)
    if (cm === null) return { t: 'fallen' }
    return cm <= 1 ? { t: 'exact' } : { t: 'cm', n: cm }
  },
  parse: (_plan, { pulls }) =>
    Array.isArray(pulls) && pulls.length <= SLIDE_TRIES && pulls.every(isPull) ? { id: 'glisse', pulls: pulls.map(roundPull) } : null,
  idle: () => ({ id: 'glisse', pulls: [] }),
  // Le pion lâché au gong finit sa course.
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs + 2_300,
  minMs(plan, measure) {
    const slides = measure.pulls.map((pull) => ({ pull, slide: slideTo(plan, pull) }))
    const over = slides.length === SLIDE_TRIES || slides.some(({ slide }) => !slide.fallen && slide.gap <= SLIDE_BULLSEYE)
    if (!over) return MINI_LEAD_IN_MS + plan.durationMs
    // Un tir trop long s'arrête au bord : il ne dure pas toute sa course.
    return MINI_LEAD_IN_MS + slides.reduce((total, { pull, slide }) => total + (slide.fallen ? 0 : slideFlightMs(slide, pull)), 0)
  },
  bot(plan, rng, skill) {
    const right: Vector = [(SLIDE_START[0] - plan.target[0]) / SLIDE_POWER, (SLIDE_START[1] - plan.target[1]) / SLIDE_POWER]
    const pull = (spread: number): Vector => {
      const dx = right[0] + gauss(rng, 0, spread * 0.6)
      const dy = Math.max(SLIDE_PULL_MIN, right[1] + gauss(rng, 0, spread))
      const tooFar = Math.max(1, Math.hypot(dx, dy) / SLIDE_PULL_MAX)
      return roundPull([dx / tooFar, dy / tooFar])
    }
    return { id: 'glisse', pulls: [pull(34 - 14 * skill), pull(20 - 13 * skill)] }
  },
}
