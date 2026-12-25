import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, gentle, isInt, type MiniGame } from './kit'

export const PHOTO_SITTERS = 5
export type PhotoPose = 'sleep' | 'jump' | 'lie'
export type PhotoAway = { fromMs: number; toMs: number; pose: PhotoPose }
/** La photo : cinq pions, et deux moments où ils posent tous. */
export type PhotoPlan = {
  id: 'photo'
  durationMs: number
  windows: readonly (readonly [from: number, to: number])[]
  away: readonly (readonly PhotoAway[])[]
}
export type PhotoMeasure = { id: 'photo'; at: number | null }

/** Un doigt encore posé du geste d'avant ne prend pas la photo. */
export const PHOTO_ARMED_MS = 150
/** Un toucher un rien trop tard compte encore : qui vient de bouger est pris juste avant. */
const POSE_GRACE_MS = 180
const POINTS_BY_SITTERS = [0, 0, 15, 35, 65, 100] as const
const POSES: readonly PhotoPose[] = ['sleep', 'jump', 'lie']

/** Ce que fait chaque pion à cet instant ; null : il pose. */
export const photoPoses = (plan: PhotoPlan, t: number): (PhotoPose | null)[] =>
  plan.away.map((list) => list.find((a) => t >= a.fromMs + POSE_GRACE_MS && t < a.toMs)?.pose ?? null)

const posing = (plan: PhotoPlan, t: number) => photoPoses(plan, t).filter((pose) => pose === null).length

/** Deux ou trois pions s'échappent d'un coup, puis reviennent un par un : on voit venir le bon moment. Il passe deux fois. */
function draw(rng: SeededRng, speed: number): PhotoPlan {
  const k = gentle(speed)
  const wide = Math.round(1_400 * k)
  const away: PhotoAway[][] = Array.from({ length: PHOTO_SITTERS }, () => [])
  const escape = (from: number, until: number, back: boolean) => {
    let toMs = until
    const gone = rng.shuffle([0, 1, 2, 3, 4]).slice(0, rng.int(2, 3))
    gone.forEach((sitter, n) => {
      // Le premier s'en va d'abord et rentre en dernier : il ouvre le bon moment.
      const fromMs = Math.round(from - POSE_GRACE_MS + (n > 0 ? between(rng, 0, 160) : 0))
      away[sitter].push({ fromMs, toMs: Math.round(toMs), pose: rng.pick(POSES) })
      if (back) toMs -= between(rng, 220, 360) * k
    })
  }
  const first = Math.round(between(rng, 1_400, 2_100) * k)
  const second = first + wide + Math.round(between(rng, 1_500, 2_000) * k)
  const durationMs = second + wide + Math.round(between(rng, 700, 1_200) * k)
  escape(-600, first, true)
  escape(first + wide, second, true)
  escape(second + wide, durationMs + 400, false)
  return { id: 'photo', durationMs, windows: [first, second].map((from) => [from, from + wide] as const), away }
}

export const photo: MiniGame<PhotoPlan, PhotoMeasure> = {
  draw,
  points: (plan, { at }) => (at === null ? 0 : POINTS_BY_SITTERS[posing(plan, at)]),
  word: (plan, { at }) => (at === null ? { word: 'none' } : { word: 'posing', n: posing(plan, at), total: PHOTO_SITTERS }),
  label: (plan, { at }) => (at === null ? { t: 'none' } : { t: 'of', n: posing(plan, at), goal: PHOTO_SITTERS }),
  parse: (plan, { at }) => (at === null || isInt(at, PHOTO_ARMED_MS, plan.durationMs) ? { id: 'photo', at } : null),
  idle: () => ({ id: 'photo', at: null }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { at }) => MINI_LEAD_IN_MS + (at ?? plan.durationMs),
  bot(plan, rng, skill) {
    for (const [from, to] of plan.windows) {
      if (rng.chance(0.24 + 0.52 * skill)) return { id: 'photo', at: Math.round(from + between(rng, 0.2, 0.9 - 0.3 * skill) * (to - from)) }
    }
    const early = rng.pick(plan.windows)[0] - between(rng, 60, 900 - 500 * skill)
    return { id: 'photo', at: Math.max(PHOTO_ARMED_MS, Math.round(early)) }
  },
}
