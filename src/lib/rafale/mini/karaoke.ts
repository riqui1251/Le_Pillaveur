import { MINI_LEAD_IN_MS, clamp, gauss, gentle, isTimeline, trim, type MiniGame } from './kit'

/** Karaoké : les notes d'un air connu défilent, on chante quand chacune arrive au micro. */
export type KaraokePlan = {
  id: 'karaoke'
  durationMs: number
  /** Unités de scène parcourues par milliseconde. */
  pace: number
  beatMs: number
  tune: number
}
export type KaraokeMeasure = { id: 'karaoke'; taps: readonly number[] }

/** Demi-tons au-dessus de la première note, puis durée en temps. */
type Note = readonly [tone: number, beats: number]
/** Des airs du domaine public, connus dans les quatre langues. */
const TUNES: readonly (readonly Note[])[] = [
  // Frère Jacques
  [[0, 1], [2, 1], [4, 1], [0, 1], [0, 1], [2, 1], [4, 1], [0, 1], [4, 1], [5, 1], [7, 2], [4, 1], [5, 1], [7, 2]],
  // Au clair de la lune
  [[0, 1], [0, 1], [0, 1], [2, 1], [4, 2], [2, 2], [0, 1], [4, 1], [2, 1], [2, 1], [0, 2]],
  // Ah ! vous dirai-je, maman
  [[0, 1], [0, 1], [7, 1], [7, 1], [9, 1], [9, 1], [7, 2], [5, 1], [5, 1], [4, 1], [4, 1], [2, 1], [2, 1], [0, 2]],
  // L'Ode à la joie
  [[4, 1], [4, 1], [5, 1], [7, 1], [7, 1], [5, 1], [4, 1], [2, 1], [0, 1], [0, 1], [2, 1], [4, 1], [4, 1.5], [2, 0.5], [2, 2]],
  // Joyeux anniversaire
  [[0, 0.5], [0, 0.5], [2, 1], [0, 1], [5, 1], [4, 2], [0, 0.5], [0, 0.5], [2, 1], [0, 1], [7, 1], [5, 2]],
]

/** La première note se voit venir. */
const FIRST_MS = 1_500
const LAST_MS = 420
/** Une note compte tant qu'elle touche le rond ; l'œil et l'écran sont toujours un peu en retard. */
const SOON_MS = 130
const LATE_MS = 150
export const KARAOKE_TUNES = TUNES.length
export const KARAOKE_MAX_TAPS = 40

export function karaokeNotes({ beatMs, tune }: Pick<KaraokePlan, 'beatMs' | 'tune'>): { atMs: number; tone: number; beats: number }[] {
  let t = FIRST_MS
  return TUNES[tune].map(([tone, beats]) => {
    const atMs = Math.round(t)
    t += beats * beatMs
    return { atMs, tone, beats }
  })
}

/** Quelle note chaque toucher a chantée : la plus proche encore muette, ou -1. */
export function karaokeSung(plan: KaraokePlan, taps: readonly number[]): number[] {
  const notes = karaokeNotes(plan)
  const sung = new Set<number>()
  return taps.map((t) => {
    const near = notes
      .map(({ atMs }, i) => ({ i, off: t - atMs }))
      .filter(({ i, off }) => !sung.has(i) && off >= -SOON_MS && off <= LATE_MS)
      .sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0]
    if (!near) return -1
    sung.add(near.i)
    return near.i
  })
}

const count = (plan: KaraokePlan, { taps }: KaraokeMeasure) => {
  const sung = karaokeSung(plan, taps)
  const n = sung.filter((note) => note >= 0).length
  return { n, off: taps.length - n, total: TUNES[plan.tune].length }
}

export const karaoke: MiniGame<KaraokePlan, KaraokeMeasure> = {
  draw(rng, speed) {
    const k = gentle(speed)
    const beatMs = Math.round(490 * k)
    const tune = rng.pickIndex(TUNES.length)
    const notes = karaokeNotes({ beatMs, tune })
    return { id: 'karaoke', durationMs: notes[notes.length - 1].atMs + LAST_MS, pace: trim(0.186 / k, 4), beatMs, tune }
  },
  points(plan, measure) {
    const { n, off, total } = count(plan, measure)
    return clamp(Math.round((100 * n) / total) - 4 * off, 0, 100)
  },
  word(plan, measure) {
    const { n, off, total } = count(plan, measure)
    if (measure.taps.length === 0) return { word: 'none' }
    return n === total && off === 0 ? { word: 'perfect' } : { word: 'sung', n, total, more: off }
  },
  label(plan, measure) {
    const { n, off, total } = count(plan, measure)
    return { t: 'of', n, goal: total, misses: off }
  },
  parse: (plan, { taps }) => (isTimeline(taps, KARAOKE_MAX_TAPS, plan.durationMs) ? { id: 'karaoke', taps } : null),
  idle: () => ({ id: 'karaoke', taps: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot(plan, rng, skill) {
    const taps = karaokeNotes(plan)
      .filter(() => rng.chance(0.78 + 0.22 * skill))
      .map(({ atMs }) => Math.round(clamp(atMs + gauss(rng, 10, 165 - 120 * skill), 0, plan.durationMs)))
    return { id: 'karaoke', taps: taps.sort((a, b) => a - b) }
  },
}
