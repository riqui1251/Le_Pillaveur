import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isInt, type MiniGame } from './kit'

/** Verres chantants : quatre verres jouent un petit air, on le rejoue dans le même ordre. */
export type VerresPlan = {
  id: 'verres'
  /** Le verre de chaque note. */
  notes: readonly number[]
  stepMs: number
  answerMs: number
}
/** Les verres touchés, dans l'ordre ; le premier qui sonne faux arrête tout. */
export type VerresMeasure = { id: 'verres'; taps: readonly (readonly [at: number, glass: number])[] }

export const GLASSES = 4
/** Avant la première note, puis entre la dernière et le tour du joueur. */
export const GLASS_HUSH_MS = 460
export const GLASS_TURN_MS = 220
/** Une note jouée d'avance, sans chercher : en dessous, on ne gagne plus rien. */
const EASY_NOTE_MS = 430

function draw(rng: SeededRng, speed: number): VerresPlan {
  const length = speed > 0.9 ? 4 : 5
  const glasses = Array.from({ length: GLASSES }, (_, i) => i)
  let notes: number[]
  // Jamais deux fois de suite le même verre : on ne saurait pas s'il a sonné une ou deux fois.
  do {
    notes = []
    while (notes.length < length) notes.push(rng.pick(glasses.filter((glass) => glass !== notes[notes.length - 1])))
  } while (new Set(notes).size < 3)
  return { id: 'verres', notes, stepMs: Math.round(500 * gentle(speed)), answerMs: 5_200 }
}

/** Du départ au tour du joueur. */
export const glassesListenMs = (plan: VerresPlan) => GLASS_HUSH_MS + plan.notes.length * plan.stepMs + GLASS_TURN_MS

const played = (plan: VerresPlan, { taps }: VerresMeasure) => {
  const right = taps.filter(([, glass], i) => glass === plan.notes[i]).length
  return { right, wrong: right < taps.length, done: right === plan.notes.length, ms: taps[taps.length - 1]?.[0] ?? 0 }
}

export const verres: MiniGame<VerresPlan, VerresMeasure> = {
  draw,
  points(plan, measure) {
    const { right, done, ms } = played(plan, measure)
    if (!done) return Math.round((55 * right) / plan.notes.length)
    return 100 - clamp(Math.round((ms - EASY_NOTE_MS * plan.notes.length) / 75), 0, 30)
  },
  word(plan, measure) {
    const { right, wrong, done, ms } = played(plan, measure)
    if (done) return { word: 'same', ms }
    if (wrong) return { word: 'wrong', n: right + 1 }
    return right > 0 ? { word: 'missing', n: plan.notes.length - right } : { word: 'none' }
  },
  label(plan, measure) {
    const { right, done, ms } = played(plan, measure)
    return done ? { t: 'seconds', ms } : { t: 'of', n: right, goal: plan.notes.length }
  },
  parse: (plan, { taps }) =>
    Array.isArray(taps) &&
    taps.length <= plan.notes.length &&
    taps.every(
      (tap, i) =>
        Array.isArray(tap) &&
        tap.length === 2 &&
        isInt(tap[0], i === 0 ? 0 : taps[i - 1][0], plan.answerMs) &&
        isInt(tap[1], 0, GLASSES - 1) &&
        (i === taps.length - 1 || tap[1] === plan.notes[i])
    )
      ? { id: 'verres', taps: taps.map(([at, glass]) => [at, glass] as const) }
      : null,
  idle: () => ({ id: 'verres', taps: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + glassesListenMs(plan) + plan.answerMs,
  minMs(plan, measure) {
    const { wrong, done, ms } = played(plan, measure)
    return MINI_LEAD_IN_MS + glassesListenMs(plan) + (wrong || done ? ms : plan.answerMs)
  },
  bot(plan, rng, skill) {
    const taps: [number, number][] = []
    let t = 0
    for (const note of plan.notes) {
      t += between(rng, 380, 920 - 450 * skill)
      const slip = rng.chance(0.18 - 0.17 * skill)
      taps.push([Math.round(t), slip ? (note + rng.int(1, GLASSES - 1)) % GLASSES : note])
      if (slip) break
    }
    return { id: 'verres', taps }
  },
}
