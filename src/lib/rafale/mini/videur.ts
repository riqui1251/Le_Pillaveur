import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isInt, type MiniGame } from './kit'

/** Le videur : avec un chapeau on entre, tête nue on repart. */
export type VideurPlan = {
  id: 'videur'
  durationMs: number
  /** Le chapeau de chacun, dans l'ordre de la file ; 0 : tête nue. */
  queue: readonly number[]
  /** La graine de la file : qui porte ces chapeaux. */
  crowd: number
}
/** Chaque décision : quand, et de quel côté. 1 : à droite, il entre ; -1 : à gauche, il repart. */
export type VideurPick = readonly [at: number, side: -1 | 1]
export type VideurMeasure = { id: 'videur'; picks: readonly VideurPick[] }

export const VIDEUR_HATS = 4
const QUEUE = 12
/** Le suivant s'avance. */
export const VIDEUR_NEXT_MS = 140
const EASY_MS = 4_900

export const letsIn = (plan: VideurPlan, guest: number) => (plan.queue[guest] > 0 ? 1 : -1)

function draw(rng: SeededRng, speed: number): VideurPlan {
  const wears = rng.shuffle(Array.from({ length: QUEUE }, (_, i) => i % 2 === 0))
  // Quatre pareils de suite : on taperait sans regarder.
  for (let i = 3; i < QUEUE; i += 1) {
    if (wears[i] !== wears[i - 1] || wears[i] !== wears[i - 2] || wears[i] !== wears[i - 3]) continue
    const other = wears.findIndex((hat, j) => j > i && hat !== wears[i])
    if (other === -1) wears[i] = !wears[i]
    else [wears[i], wears[other]] = [wears[other], wears[i]]
  }
  return {
    id: 'videur',
    durationMs: Math.round(9_200 * gentle(speed)),
    queue: wears.map((hat) => (hat ? rng.int(1, VIDEUR_HATS) : 0)),
    crowd: rng.int(1, 1e9),
  }
}

const count = (plan: VideurPlan, { picks }: VideurMeasure) => {
  const right = picks.filter(([, side], i) => side === letsIn(plan, i)).length
  return { right, wrong: picks.length - right, done: picks.length === QUEUE, ms: picks[picks.length - 1]?.[0] ?? 0 }
}

export const videur: MiniGame<VideurPlan, VideurMeasure> = {
  draw,
  points(plan, measure) {
    const { right, wrong, done, ms } = count(plan, measure)
    if (!done) return Math.max(0, Math.round((60 * right) / QUEUE) - 10 * wrong)
    return Math.max(0, clamp(Math.round(100 - (ms - EASY_MS) / 75), 45, 100) - 10 * wrong)
  },
  word(plan, measure) {
    const { wrong, done, ms } = count(plan, measure)
    if (done) return { word: 'sorted', ms, more: wrong }
    return measure.picks.length > 0 ? { word: 'waiting', n: QUEUE - measure.picks.length } : { word: 'none' }
  },
  label(plan, measure) {
    const { right, wrong, done, ms } = count(plan, measure)
    return done ? { t: 'seconds', ms, misses: wrong } : { t: 'of', n: right, goal: QUEUE, misses: wrong }
  },
  parse: (plan, { picks }) =>
    Array.isArray(picks) &&
    picks.length <= QUEUE &&
    picks.every(
      (pick, i) =>
        Array.isArray(pick) &&
        pick.length === 2 &&
        isInt(pick[0], i === 0 ? 0 : picks[i - 1][0] + VIDEUR_NEXT_MS, plan.durationMs) &&
        (pick[1] === 1 || pick[1] === -1)
    )
      ? { id: 'videur', picks: picks.map(([at, side]) => [at, side] as const) }
      : null,
  idle: () => ({ id: 'videur', picks: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs(plan, measure) {
    const { done, ms } = count(plan, measure)
    return MINI_LEAD_IN_MS + (done ? ms : plan.durationMs)
  },
  bot(plan, rng, skill) {
    let t = between(rng, 200, 500)
    const picks = plan.queue.map((_, i): VideurPick => {
      t += between(rng, 330, 900 - 420 * skill)
      const right = letsIn(plan, i)
      return [Math.round(t), rng.chance(0.17 - 0.16 * skill) ? (right === 1 ? -1 : 1) : right]
    })
    return { id: 'videur', picks: picks.filter(([at]) => at <= plan.durationMs) }
  },
}
