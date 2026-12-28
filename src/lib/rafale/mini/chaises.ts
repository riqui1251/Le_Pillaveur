import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, type MiniGame } from './kit'

/** Un tour : la musique part, s'arrête, et chaque chaise a déjà quelqu'un qui court vers elle. */
export type ChaisesRound = {
  fromMs: number
  stopMs: number
  /** Pour chaque chaise, combien de temps après la fin de la musique un autre s'y assoit. */
  takenMs: readonly number[]
}
/** Chaises musicales : trois tours, une chaise de moins à chaque fois. */
export type ChaisesPlan = { id: 'chaises'; rounds: readonly ChaisesRound[] }
/** À chaque tour, sa chaise et le temps mis à la choisir ; `early` : les fois où il est parti pendant la musique. */
export type ChaisesMeasure = { id: 'chaises'; sits: readonly (readonly [chair: number, ms: number] | null)[]; early: number }

export const CHAISES_CHAIRS = [3, 2, 1] as const
const ROUNDS = CHAISES_CHAIRS.length
/** Du doigt à la chaise. */
export const CHAISES_HOP_MS = 110
/** Entre deux tours. */
export const CHAISES_PAUSE_MS = 480
/** Parti pendant la musique, il se rassoit par terre un instant. */
export const CHAISES_EARLY_MS = 420
/** Plus tôt, personne n'a pu entendre la musique s'arrêter. */
export const CHAISES_REFLEX_MS = 90
const RIVALS = { 3: [800, 1_010, 1_260], 2: [820, 1_120], 1: [900] } as const
const QUICK_MS = 420
const MAX_EARLY = 40

export const chaisesClosesMs = ({ stopMs, takenMs }: ChaisesRound) => stopMs + Math.max(...takenMs)
/** Il arrive avant celui qui la visait. */
export const chaisesFree = ({ takenMs }: ChaisesRound, chair: number, ms: number) => ms + CHAISES_HOP_MS <= takenMs[chair]

function draw(rng: SeededRng, speed: number): ChaisesPlan {
  const k = gentle(speed)
  let t = 0
  const rounds = CHAISES_CHAIRS.map((chairs): ChaisesRound => {
    const fromMs = Math.round(t)
    const stopMs = Math.round(t + between(rng, 1_050, 2_150))
    const round = { fromMs, stopMs, takenMs: rng.shuffle(RIVALS[chairs].map((ms) => Math.round((ms + between(rng, -50, 50)) * k))) }
    t = chaisesClosesMs(round) + CHAISES_PAUSE_MS
    return round
  })
  return { id: 'chaises', rounds }
}

const seated = ({ sits }: ChaisesMeasure) => sits.filter((sit) => sit !== null).length

export const chaises: MiniGame<ChaisesPlan, ChaisesMeasure> = {
  draw,
  points(_plan, { sits, early }) {
    const total = sits.reduce((sum, sit) => sum + (sit === null ? 0 : 0.7 + 0.3 * clamp(1 - (sit[1] - QUICK_MS) / 480, 0, 1)), 0)
    return clamp(Math.round((100 * total) / ROUNDS) - 6 * early, 0, 100)
  },
  word(_plan, measure) {
    const n = seated(measure)
    if (n === ROUNDS) return { word: 'perfect', more: measure.early }
    return { word: n === 0 ? 'none' : 'sat', n, total: ROUNDS, more: measure.early }
  },
  label: (_plan, measure) => ({ t: 'of', n: seated(measure), goal: ROUNDS, misses: measure.early }),
  parse: ({ rounds }, { sits, early }) =>
    Array.isArray(sits) &&
    sits.length === ROUNDS &&
    sits.every(
      (sit, i) =>
        sit === null ||
        (Array.isArray(sit) &&
          sit.length === 2 &&
          isInt(sit[0], 0, CHAISES_CHAIRS[i] - 1) &&
          isInt(sit[1], CHAISES_REFLEX_MS, 9_999) &&
          chaisesFree(rounds[i], sit[0], sit[1]))
    ) &&
    isInt(early, 0, MAX_EARLY)
      ? { id: 'chaises', sits, early }
      : null,
  idle: () => ({ id: 'chaises', sits: CHAISES_CHAIRS.map(() => null), early: 0 }),
  playMs: ({ rounds }) => MINI_LEAD_IN_MS + chaisesClosesMs(rounds[ROUNDS - 1]),
  minMs({ rounds }, { sits }) {
    const last = sits[ROUNDS - 1]
    return MINI_LEAD_IN_MS + (last === null ? chaisesClosesMs(rounds[ROUNDS - 1]) : rounds[ROUNDS - 1].stopMs + last[1])
  },
  bot(plan, rng, skill) {
    const sits = plan.rounds.map((round): readonly [number, number] | null => {
      const ms = Math.round(Math.max(260, gauss(rng, 940 - 640 * skill, 130)))
      const free = round.takenMs.flatMap((_, chair) => (chaisesFree(round, chair, ms) ? [chair] : []))
      return free.length > 0 ? [rng.pick(free), ms] : null
    })
    return { id: 'chaises', sits, early: rng.chance(0.4 - 0.4 * skill) ? 1 : 0 }
  },
}
