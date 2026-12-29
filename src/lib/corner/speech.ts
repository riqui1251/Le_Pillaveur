import { fitTitle, letteringWidth, textWidth } from '@/lib/moods/lettering'

/**
 * Une bulle : une réplique en lettres d'affiche, aussi grande que la place le
 * permet, sa pointe vers celui qui parle. Tout se calcule, comme les titres
 * d'affiche (lettering.ts) : rien à mesurer après coup, rien qui saute.
 */
export type SpeechBox = {
  lines: string[]
  size: number
  left: number
  /** Bas de la bulle ; sa pointe descend de TAIL en dessous. */
  bottom: number
  width: number
  height: number
  /** Gauche de la pointe, et le point d'où la bulle grandit, depuis son bord. */
  tail: number
  origin: number
  padding: { x: number; top: number; bottom: number }
  radius: number
}

export type SpeechSpot = {
  /** Au-dessus de qui. */
  cx: number
  bottom: number
  /** Ce qu'elle ne franchit pas. */
  left: number
  right: number
  top: number
  /** Le plus grand corps, et la largeur à remplir. */
  max: number
  place: number
  capitals?: boolean
}

export const TAIL = 15
const LEADING = 0.96
const BORDER = 2.5
/** En dessous, une réplique ne se lit plus : la bulle descend plutôt sur le chapeau. */
const SMALLEST = 15
/** Assez courte pour tenir sur une ligne sans s'étaler, en cadratins. */
const SHORT = 5.6
/** Une réplique se coupe plutôt là où l'on reprend son souffle. */
const BREATH = 1.18
/** La chasse est mesurée au millième ; un rien d'air en plus pour l'arrondi du navigateur. */
const SLACK = 1.03

const frameOf = (size: number) =>
  size > 34 ? { x: 17, top: 9, bottom: 12, radius: 22 } : size > 22 ? { x: 12, top: 6, bottom: 9, radius: 16 } : { x: 9, top: 4, bottom: 6, radius: 12 }

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const tenth = (value: number) => Math.round(value * 10) / 10

export function speechBox(text: string, { cx, bottom, left, right, top, max, place, capitals = false }: SpeechSpot): SpeechBox {
  const largest = frameOf(max)
  const width = Math.min(place, (right - left - 2 * (largest.x + BORDER)) / SLACK)
  const cap = (lines: number) => Math.min(max, (bottom - top - largest.top - largest.bottom - 2 * BORDER) / (lines * LEADING))

  const alone = capitals ? letteringWidth(text) : textWidth(text)
  const { lines, em } =
    alone <= SHORT && width / alone >= max * 0.85
      ? { lines: [text], em: alone }
      : fitTitle(text, { width, cap: (count) => (count > 2 ? cap(count) * 0.8 : cap(count)), capitals, breath: BREATH })
  const size = Math.max(SMALLEST, Math.floor(Math.min(cap(lines.length), width / em) * 10) / 10)

  const { x, radius, ...pad } = frameOf(size)
  const w = Math.ceil(em * size * SLACK + 2 * (x + BORDER))
  const h = Math.ceil(lines.length * size * LEADING + pad.top + pad.bottom + 2 * BORDER)
  const at = Math.max(left, Math.min(cx - w / 2, right - w))
  return {
    lines,
    size,
    left: tenth(at),
    bottom: tenth(Math.max(bottom, top + h)),
    width: w,
    height: h,
    tail: tenth(clamp(cx - at - 13 - BORDER, 7, w - 38)),
    origin: tenth(clamp(cx - at, 0, w)),
    padding: { x, ...pad },
    radius,
  }
}
