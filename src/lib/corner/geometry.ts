/**
 * Où se tient chaque chose dans le coin, selon la place qu'il reste au-dessus
 * (ou à côté) des réglages. Tout est calculé d'après deux repères : le comptoir,
 * qui suit le bas de la pièce, et les bords, où s'accrochent l'ardoise et les
 * cadres. Mesures en unités de la pièce, agrandies d'un bloc sur grand écran.
 */

export type Point = readonly [x: number, y: number]

export type RoomGeometry = {
  w: number
  h: number
  /** Bande où tiennent les objets : centrée quand la pièce est très large, le mur court d'un bord à l'autre. */
  left: number
  /** Milieu de la pièce : la lampe, l'enseigne, le pion. */
  cx: number
  /** Bas du mur. */
  wall: number
  /** Dessus du comptoir. */
  counter: number
  pawn: { feet: number; width: number }
  /** Chez quelqu'un, côte à côte au comptoir : soi à gauche, l'hôte à droite. */
  pair: { self: number; host: number; width: number }
  lamp: Point
  light: number
  garland: number
  /** Taille de l'ardoise et des cadres : réduits quand le mur est court. */
  scale: number
  /** Les cadres seuls : sans étagère, ils laissent aussi la place de la cloche (l'ardoise, elle, doit se lire). */
  frameScale: number
  slate: Point
  frames: readonly Point[]
  /** Étagère : null sur un écran trop bas, où l'on choisit dans les réglages. */
  shelf: { top: number; people: number; places: readonly number[] } | null
  note: Point
  bell: Point
  /** Pièce basse : plaques d'une ligne, « Au hasard » écrit sur le comptoir. */
  compact: boolean
  /** Plaques sous le comptoir. */
  plates: { top: number; height: number; width: number; x: readonly [number, number] }
  crest: { x: number; top: number; size: number }
  /** Bas des bulles et du « TCHIN ! ». */
  speech: number
}

/** Hauteur du store et de sa frange : rien ne s'accroche plus haut. */
export const AWNING = 62
const AWNING_FOOT = 84
const SLATE = { w: 126, h: 140 }
const FRAME = { w: 56, h: 66 }
/** Entre deux cadres. */
const FRAME_GAP = 6
/** Un voisin d'étagère : son pion et son nom, au-dessus de la planche. */
const PERSON = 78
/** Du dessus de la planche au comptoir : de quoi poser le mot et la cloche dessous. */
const SHELF_GAP = 77
const SHELF_GAP_TIGHT = 66
/** En dessous, l'ardoise ne se lit plus : l'étagère s'en va plutôt. */
const SMALLEST = 0.8
const PAWN_RATIO = 1.42
/** Bas de l'ampoule, mesuré depuis le haut de la lampe. */
const BULB = 78

/** Ce que demandent les réglages posés sous la pièce : ton coin, sans puis avec « C'est bon », et une visite. */
export const PANEL = { own: 212, ownDone: 276, visit: 258 } as const
/** La pièce la plus basse qui se range encore ; en dessous, elle passe sous les réglages. */
const SHORTEST = 290

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const round = (value: number) => Math.round(value * 10) / 10

export function roomGeometry(width: number, height: number): RoomGeometry {
  const w = Math.max(300, width)
  const h = Math.max(SHORTEST, height)
  const band = Math.min(w, 640)
  const left = (w - band) / 2
  const right = left + band
  const cx = w / 2
  const wide = band >= 500

  // Le comptoir garde assez de devant pour ses plaques ; le reste va au mur.
  const front = h >= 540 ? 136 : clamp(h - 391, 76, 126)
  const counter = h - front
  const compact = front < 122
  /** Ce que la pièce a de plus que la maquette d'ordinateur : partagé entre les objets et le pion. */
  const extra = Math.max(0, counter - 391)

  // L'étagère tient entre les objets du mur et le comptoir : ils rapetissent un peu pour elle.
  const between = (gap: number) => (counter - gap - PERSON - AWNING_FOOT) / SLATE.h
  const roomy = between(SHELF_GAP) >= 1
  const hasShelf = roomy || between(SHELF_GAP_TIGHT) >= SMALLEST
  const scale = roomy ? 1 : hasShelf ? Math.min(1, between(SHELF_GAP_TIGHT)) : clamp((counter - AWNING_FOOT - 6) / SLATE.h, SMALLEST, 1)
  const shelfGap = (roomy ? SHELF_GAP : SHELF_GAP_TIGHT) + extra * 0.35
  const people = counter - shelfGap - PERSON
  const drop = extra * 0.35

  const objects = AWNING_FOOT + (hasShelf ? clamp(people - AWNING_FOOT - SLATE.h * scale, 0, 14) : 4) + drop * 0.5
  const lampTop = (extra > 20 ? 48 : 40) + drop * 0.5
  const bellTop = counter - (compact ? 54 : 46)
  const frameScale = hasShelf ? scale : clamp((bellTop - objects - 1) / (2 * FRAME.h + FRAME_GAP), 0.7, 1)
  const frameW = FRAME.w * frameScale
  const frameH = FRAME.h * frameScale
  const gap = FRAME_GAP * frameScale
  const edge = wide ? 20 : 10
  const outer = right - edge - frameW
  const inner = outer - gap - frameW
  const rows = [objects + scale, objects + scale + frameH + gap]

  const feet = counter + 11
  const pawnWidth = Math.min(wide ? 140 : 146 + extra * 0.12, (feet - lampTop - BULB) / PAWN_RATIO)

  const crestSize = compact ? 46 : 78
  const plateWidth = Math.min(134, cx - left - crestSize / 2 - 12)
  const plateTop = compact ? counter + 28 : counter + 53
  const plateX: [number, number] = wide
    ? [cx - crestSize / 2 - 42 - plateWidth, cx + crestSize / 2 + 42]
    : [left + 10, right - 10 - plateWidth]

  const places = wide
    ? [left + 10, left + 76, left + 142, right - 198, right - 132, right - 66]
    : [left + 9, left + 65, right - 121, right - 65]

  const point = (x: number, y: number): Point => [round(x), round(y)]
  return {
    w,
    h,
    left: round(left),
    cx: round(cx),
    wall: round(counter + 14),
    counter: round(counter),
    pawn: { feet: round(feet), width: round(pawnWidth) },
    pair: { self: round(cx - (wide ? 88 : 80)), host: round(cx + (wide ? 88 : 80)), width: round(Math.min(pawnWidth, 128)) },
    lamp: point(cx - 52, lampTop),
    light: round(lampTop + 68),
    garland: round(72 + drop * 0.3),
    scale,
    frameScale,
    slate: point(left + (wide ? 18 : 12), objects),
    frames: [point(inner, rows[0]), point(outer, rows[0]), point(inner, rows[1]), point(outer, rows[1])],
    shelf: hasShelf ? { top: round(counter - shelfGap), people: round(people), places: places.map(round) } : null,
    note: point(left + (wide ? 20 : 8), counter - 40),
    bell: point(right - (wide ? 93 : 86), bellTop),
    compact,
    plates: { top: round(plateTop), height: compact ? 44 : 58, width: round(plateWidth), x: [round(plateX[0]), round(plateX[1])] },
    crest: { x: round(cx - crestSize / 2), top: round(compact ? counter + 27 : counter + 42), size: crestSize },
    speech: round(Math.max(AWNING_FOOT + 44, feet - pawnWidth * PAWN_RATIO - 2)),
  }
}

export type CornerLayout = {
  /** Réglages sous la pièce, ou à sa droite. */
  side: boolean
  /** Assez de place pour montrer d'un coup toutes les rubriques d'un onglet. */
  roomy: boolean
  /** Place des réglages, en pixels : hauteur sous la pièce, largeur à côté. */
  panel: number
  /** La pièce à l'écran, en pixels. */
  room: { width: number; height: number }
  /** Agrandissement de la pièce. */
  zoom: number
}

/** La plus petite pièce bien rangée, en unités : au-delà, on agrandit. */
const NARROWEST = 375
const LOWEST = { below: 580, beside: 517 }
/** Une fenêtre haute et large : la pièce s'agrandit jusque-là, le reste va aux réglages. */
const TALL = { width: 700, zoom: 1.3, panel: 340, share: 0.38 }

/** Partage l'écran entre la pièce et ses réglages. `panelHeight` : ce que demandent les réglages posés dessous. */
export function cornerLayout(width: number, height: number, panelHeight: number): CornerLayout {
  const zoomed = (room: { width: number; height: number }, lowest: number) =>
    Math.max(1, round2(Math.min(room.width / NARROWEST, room.height / lowest)))

  const side = width > height * 1.1 ? width >= 600 : width >= 900 && width >= height
  if (side) {
    const panel = Math.round(clamp(width * 0.42, 300, 421))
    const room = { width: width - panel, height }
    return { side, roomy: true, panel, room, zoom: zoomed(room, LOWEST.beside) }
  }
  const spare = Math.round(Math.min(height * TALL.share, height - TALL.zoom * LOWEST.below))
  const roomy = width >= TALL.width && spare >= Math.max(TALL.panel, panelHeight)
  const panel = roomy ? spare : panelHeight
  const room = { width, height: Math.max(SHORTEST, height - panel) }
  return { side, roomy, panel, room, zoom: zoomed(room, LOWEST.below) }
}

const round2 = (value: number) => Math.floor(value * 1000) / 1000
