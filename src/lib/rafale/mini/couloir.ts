import { createRng, type SeededRng } from '@/lib/petit-buveur/rng'
import { MINI_LEAD_IN_MS, between, clamp, gauss, gentle, isInt, type MiniGame } from './kit'

/** Sans bruit : traverser le salon dans le noir, jusqu'au lit, sans rien renverser. */
export type CouloirPlan = {
  id: 'couloir'
  durationMs: number
  /** Le milieu du passage de chaque rangée, de la porte au lit. */
  gaps: readonly number[]
  /** Du milieu du passage au premier objet. */
  half: number
  /** La graine du bazar : quel objet, à quelle place. */
  mess: number
}
/** `rows` : les rangées franchies ; `knocked` : ce qui est tombé en chemin. */
export type CouloirMeasure = { id: 'couloir'; ms: number | null; rows: number; knocked: number }

export type Clutter = 'bottle' | 'vase' | 'cactus' | 'clock' | 'duck' | 'glass'
const CLUTTER: readonly Clutter[] = ['bottle', 'vase', 'cactus', 'clock', 'duck', 'glass']
export type ClutterPlace = { x: number; y: number; row: number; kind: Clutter }

export const CORRIDOR_START = [180, 446] as const
/** Au-dessus de cette ligne, on est au lit. */
export const CORRIDOR_HOME = 92
const ROWS = 5
const FIRST_ROW = 386
const ROW_GAP = 62
const SPACING = 44
const EASY_MS = 3_000
/** Aucun doigt ne slalome plus vite. */
export const CORRIDOR_FASTEST_MS = 350

export const corridorRowY = (row: number) => FIRST_ROW - ROW_GAP * row

/** D'un mur à l'autre. */
export const corridorWithin = (x: number) => clamp(x, 16, 344)
/** Le socle du pion touche celui de l'objet : un ovale, le salon est vu d'un peu haut. */
export const bumpsInto = (thing: ClutterPlace, x: number, y: number) => ((x - thing.x) / 25) ** 2 + ((y - thing.y) / 15) ** 2 < 1

/** Chaque rangée barre tout le salon, sauf son passage. Le bazar se redessine partout à partir de sa graine. */
export function corridorMess({ gaps, half, mess }: CouloirPlan): ClutterPlace[] {
  const rng = createRng(mess)
  return gaps.flatMap((gap, row) => {
    const xs: number[] = []
    for (let x = gap - half; x > -16; x -= SPACING) xs.push(x)
    for (let x = gap + half; x < 376; x += SPACING) xs.push(x)
    return xs.map((x) => ({ x, y: corridorRowY(row) + rng.int(-4, 4), row, kind: rng.pick(CLUTTER) }))
  })
}

function draw(rng: SeededRng, speed: number): CouloirPlan {
  let left = rng.chance(0.5)
  const gaps = Array.from({ length: ROWS }, () => {
    left = !left
    return left ? rng.int(76, 142) : rng.int(218, 284)
  })
  return {
    id: 'couloir',
    durationMs: Math.round(8_800 * gentle(speed)),
    gaps,
    half: Math.round(40 + 20 * speed),
    mess: rng.int(1, 1e9),
  }
}

export const couloir: MiniGame<CouloirPlan, CouloirMeasure> = {
  draw,
  points(_plan, { ms, rows, knocked }) {
    if (ms === null) return Math.max(0, Math.round((45 * rows) / ROWS) - 8 * knocked)
    return Math.max(10, clamp(Math.round(100 - (ms - EASY_MS) / 80), 40, 100) - 12 * knocked)
  },
  word(_plan, { ms, rows, knocked }) {
    if (ms !== null) return { word: 'home', ms, more: knocked }
    return rows > 0 ? { word: 'lost', more: knocked } : { word: 'none' }
  },
  label: (_plan, { ms, rows, knocked }) =>
    ms === null ? { t: 'of', n: rows, goal: ROWS, misses: knocked } : { t: 'seconds', ms, misses: knocked },
  parse: (plan, { ms, rows, knocked }) =>
    (ms === null || isInt(ms, CORRIDOR_FASTEST_MS, plan.durationMs)) &&
    isInt(rows, ms === null ? 0 : ROWS, ROWS) &&
    isInt(knocked, 0, corridorMess(plan).length)
      ? { id: 'couloir', ms, rows, knocked }
      : null,
  idle: () => ({ id: 'couloir', ms: null, rows: 0, knocked: 0 }),
  playMs: (plan) => MINI_LEAD_IN_MS + plan.durationMs,
  minMs: (plan, { ms }) => MINI_LEAD_IN_MS + (ms ?? plan.durationMs),
  bot(plan, rng, skill) {
    const ms = Math.round(Math.max(1_900, gauss(rng, 7_200 - 4_400 * skill, 650)))
    const knocked = plan.gaps.filter(() => rng.chance(0.3 - 0.3 * skill)).length
    if (ms <= plan.durationMs) return { id: 'couloir', ms, rows: ROWS, knocked }
    return { id: 'couloir', ms: null, rows: Math.round(between(rng, 2, ROWS - 1)), knocked }
  },
}
