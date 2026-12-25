import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, trim, type MiniGame } from './kit'

export type ClubFilling = 'ham' | 'salad' | 'cheese' | 'tomato' | 'bread'
export type ClubSlice = { kind: ClubFilling; periodMs: number; phase: number }
/** Club sandwich : lâcher chaque tranche au-dessus de la pile ; ce qui dépasse est coupé. */
export type ClubPlan = { id: 'club'; durationMs: number; slices: readonly ClubSlice[] }
/** Pour chaque tranche lâchée, le temps depuis qu'elle se balance. */
export type ClubMeasure = { id: 'club'; drops: readonly number[] }

export const CLUB_WIDTH = 136
const CLUB_SWING = 112
const FILLINGS: readonly ClubFilling[] = ['ham', 'salad', 'cheese', 'tomato', 'bread']
/** Une tranche arrive du bord : un double toucher ne la lâche pas aussitôt. */
export const CLUB_ARMED_MS = 120
export const CLUB_FALL_MS = 130
/** À moins de ça du centre, rien n'est coupé. */
const CLUB_EXACT = 4
const CLUB_CRUMB = 6

/** Centre de la tranche tenue, en va-et-vient régulier. */
export function clubSwing(slice: ClubSlice, t: number): number {
  const p = (((t / slice.periodMs + slice.phase) % 1) + 1) % 1
  return 180 + CLUB_SWING * (p < 0.5 ? 4 * p - 1 : 3 - 4 * p)
}

export type ClubLayer = {
  /** Centre au moment du lâcher. */
  center: number
  /** Milieu et largeur de ce qui reste posé ; 0 : la tranche est tombée à côté. */
  x: number
  width: number
  cut: number
  offset: number
  exact: boolean
}

/** Les tranches lâchées aux instants donnés, l'une sur l'autre. */
export function clubStack(plan: ClubPlan, drops: readonly number[]): { layers: ClubLayer[]; x: number; width: number; missed: boolean } {
  let x = 180
  let width = CLUB_WIDTH
  const layers: ClubLayer[] = []
  for (let i = 0; i < drops.length; i += 1) {
    const center = clubSwing(plan.slices[i], drops[i])
    const offset = center - x
    const exact = Math.abs(offset) <= CLUB_EXACT
    const left = exact ? width : width - Math.abs(offset)
    if (left <= CLUB_CRUMB) {
      layers.push({ center, x: center, width: 0, cut: width, offset, exact: false })
      return { layers, x, width: 0, missed: true }
    }
    if (!exact) x += offset / 2
    layers.push({ center, x, width: left, cut: width - left, offset, exact })
    width = left
  }
  return { layers, x, width, missed: false }
}

const stacked = (plan: ClubPlan, measure: ClubMeasure) => {
  const stack = clubStack(plan, measure.drops)
  return { ...stack, kept: stack.layers.filter((layer) => layer.width > 0).length }
}

export const club: MiniGame<ClubPlan, ClubMeasure> = {
  draw: (rng, speed) => ({
    id: 'club',
    durationMs: Math.round(9_400 * gentle(speed)),
    slices: FILLINGS.map((kind, i) => ({
      kind,
      periodMs: Math.round((2_150 - 130 * i) * gentle(speed)),
      phase: trim(rng.pick([0, 0.5]) + between(rng, -0.06, 0.06), 3),
    })),
  }),
  points(plan, measure) {
    const { kept, width } = stacked(plan, measure)
    if (kept < plan.slices.length) return Math.round((45 * kept) / plan.slices.length)
    return clamp(Math.round(100 * Math.min(1, (width + 5) / CLUB_WIDTH) ** 0.85), 30, 100)
  },
  word(plan, measure) {
    const { kept, width, missed } = stacked(plan, measure)
    if (kept < plan.slices.length) return missed ? { word: 'fallen', n: kept + 1 } : { word: kept > 0 ? 'unfinished' : 'none' }
    const left = Math.round((100 * width) / CLUB_WIDTH)
    return left >= 92 ? { word: 'perfect' } : { word: 'left', n: left }
  },
  label(plan, measure) {
    const { kept, width } = stacked(plan, measure)
    if (kept < plan.slices.length) return { t: 'of', n: kept, goal: plan.slices.length }
    return { t: 'percent', n: Math.round((100 * width) / CLUB_WIDTH) }
  },
  parse: (plan, { drops }) =>
    Array.isArray(drops) &&
    drops.length <= plan.slices.length &&
    drops.every((t) => isInt(t, CLUB_ARMED_MS, plan.durationMs)) &&
    drops.reduce((sum, t) => sum + t, 0) <= plan.durationMs
      ? { id: 'club', drops }
      : null,
  idle: () => ({ id: 'club', drops: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs(plan, measure) {
    const { kept, missed } = stacked(plan, measure)
    const over = missed || kept === plan.slices.length
    return MINI_LEAD_IN_MS + (over ? measure.drops.reduce((sum, t) => sum + t + CLUB_FALL_MS, 0) : plan.durationMs)
  },
  bot(plan, rng, skill) {
    let x = 180
    const drops = plan.slices.map((slice) => {
      const from = between(rng, 500, 900)
      let right = from
      while (right < from + slice.periodMs && Math.abs(clubSwing(slice, right) - x) > 3) right += 4
      const drop = Math.max(CLUB_ARMED_MS, Math.round(right + gauss(rng, 8, 62 - 40 * skill)))
      x += (clubSwing(slice, drop) - x) / 2
      return drop
    })
    // Le temps manque parfois pour la dernière.
    let spent = 0
    return { id: 'club', drops: drops.filter((t) => (spent += t) <= plan.durationMs) }
  },
}
