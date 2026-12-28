import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, gentle, isTimeline, type MiniGame } from './kit'

/** Passe-muraille : des murs arrivent, percés à la forme du pion, qu'il faut tourner dans le bon sens. */
export type MurPlan = {
  id: 'mur'
  durationMs: number
  /** Quand chaque mur le traverse, et de combien de quarts de tour son trou est penché. */
  walls: readonly { atMs: number; turn: number }[]
}
/** Chaque toucher tourne le pion d'un quart de tour. */
export type MurMeasure = { id: 'mur'; taps: readonly number[] }

const WALLS = 6
const MAX_TAPS = 80

/** De combien de quarts de tour il est penché à cet instant. */
export const murTurns = (taps: readonly number[], t: number) => taps.filter((at) => at <= t).length
/** Il passe si le mur le trouve dans le sens du trou. */
export const murFits = ({ walls }: MurPlan, taps: readonly number[], wall: number) => murTurns(taps, walls[wall].atMs) % 4 === walls[wall].turn

function draw(rng: SeededRng, speed: number): MurPlan {
  const k = gentle(speed)
  let turn = 0
  let t = 2_050 * k
  const walls = Array.from({ length: WALLS }, (_, i) => {
    // Jamais debout : sans toucher l'écran, il se cogne à chaque mur.
    turn = rng.pick((i === 0 ? [1, 2] : [1, 2, 3]).filter((other) => other !== turn))
    const wall = { atMs: Math.round(t), turn }
    t += between(rng, 1_290, 1_400) * k
    return wall
  })
  return { id: 'mur', durationMs: walls[WALLS - 1].atMs + 260, walls }
}

const passed = (plan: MurPlan, { taps }: MurMeasure) => plan.walls.filter((_, wall) => murFits(plan, taps, wall)).length

export const mur: MiniGame<MurPlan, MurMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * passed(plan, measure)) / WALLS),
  word(plan, measure) {
    const n = passed(plan, measure)
    if (n === WALLS) return { word: 'perfect' }
    return n === 0 ? { word: 'none' } : { word: 'passed', n, total: WALLS }
  },
  label: (plan, measure) => ({ t: 'of', n: passed(plan, measure), goal: WALLS }),
  parse: (plan, { taps }) => (isTimeline(taps, MAX_TAPS, plan.durationMs) ? { id: 'mur', taps } : null),
  idle: () => ({ id: 'mur', taps: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot(plan, rng, skill) {
    const taps: number[] = []
    let from = 200
    for (const { atMs, turn } of plan.walls) {
      let need = (turn - (taps.length % 4) + 4) % 4
      if (rng.chance(0.46 - 0.46 * skill)) need += rng.pick([1, 3])
      for (let i = 0; i < need; i += 1) taps.push(Math.round(from + ((atMs - from - 60) * (i + 1)) / (need + 1)))
      from = atMs + 40
    }
    return { id: 'mur', taps }
  },
}
