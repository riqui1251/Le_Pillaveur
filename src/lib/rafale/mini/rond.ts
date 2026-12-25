import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, mix, type MiniGame } from './kit'

/** Rond de verre : un tour complet du verre, le plus rond possible. */
export type RondPlan = { id: 'rond'; durationMs: number }
/** Le tracé autour du verre (son centre en 0, 0), en demi-unités : x, y, x, y… ; `splash` : le pion est tombé dedans. */
export type RondMeasure = { id: 'rond'; trace: readonly number[]; splash: boolean }

type Point = readonly [x: number, y: number]

export const GLASS_RADIUS = 36
/** À partir de là, lever le doigt ferme le rond. */
export const LAP_CLOSED_DEG = 300
/** Assez pour la forme, assez peu pour voyager : le tracé part au serveur avec le score. */
const TRACE_POINTS = 72
const TRACE_LIMIT = 2_400
const SHORTEST_TRACE = 6

/** Points régulièrement espacés le long du tracé : un doigt lent ne pèse pas plus qu'un doigt rapide. */
function evenly(points: readonly Point[], count: number): Point[] {
  const along = [0]
  for (let i = 1; i < points.length; i += 1) {
    along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  }
  const total = along[along.length - 1]
  if (total === 0) return points.slice(0, 1)
  const out: Point[] = []
  for (let k = 0, i = 1; k < count; k += 1) {
    const at = (total * k) / (count - 1)
    while (i < points.length - 1 && along[i] < at) i += 1
    const f = (at - along[i - 1]) / (along[i] - along[i - 1] || 1)
    out.push([mix(points[i - 1][0], points[i][0], f), mix(points[i - 1][1], points[i][1], f)])
  }
  return out
}

/** Le tracé du doigt, ramené à ce que garde la mesure. */
export function rondTrace(points: readonly Point[]): number[] {
  const kept = points.length < SHORTEST_TRACE ? points : evenly(points, TRACE_POINTS)
  // « + 0 » : un -0 ne survivrait pas au voyage en JSON.
  return kept.flatMap(([x, y]) => [x, y].map((v) => clamp(Math.round(v * 2), -TRACE_LIMIT, TRACE_LIMIT) + 0))
}

const pointsOf = (trace: readonly number[]): Point[] =>
  Array.from({ length: trace.length / 2 }, (_, i) => [trace[2 * i] / 2, trace[2 * i + 1] / 2])

/** L'angle parcouru autour du verre, en degrés : revenir sur ses pas ne fait pas avancer. */
export function rondLap(trace: readonly number[]): number {
  let turned = 0
  let before: number | null = null
  for (const [x, y] of pointsOf(trace)) {
    const angle = Math.atan2(y, x)
    if (before !== null) {
      let step = angle - before
      if (step > Math.PI) step -= 2 * Math.PI
      if (step < -Math.PI) step += 2 * Math.PI
      turned += step
    }
    before = angle
  }
  return Math.round((Math.abs(turned) * 180) / Math.PI)
}

/** Le cercle le plus proche du tracé (moindres carrés), et l'écart moyen rapporté au rayon. */
export function rondCircle(trace: readonly number[]): { x: number; y: number; r: number; gap: number } {
  const points = evenly(pointsOf(trace), 120)
  const mx = points.reduce((sum, p) => sum + p[0], 0) / points.length
  const my = points.reduce((sum, p) => sum + p[1], 0) / points.length
  let uu = 0
  let vv = 0
  let uv = 0
  let uuu = 0
  let vvv = 0
  let uvv = 0
  let vuu = 0
  for (const [x, y] of points) {
    const u = x - mx
    const v = y - my
    uu += u * u
    vv += v * v
    uv += u * v
    uuu += u * u * u
    vvv += v * v * v
    uvv += u * v * v
    vuu += v * u * u
  }
  const det = uu * vv - uv * uv
  if (Math.abs(det) < 1e-6) return { x: mx, y: my, r: 0, gap: 1 }
  const a = (0.5 * ((uuu + uvv) * vv - (vvv + vuu) * uv)) / det
  const b = (0.5 * ((vvv + vuu) * uu - (uuu + uvv) * uv)) / det
  const r = Math.sqrt(a * a + b * b + (uu + vv) / points.length)
  const x = a + mx
  const y = b + my
  const spread = points.reduce((sum, p) => sum + (Math.hypot(p[0] - x, p[1] - y) - r) ** 2, 0) / points.length
  return { x, y, r, gap: Math.sqrt(spread) / r }
}

const drew = (measure: RondMeasure) => measure.trace.length >= 2 * SHORTEST_TRACE

function points(_plan: RondPlan, measure: RondMeasure): number {
  if (measure.splash) return 10
  if (!drew(measure)) return 0
  const lap = rondLap(measure.trace)
  if (lap < LAP_CLOSED_DEG) return Math.round(lap / 6)
  // Un œuf passe, une patate ou un carré non. Un rond à peine ouvert perd peu.
  const shape = Math.min(100, 110 - 480 * rondCircle(measure.trace).gap)
  return clamp(Math.round(shape * Math.min(1, 1 - (335 - lap) / 145)), 5, 100)
}

function shapeOf(plan: RondPlan, measure: RondMeasure) {
  if (measure.splash) return 'splash' as const
  if (!drew(measure)) return 'none' as const
  if (rondLap(measure.trace) < LAP_CLOSED_DEG) return 'open' as const
  const score = points(plan, measure)
  if (score >= 90) return 'compass' as const
  if (score >= 75) return 'round' as const
  if (score >= 55) return 'egg' as const
  return score >= 30 ? ('lump' as const) : ('banana' as const)
}

export const rond: MiniGame<RondPlan, RondMeasure> = {
  draw: (_rng, speed) => ({ id: 'rond', durationMs: Math.round(8_600 * gentle(speed)) }),
  points,
  word: (plan, measure) => ({ word: shapeOf(plan, measure) }),
  label: (plan, measure) => ({ t: shapeOf(plan, measure) }),
  parse: (_plan, { trace, splash }) =>
    Array.isArray(trace) &&
    trace.length <= 2 * TRACE_POINTS &&
    trace.length % 2 === 0 &&
    trace.every((v) => isInt(v, -TRACE_LIMIT, TRACE_LIMIT)) &&
    typeof splash === 'boolean'
      ? { id: 'rond', trace, splash }
      : null,
  idle: () => ({ id: 'rond', trace: [], splash: false }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, measure) =>
    MINI_LEAD_IN_MS + (measure.splash || (drew(measure) && rondLap(measure.trace) >= LAP_CLOSED_DEG) ? 0 : plan.durationMs),
  bot: (_plan, rng, skill) => {
    const radius = between(rng, 82, 118)
    const wobble = Math.max(0.006, gauss(rng, 0.118 - 0.082 * skill, 0.018))
    const oval = between(rng, 0, 6.28)
    const bumps = between(rng, 0, 6.28)
    const trace = Array.from({ length: 90 }, (_, i): Point => {
      const a = (i / 89) * 2 * Math.PI
      const d = radius * (1 + wobble * 1.15 * Math.sin(2 * a + oval) + wobble * 0.8 * Math.sin(3 * a + bumps))
      return [d * Math.cos(a), d * Math.sin(a)]
    })
    return { id: 'rond', trace: rondTrace(trace), splash: false }
  },
}
