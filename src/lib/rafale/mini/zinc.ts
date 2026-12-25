import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, type MiniGame } from './kit'

/** Un appui : quand le doigt se pose, quand il se lève (null : il y est encore). */
export type ZincHold = readonly [from: number, to: number]
type LiveHold = readonly [from: number, to: number | null]

/** 1, 2, 3, zinc ! : avancer tant que le barman a le dos tourné. */
export type ZincPlan = {
  id: 'zinc'
  durationMs: number
  /** Temps de marche jusqu'au comptoir. */
  walkMs: number
  looks: readonly { alertMs: number; fromMs: number; toMs: number }[]
  /** Fausse alerte : il lève le nez, puis retourne à son verre. */
  feints: readonly { alertMs: number; toMs: number }[]
  /** Les appuis des trois pions d'à côté. */
  friends: readonly (readonly ZincHold[])[]
}
export type ZincMeasure = { id: 'zinc'; holds: readonly ZincHold[] }

/** Le doigt se lève un rien après qu'il s'est retourné : ça ne compte pas. */
const LOOK_GRACE_MS = 130
const MAX_HOLDS = 80

export type ZincRun = {
  /** De 0 (au départ) à 1 (au comptoir). */
  pos: number
  /** Combien de fois il a été vu. */
  seen: number
  arrivedAt: number | null
  walking: boolean
}

/** La course d'un pion, refaite milliseconde par milliseconde depuis ses appuis. */
export function zincRun(plan: ZincPlan, holds: readonly LiveHold[], until = plan.durationMs): ZincRun {
  let pos = 0
  let seen = 0
  let arrivedAt: number | null = null
  let blocked = false
  let held = false
  let h = 0
  let l = 0
  const end = Math.min(until, plan.durationMs)
  for (let t = 0; t < end; t += 1) {
    for (let to = holds[h]?.[1] ?? null; to !== null && to <= t; to = holds[h]?.[1] ?? null) h += 1
    held = h < holds.length && holds[h][0] <= t
    if (!held) blocked = false
    while (l < plan.looks.length && plan.looks[l].toMs <= t) l += 1
    const watched = l < plan.looks.length && t >= plan.looks[l].fromMs + LOOK_GRACE_MS
    if (!held || blocked || arrivedAt !== null) continue
    if (watched) {
      pos = 0
      seen += 1
      blocked = true
      continue
    }
    pos += 1 / plan.walkMs
    // L'addition de millièmes tombe un rien sous 1 : sans cette marge, l'arrivée glisse d'une milliseconde.
    if (pos >= 1 - 1e-9) {
      pos = 1
      arrivedAt = t + 1
    }
  }
  return { pos, seen, arrivedAt, walking: held && !blocked && arrivedAt === null }
}

/** Le meilleur temps possible : marcher sauf quand il regarde. */
export function zincBest(plan: ZincPlan): number {
  let left = plan.walkMs
  let t = 0
  for (const look of plan.looks) {
    const free = look.fromMs - t
    if (free >= left) return t + left
    left -= free
    t = look.toMs
  }
  return t + left
}

function walk(plan: ZincPlan, rng: SeededRng, skill: number): ZincHold[] {
  const holds: ZincHold[] = []
  let from = Math.round(between(rng, 180, 520 - 200 * skill))
  const alerts = [...plan.looks, ...plan.feints].sort((a, b) => a.alertMs - b.alertMs)
  for (const alert of alerts) {
    const reflex = gauss(rng, 450 - 190 * skill, 130 - 60 * skill)
    const to = Math.round(Math.max(from + 60, alert.alertMs + reflex))
    holds.push([from, to])
    // Un réflexe très lent peut dépasser la fin du regard : il ne repart pas avant d'avoir lâché.
    from = Math.max(to + 60, Math.round(alert.toMs + between(rng, 160, 520 - 260 * skill)))
  }
  holds.push([from, plan.durationMs])
  return holds.map(([a, b]): ZincHold => [a, Math.min(b, plan.durationMs)]).filter(([a, b]) => a < b)
}

function draw(rng: SeededRng, speed: number): ZincPlan {
  const k = gentle(speed)
  const durationMs = Math.round(7_800 * k)
  for (let attempt = 0; ; attempt += 1) {
    const looks: { alertMs: number; fromMs: number; toMs: number }[] = []
    const feints: { alertMs: number; toMs: number }[] = []
    const feint = rng.int(1, 3)
    let t = between(rng, 950, 1_500) * k
    for (let n = 0; t < durationMs - 400; n += 1) {
      const alertMs = Math.round(t)
      const fromMs = Math.round(t + Math.max(270, 390 * k))
      if (n === feint) {
        feints.push({ alertMs, toMs: fromMs })
        t = fromMs + between(rng, 500, 900) * k
        continue
      }
      const toMs = Math.round(fromMs + between(rng, 640, 980) * k)
      looks.push({ alertMs, fromMs, toMs })
      t = toMs + between(rng, 700, 1_600) * k
    }
    const plan: ZincPlan = { id: 'zinc', durationMs, walkMs: Math.round(2_950 * k), looks, feints, friends: [] }
    // Il reste toujours de quoi arriver, même en perdant une seconde.
    if (attempt < 200 && zincBest(plan) > durationMs - 1_300 * k) continue
    return { ...plan, friends: [0.35, 0.6, 0.85].map((skill) => walk(plan, rng, skill)) }
  }
}

export const zinc: MiniGame<ZincPlan, ZincMeasure> = {
  draw,
  points(plan, measure) {
    const run = zincRun(plan, measure.holds)
    if (run.arrivedAt === null) return Math.round(55 * run.pos)
    return clamp(Math.round(100 - (40 * (run.arrivedAt - zincBest(plan) - 350)) / (plan.walkMs * 0.9)), 60, 100)
  },
  word(plan, measure) {
    const run = zincRun(plan, measure.holds)
    if (run.arrivedAt !== null) return { word: 'arrived', ms: run.arrivedAt, more: run.seen }
    if (run.seen > 0) return { word: 'seen', n: run.seen }
    if (run.pos > 0.7) return { word: 'almost' }
    return { word: run.pos > 0 ? 'shy' : 'none' }
  },
  label(plan, measure) {
    const run = zincRun(plan, measure.holds)
    if (run.arrivedAt !== null) return { t: 'seconds', ms: run.arrivedAt }
    if (run.pos === 0) return { t: run.seen > 0 ? 'seen' : 'none' }
    return { t: 'percent', n: Math.min(99, Math.round(100 * run.pos)) }
  },
  parse: (plan, { holds }) =>
    Array.isArray(holds) &&
    holds.length <= MAX_HOLDS &&
    holds.every(
      (hold, i) =>
        Array.isArray(hold) &&
        hold.length === 2 &&
        isInt(hold[0], i === 0 ? 0 : holds[i - 1][1], plan.durationMs) &&
        isInt(hold[1], hold[0] + 1, plan.durationMs)
    )
      ? { id: 'zinc', holds: holds.map(([from, to]) => [from, to] as const) }
      : null,
  idle: () => ({ id: 'zinc', holds: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, measure) => MINI_LEAD_IN_MS + (zincRun(plan, measure.holds).arrivedAt ?? plan.durationMs),
  bot: (plan, rng, skill) => ({ id: 'zinc', holds: walk(plan, rng, skill) }),
}
