import type { SeededRng } from '@/lib/petit-buveur/rng'

/* Distances en unités de scène : 360 de large, 480 de haut. */

/** Le pion saute de son bouton dans la scène : l'épreuve part quand il s'y pose. */
export const MINI_LEAD_IN_MS = 280

/** Ce qui se lit à côté d'un pion une fois la manche jouée : un mot, une durée, un compte. */
export type MiniLabel =
  | { t: 'none' | 'never' | 'right' | 'wrong' }
  | { t: 'splash' | 'open' | 'compass' | 'round' | 'egg' | 'lump' | 'banana' }
  | { t: 'seen' | 'fallen' | 'empty' | 'standing' | 'exact' | 'overflow' }
  /** `misses` : les fautes qui ont coûté des points ; sans elles, un meilleur temps semblerait mal noté. */
  | { t: 'seconds'; ms: number; misses?: number }
  | { t: 'of'; n: number; goal: number; misses?: number }
  | { t: 'cm'; n: number }
  | { t: 'percent'; n: number }
  /** Pourcentage au-dessus ou en dessous du trait. */
  | { t: 'offset'; n: number }

/** La phrase du verdict : games.rafale.rounds.<id>.words.<word>. `more` : ce qui s'ajoute (erreurs, glaçons, fois où il a été vu). */
export type MiniWord = { word: string; n?: number; total?: number; ms?: number; more?: number }

/**
 * Les règles d'un mini-jeu. Comme pour les autres manches, une graine donne le plan, le téléphone ne
 * rend que sa mesure (ce que le doigt a fait), et les points se recalculent avec les deux.
 */
export type MiniGame<P, M> = {
  draw: (rng: SeededRng, speed: number) => P
  points: (plan: P, measure: M) => number
  word: (plan: P, measure: M) => MiniWord
  label: (plan: P, measure: M) => MiniLabel
  /** null : aucun doigt n'a pu faire ça. */
  parse: (plan: P, raw: Record<string, unknown>) => M | null
  /** Ce que rend un téléphone que personne ne touche. */
  idle: (plan: P) => M
  /** Du départ à la mesure, au plus long. */
  playMs: (plan: P) => number
  /** Du départ à cette mesure, au plus court. */
  minMs: (plan: P, measure: M) => number
  /** Ce qu'aurait fait un joueur plus ou moins adroit (0 à 1). */
  bot: (plan: P, rng: SeededRng, skill: number) => M
}

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export const mix = (from: number, to: number, k: number) => from + (to - from) * k
export const between = (rng: SeededRng, min: number, max: number) => min + (max - min) * rng.next()
export const gauss = (rng: SeededRng, mean: number, spread: number) =>
  mean + spread * Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next())

/** Pour ce qui ne peut pas fondre d'un tiers : à la dernière manche, 16 % plus vite au lieu de 30 %. */
export const gentle = (speed: number) => 0.45 + 0.55 * speed

/** Un plan voyage jusqu'aux téléphones : ni quinze décimales, ni un -0 que JSON perdrait. */
export const trim = (value: number, digits: number) => Number(value.toFixed(digits)) + 0

export const isInt = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max

/** Des instants dans l'ordre, séparés d'au moins `gap` ms. */
export const isTimeline = (list: unknown, max: number, until: number, gap = 0): list is number[] =>
  Array.isArray(list) && list.length <= max && list.every((t, i) => isInt(t, 0, until) && (i === 0 || t - list[i - 1] >= gap))

/** Le barème au temps : cent points jusqu'à `easyMs`, un de moins toutes les `perPointMs`, jamais sous `least`. */
export const paced = (ms: number, easyMs: number, perPointMs: number, least: number) =>
  clamp(Math.round(100 - (ms - easyMs) / perPointMs), least, 100)

export type Spot = readonly [x: number, y: number]
export type Box = { left: number; right: number; top: number; bottom: number }
/** Des points bien répartis dans un cadre : à chaque fois, le plus isolé de `tries` tirages. */
export function scatter(rng: SeededRng, count: number, { left, right, top, bottom }: Box, kept: readonly Spot[] = [], tries = 14): Spot[] {
  const spots: Spot[] = []
  while (spots.length < count) {
    const all = [...kept, ...spots]
    const alone = ([x, y]: Spot) => Math.min(...all.map(([a, b]) => Math.hypot(a - x, b - y)))
    spots.push(Array.from({ length: tries }, (): Spot => [rng.int(left, right), rng.int(top, bottom)]).reduce((a, b) => (alone(b) > alone(a) ? b : a)))
  }
  return spots
}

/** À quelle distance ce point passe-t-il d'un trait qui va de `a` à `b` ? */
export function farFrom(x: number, y: number, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const k = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return Math.hypot(x - a.x - k * dx, y - a.y - k * dy)
}

/** Une réponse par chose du plan ; null : le doigt l'a manquée. */
export const isAnswers = (list: unknown, count: number, fits: (ms: unknown, i: number) => boolean): list is (number | null)[] =>
  Array.isArray(list) && list.length === count && list.every((ms, i) => ms === null || fits(ms, i))
/** Des gestes datés, dans l'ordre : [instant, ce qu'il a visé]. */
export const isMoves = (list: unknown, max: number, until: number, fits: (what: unknown) => boolean, gap = 0): list is [number, number][] =>
  Array.isArray(list) &&
  list.length <= max &&
  list.every(
    (move, i) => Array.isArray(move) && move.length === 2 && isInt(move[0], i === 0 ? 0 : list[i - 1][0] + gap, until) && fits(move[1])
  )

/** Un appui : quand le doigt se pose, quand il se lève (null : il y est encore). */
export type Hold = readonly [from: number, to: number]
export type LiveHold = readonly [from: number, to: number | null]
/** Des appuis dans l'ordre, sans se chevaucher. */
export const isHolds = (list: unknown, max: number, until: number): list is Hold[] =>
  Array.isArray(list) &&
  list.length <= max &&
  list.every(
    (hold, i) =>
      Array.isArray(hold) && hold.length === 2 && isInt(hold[0], i === 0 ? 0 : list[i - 1][1], until) && isInt(hold[1], hold[0] + 1, until)
  )
