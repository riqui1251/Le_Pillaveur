import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isInt, mix, type MiniGame } from './kit'

/** Qui sort du trou : 0, une taupe ; 1 à 3, un des pions qui tiennent compagnie au joueur. */
export type MolePop = readonly [at: number, hole: number, who: number]
/** Tape-taupes : sauter sur les taupes, jamais sur un ami. */
export type TaupesPlan = {
  id: 'taupes'
  durationMs: number
  /** Temps passé dehors. */
  upMs: number
  pops: readonly MolePop[]
}
/** Pour chaque sortie, dans l'ordre du plan : au bout de combien de temps le joueur lui a sauté dessus. */
export type TaupesMeasure = { id: 'taupes'; hits: readonly (number | null)[] }

export const MOLE_HOLES = 9
const MOLES = 13
/** Un trou se repose avant de resservir. */
const REST_MS = 280
/** Toucher à peine après que la taupe a replongé compte encore. */
const LATE_MS = 90
/** Un ami qui sort juste sous le doigt : personne n'a pu le voir venir. */
const SPARED_MS = 160

const reach = (plan: TaupesPlan, who: number) => (who === 0 ? [0, plan.upMs + LATE_MS] : [SPARED_MS, plan.upMs])

/** Qui est sorti de ce trou à cet instant : son rang dans le plan, ou -1. */
export const popAt = (plan: TaupesPlan, hole: number, t: number) =>
  plan.pops.findIndex(([at, spot, who]) => {
    const [from, to] = reach(plan, who)
    return spot === hole && t >= at + from && t <= at + to
  })

function draw(rng: SeededRng, speed: number): TaupesPlan {
  const k = gentle(speed)
  const upMs = Math.round(1_050 * k)
  // Deux taupes d'abord : on a compris le jeu quand le premier ami sort.
  const cast = [0, 0, ...rng.shuffle([...Array.from({ length: MOLES - 2 }, () => 0), 1, 2, 3, rng.int(1, 3)])]
  const freeAt = Array.from({ length: MOLE_HOLES }, () => 0)
  let t = 420
  const pops = cast.map((who, i): MolePop => {
    const at = Math.round(t)
    const hole = rng.pick(freeAt.flatMap((free, spot) => (free <= at ? [spot] : [])))
    freeAt[hole] = at + upMs + REST_MS
    t += between(rng, 330, 520) * mix(1.15, 0.85, i / cast.length) * k
    return [at, hole, who]
  })
  return { id: 'taupes', durationMs: pops[pops.length - 1][0] + upMs + 200, upMs, pops }
}

const count = (plan: TaupesPlan, { hits }: TaupesMeasure) => ({
  moles: plan.pops.filter(([, , who], i) => who === 0 && hits[i] !== null).length,
  friends: plan.pops.filter(([, , who], i) => who > 0 && hits[i] !== null).length,
})

export const taupes: MiniGame<TaupesPlan, TaupesMeasure> = {
  draw,
  points(plan, measure) {
    const { moles, friends } = count(plan, measure)
    return clamp(Math.round((100 * moles) / MOLES) - 10 * friends, 0, 100)
  },
  word(plan, measure) {
    const { moles, friends } = count(plan, measure)
    return { word: 'hit', n: moles, total: MOLES, more: friends }
  },
  label(plan, measure) {
    const { moles, friends } = count(plan, measure)
    return { t: 'of', n: moles, goal: MOLES, misses: friends }
  },
  parse: (plan, { hits }) =>
    Array.isArray(hits) &&
    hits.length === plan.pops.length &&
    hits.every((ms, i) => {
      const [from, to] = reach(plan, plan.pops[i][2])
      return ms === null || isInt(ms, from, to)
    })
      ? { id: 'taupes', hits }
      : null,
  idle: (plan) => ({ id: 'taupes', hits: plan.pops.map(() => null) }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot: (plan, rng, skill) => ({
    id: 'taupes',
    hits: plan.pops.map(([, , who]) =>
      rng.chance(who === 0 ? 0.4 + 0.55 * skill : 0.32 - 0.32 * skill) ? Math.round(between(rng, 300, plan.upMs - 60)) : null
    ),
  }),
}
