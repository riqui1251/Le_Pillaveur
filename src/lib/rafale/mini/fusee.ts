import type { SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gentle, isHolds, trim, type Hold, type LiveHold, type MiniGame } from './kit'

/** Un passage : à quel instant il arrive, et l'altitude de son bord bas. */
export type FuseeGate = { atMs: number; low: number }
/** Fusée à bulles : tenir pour monter, lâcher pour descendre, passer entre les lampes et les bouteilles. */
export type FuseePlan = {
  id: 'fusee'
  durationMs: number
  /** Unités de scène parcourues par milliseconde. */
  pace: number
  /** La poussée du siphon, et la chute quand on lâche : unités par seconde, par seconde. */
  lift: number
  /** Hauteur d'un passage. */
  open: number
  gates: readonly FuseeGate[]
}
export type FuseeMeasure = { id: 'fusee'; holds: readonly Hold[] }

/** L'altitude la plus haute de ses pieds, et la taille qui compte pour passer. */
export const FUSEE_TOP = 300
export const FUSEE_TALL = 62
const FUSEE_START = 128
/** Il flotte le temps de lire la scène : sans un appui, il tombe ensuite. */
const HOVER_MS = 900
/** Demi-largeur de l'obstacle et du pion réunis. */
const FUSEE_HALF = 25
/** Frôler n'est pas cogner. */
const GRAZE = 7
const GATES = 6
const STEP_MS = 10
export const FUSEE_MAX_HOLDS = 100

export type FuseeFlight = {
  y: number
  speed: number
  held: boolean
  /** Pour chaque passage, l'instant du choc. */
  bumps: readonly (number | null)[]
}

/** Autour d'un passage, le temps pendant lequel on peut s'y cogner. */
export const fuseeCrossMs = (plan: FuseePlan) => FUSEE_HALF / plan.pace

/** Le vol, refait par pas de dix millisecondes depuis les appuis. */
export function fuseeFlight(plan: FuseePlan, holds: readonly LiveHold[], until = plan.durationMs): FuseeFlight {
  const fastest = plan.pace * 1_050
  const around = fuseeCrossMs(plan)
  const bumps: (number | null)[] = plan.gates.map(() => null)
  let y = FUSEE_START
  let speed = 0
  let held = false
  let h = 0
  for (let t = 0; t < until; t += STEP_MS) {
    while (h < holds.length && (holds[h][1] ?? Infinity) <= t) h += 1
    held = h < holds.length && holds[h][0] <= t
    if (t < HOVER_MS && h === 0 && !held) continue
    speed = clamp(speed + ((held ? plan.lift : -plan.lift) * STEP_MS) / 1000, -fastest, fastest)
    y += (speed * STEP_MS) / 1000
    if (y <= 0 || y >= FUSEE_TOP) {
      y = clamp(y, 0, FUSEE_TOP)
      speed = 0
    }
    for (let g = 0; g < bumps.length; g += 1) {
      const { atMs, low } = plan.gates[g]
      if (bumps[g] !== null || Math.abs(t - atMs) > around) continue
      if (y < low - GRAZE || y + FUSEE_TALL > low + plan.open + GRAZE) bumps[g] = t
    }
  }
  return { y, speed, held, bumps }
}

function draw(rng: SeededRng, speed: number): FuseePlan {
  const k = gentle(speed)
  const open = Math.round(108 + 46 * speed)
  const highest = FUSEE_TOP + FUSEE_TALL - open - 26
  let low = rng.int(70, 140)
  let t = 1_750 * k
  const gates = Array.from({ length: GATES }, (): FuseeGate => {
    const gate = { atMs: Math.round(t), low }
    const step = rng.int(44, 112) * (rng.chance(0.5) ? 1 : -1)
    const next = low + step < 40 || low + step > highest ? low - step : low + step
    low = Math.round(clamp(next, 40, highest))
    t += between(rng, 1_020, 1_180) * k
    return gate
  })
  return {
    id: 'fusee',
    durationMs: gates[GATES - 1].atMs + Math.round(420 * k),
    pace: trim(0.25 / k, 4),
    lift: Math.round(740 / (k * k)),
    open,
    gates,
  }
}

/** Un pilote : il vise le milieu du prochain passage, avec plus ou moins de retard et de précision. */
export function fuseePilot(plan: FuseePlan, { lateMs, stepMs, aim }: { lateMs: number; stepMs: number; aim: (gate: number) => number }): Hold[] {
  const holds: [number, number][] = []
  let from: number | null = null
  for (let t = lateMs; t < plan.durationMs; t += stepMs) {
    const live: LiveHold[] = from === null ? holds : [...holds, [from, null]]
    const seen = fuseeFlight(plan, live, t - lateMs)
    const ahead = plan.gates.findIndex((gate) => gate.atMs + fuseeCrossMs(plan) > t)
    const gate = ahead === -1 ? GATES - 1 : ahead
    const goal = plan.gates[gate].low + (plan.open - FUSEE_TALL) / 2 + aim(gate)
    // Là où l'élan le porterait s'il freinait maintenant.
    const heading = seen.y + (seen.speed * lateMs) / 1000 + (seen.speed * Math.abs(seen.speed)) / (2 * plan.lift)
    const push = heading < goal
    if (push && from === null) from = Math.round(t)
    if (!push && from !== null) {
      holds.push([from, Math.round(t)])
      from = null
    }
  }
  if (from !== null) holds.push([from, plan.durationMs])
  return holds
}

const passed = (plan: FuseePlan, { holds }: FuseeMeasure) => fuseeFlight(plan, holds).bumps.filter((bump) => bump === null).length

export const fusee: MiniGame<FuseePlan, FuseeMeasure> = {
  draw,
  points: (plan, measure) => Math.round((100 * passed(plan, measure)) / GATES),
  word(plan, measure) {
    const n = passed(plan, measure)
    if (n === GATES) return { word: 'perfect' }
    return n === 0 ? { word: 'none' } : { word: 'passed', n, total: GATES }
  },
  label: (plan, measure) => ({ t: 'of', n: passed(plan, measure), goal: GATES }),
  parse: (plan, { holds }) => (isHolds(holds, FUSEE_MAX_HOLDS, plan.durationMs) ? { id: 'fusee', holds } : null),
  idle: () => ({ id: 'fusee', holds: [] }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  bot(plan, rng, skill) {
    const misjudged = plan.gates.map(() => between(rng, -1, 1) * (92 - 68 * skill))
    return { id: 'fusee', holds: fuseePilot(plan, { lateMs: Math.round(150 - 90 * skill), stepMs: 90, aim: (gate) => misjudged[gate] }) }
  },
}
