import { MINI_LEAD_IN_MS, clamp, gauss, gentle, isInt, trim, type MiniGame } from './kit'

/** Un âne : l'endroit exact de sa queue, le côté où il regarde, et sa taille. */
export type AneDonkey = { x: number; y: number; way: -1 | 1; size: number }
/** La queue de l'âne : on le voit un instant, puis on l'accroche les yeux bandés. */
export type AnePlan = { id: 'ane'; showMs: number; donkeys: readonly AneDonkey[] }
/** Où la queue s'est plantée, et au bout de combien de temps. */
export type AnePin = readonly [x: number, y: number, ms: number]
export type AneMeasure = { id: 'ane'; pins: readonly (AnePin | null)[] }

const DONKEYS = 3
/** On le fait tourner sur lui-même, comme à la fête. */
export const ANE_SPIN_MS = 420
export const ANE_ANSWER_MS = 1_600
/** Le bandeau tombe : chacun voit où il l'a mise. */
export const ANE_LOOK_MS = 520

/** De 1, juste au bon endroit, à 0, dans le décor. */
export const anePinned = ({ x, y }: AneDonkey, [px, py]: AnePin) => clamp(1 - (Math.hypot(px - x, py - y) - 14) / 80, 0, 1)

const marks = ({ donkeys }: AnePlan, { pins }: AneMeasure) => pins.map((pin, i) => (pin === null ? 0 : anePinned(donkeys[i], pin)))
const spentMs = ({ showMs, donkeys }: AnePlan, pins: readonly (AnePin | null)[]) =>
  donkeys.reduce((sum, _, i) => sum + showMs + ANE_SPIN_MS + (pins[i]?.[2] ?? ANE_ANSWER_MS) + ANE_LOOK_MS, 0)

export const ane: MiniGame<AnePlan, AneMeasure> = {
  draw(rng, speed) {
    let way: -1 | 1 = rng.chance(0.5) ? 1 : -1
    return {
      id: 'ane',
      showMs: Math.round(960 * gentle(speed)),
      donkeys: Array.from({ length: DONKEYS }, () => {
        way = way === 1 ? -1 : 1
        // Toute la bête tient dans la scène : elle regarde vers le côté le plus large.
        return { x: way === 1 ? rng.int(58, 150) : rng.int(210, 302), y: rng.int(196, 336), way, size: trim(0.84 + 0.3 * rng.next(), 2) }
      }),
    }
  },
  points: (plan, measure) => Math.round((100 * marks(plan, measure).reduce((sum, mark) => sum + mark, 0)) / DONKEYS),
  word(plan, measure) {
    const all = marks(plan, measure)
    if (measure.pins.every((pin) => pin === null)) return { word: 'none' }
    if (all.every((mark) => mark >= 0.9)) return { word: 'perfect' }
    const n = all.filter((mark) => mark >= 0.6).length
    return n > 0 ? { word: 'pinned', n, total: DONKEYS } : { word: 'astray' }
  },
  label: (plan, measure) => ({ t: 'of', n: marks(plan, measure).filter((mark) => mark >= 0.6).length, goal: DONKEYS }),
  parse: (_plan, { pins }) =>
    Array.isArray(pins) &&
    pins.length === DONKEYS &&
    pins.every(
      (pin) => pin === null || (Array.isArray(pin) && pin.length === 3 && isInt(pin[0], -900, 1_260) && isInt(pin[1], -900, 1_380) && isInt(pin[2], 0, ANE_ANSWER_MS))
    )
      ? { id: 'ane', pins }
      : null,
  idle: () => ({ id: 'ane', pins: Array.from({ length: DONKEYS }, () => null) }),
  playMs: (plan) => MINI_LEAD_IN_MS + spentMs(plan, []),
  minMs: (plan, { pins }) => MINI_LEAD_IN_MS + spentMs(plan, pins),
  bot: (plan, rng, skill) => ({
    id: 'ane',
    pins: plan.donkeys.map(({ x, y }): AnePin => {
      const spread = 74 - 72 * skill
      return [Math.round(gauss(rng, x, spread)), Math.round(gauss(rng, y, spread)), rng.int(420, 1_300)]
    }),
  }),
}
