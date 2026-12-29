import type { PawnFace, PawnGesture } from '../expressions'
import { DEFAULT_PAWN_LOOK, sanitizePawnLook, type PawnLook } from '../look'
import { pawnArtKey, pawnArtState, pieceArt, shapeArt, type PawnArtState, type PawnPieceArt, type PawnShapeArt, type PawnStyle } from './art'
import { pawnBase } from './bases'
import { faceSpot, outlineOf, withoutFace, type FaceSpot } from './face-spots'
import { GOLD_EDGE, GOLD_WIRE, drawFace } from './faces'
import { bodyPaint, type BodyPaint } from './finishes'
import { drawGesture } from './gestures'
import { BROWN, CREAM, penOf, skinOf, type Pen } from './pens'
import { coversEyes, fitScale, pawnExtent, placeAccessory, placeHat, type PlacedPiece } from './pose'

export { hasOwnFace } from './face-spots'
export { loadPawnArt, pawnArtKey, pawnArtState, subscribePawnArt, type PawnArtState } from './art'

/**
 * Le cadre de l'image : le pion seul (100 × 142), le pion et ses bras levés
 * (180 × 176, socle au même endroit), ou sa tête dans un carré.
 */
export type PawnFrame = 'pion' | 'pose' | 'tete'

export type PawnSvgOptions = {
  /** Victoires gravées sur le socle « certifié ». */
  counter?: number
  /** La tête qu'il fait ; sans elle, celle de son dessin. */
  face?: PawnFace | null
  /** Ce qu'il fait de ses mains ; ne se voit en entier que dans le cadre `pose`. */
  gesture?: PawnGesture | null
  frame?: PawnFrame
  /** Fige la finition holographique. */
  reducedMotion?: boolean
  /** Dessins à considérer comme chargés ; par défaut, ceux qui le sont. */
  state?: PawnArtState
}

const BASE_Y = 113.6

const placement = (p: PlacedPiece) =>
  `translate(${+p.x.toFixed(2)} ${+p.y.toFixed(2)})${p.tilt ? ` rotate(${+p.tilt.toFixed(1)})` : ''} scale(${+(p.k / 20).toFixed(4)})`

const border = (pen: Pen, d: string, unit: number, transform = '') => {
  const [color, width] = pen.border
  if (!width) return ''
  return `<path d="${d}"${transform && ` transform="${transform}"`} fill="${color}" stroke="${color}" stroke-width="${+(width * unit).toFixed(1)}" stroke-linejoin="round"/>`
}

/** Pion de secours, quand le dessin n'a pas pu être chargé. */
const FALLBACK = 'M50 14C62 14 71 23 71 35C71 43 67 50 61 54L66 60C67 63 65 66 62 66C64 80 72 88 80 96C84 100 84 113.6 78 113.6H22C16 113.6 16 100 20 96C28 88 36 80 38 66C35 66 33 63 34 60L39 54C33 50 29 43 29 35C29 23 38 14 50 14Z'

function fallbackBody(pen: Pen, body: BodyPaint): string {
  const fills = body.fills.map((fill) => `<path d="${FALLBACK}" fill="${fill}"/>`).join('')
  const lines = pen.lines.map(([color, width]) => `<path d="${FALLBACK}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`).join('')
  return border(pen, FALLBACK, 1) + fills + lines
}

/** Ce que le pion porte, posé sur son dessin, et de combien le tout se réduit pour tenir dans l'image. */
function dressed(look: PawnLook, shape: PawnShapeArt): { placed: PlacedPiece[]; k: number } {
  const style = look.style as PawnStyle
  const placed = placeAccessory(look.acc, (id) => pieceArt(style, 'accessoires', id), shape.p)
  const hat = pieceArt(style, 'coiffes', look.hat)
  if (hat) placed.push(placeHat(look.hat, hat, shape.p))
  return { placed, k: fitScale(shape.b, placed) }
}

const ellipse = ([x, y, rx, ry]: readonly number[], grow: number, fill: string) =>
  `<ellipse cx="${x}" cy="${y}" rx="${+(rx + grow).toFixed(2)}" ry="${+(ry + grow).toFixed(2)}" fill="${fill}"/>`

/** Le médaillon crème où paraît le visage d'une forme qui n'en a pas. */
function facePlate(plate: readonly number[], style: PawnStyle, skin: string, edge: string): string {
  if (style === 'email') return ellipse(plate, 2.6, edge) + ellipse(plate, 2, GOLD_WIRE) + ellipse(plate, 0.4, edge) + ellipse(plate, 0, skin)
  return ellipse(plate, 1.4, edge) + ellipse(plate, 0, skin)
}

/** Le visage qui parle, posé sur le corps et sous les lunettes. */
function faceLayer(face: PawnFace, look: PawnLook, shape: PawnShapeArt, spot: FaceSpot, body: BodyPaint): string {
  const style = look.style as PawnStyle
  const skin = skinOf(style, spot.skin ? shape.a[spot.skin[0]][0] : 'c')
  const units = (d: string, fills: readonly string[]) => `<g transform="scale(.05)">${fills.map((fill) => `<path d="${d}" fill="${fill}"/>`).join('')}</g>`

  let under = spot.bare ? units(outlineOf(shape, spot.bare), body.fills) : ''
  if (spot.plate) under += facePlate(spot.plate, style, skin, style === 'bois' ? BROWN : body.neon ? '#4d0a52' : GOLD_EDGE)
  else if (spot.patch) under += `<path d="${spot.patch}" fill="${skin}"/>`
  else if (spot.skin && !spot.ink) under += units(outlineOf(shape, spot.skin), [skin])

  const [x, y, tilt, scale, mouth] = spot.at
  const { eyes, mouth: lips } = drawFace(face, mouth, style, spot.muzzle)
  return `${under}<g transform="translate(${x} ${y})${tilt ? ` rotate(${tilt})` : ''} scale(${scale})">${eyes}${spot.eyesOnly ? '' : lips}</g>`
}

const POSE_BOX = '-40 -46 180 176'

/** Le carré autour de la tête ; les yeux un peu au-dessus du milieu. */
function headBox(spot: FaceSpot | null, k: number): string {
  const [x, y, , scale] = spot?.at ?? [50, 50, 0, 1]
  const side = Math.max(50, Math.min(72, scale * 60)) * 1.22 * k
  const cx = 50 + (x - 50) * k
  const cy = BASE_Y + (y - BASE_Y) * k
  return [cx - side / 2, cy - side * 0.46, side, side].map((n) => +n.toFixed(1)).join(' ')
}

/**
 * SVG complet du pion (viewBox "0 -12 100 142") : socle, corps, accessoire,
 * coiffe. Tant que le dessin n'est pas chargé (voir loadPawnArt), seul le
 * socle est là. Fait pour un <img> : ses identifiants internes ne sont pas
 * uniques dans une page.
 */
export function pawnSvg(input: PawnLook, opts: PawnSvgOptions = {}): string {
  const look = sanitizePawnLook(input) ?? DEFAULT_PAWN_LOOK
  const style = look.style as PawnStyle
  const state = opts.state ?? pawnArtState(pawnArtKey(look))
  const body = bodyPaint(look.finish, style, opts.reducedMotion === true)
  const pen = penOf(style, body.neon)
  const wins = Number.isFinite(opts.counter) ? Math.max(0, Math.floor(opts.counter as number)) : 0
  const shape = state === 'ready' || state === 'partial' ? shapeArt(style, look.shape) : null

  const { placed, k } = shape ? dressed(look, shape) : { placed: [] as PlacedPiece[], k: 1 }
  const cushion = look.base === 'coussin' ? pieceArt(style, 'accessoires', 'coussin') : null
  const cushionAt: PlacedPiece | null = cushion && { art: cushion, x: 50, y: 126.2, k: 78 / 40, tilt: 0 }
  const base = cushionAt ? null : pawnBase(look.base, pen, wins)

  /* Une pièce répétée (les fleurs du collier) n'est écrite qu'une fois. */
  const drawn = new Map<PawnPieceArt, number>()
  const piece = (p: PlacedPiece) => {
    const known = drawn.get(p.art)
    if (known !== undefined) return `<use xlink:href="#d${known}" transform="${placement(p)}"/>`
    const id = drawn.size + 1
    drawn.set(p.art, id)
    return `<g transform="${placement(p)}"><g id="d${id}">${pen.draw(p.art, String(id))}</g></g>`
  }
  const spot = shape && faceSpot(style, look.shape)
  const gesture = spot && opts.gesture ? drawGesture(opts.gesture, style, spot.arms) : null
  const fit = k < 0.999 ? ` transform="translate(${+(50 - 50 * k).toFixed(2)} ${+(BASE_Y - BASE_Y * k).toFixed(2)}) scale(${+k.toFixed(4)})"` : ''

  const glow = body.neon
    ? '<filter id="g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
    : ''
  const borders = pen.border[1]
    ? `<g${glow && ' filter="url(#g)"'}>` +
      (cushionAt ? border(pen, cushionAt.art.s, 20 / cushionAt.k, placement(cushionAt)) : base ? border(pen, base.outline, 1) : '') +
      (shape ? `<g${fit}>${border(pen, shape.s, 20, 'scale(.05)')}${placed.map((p) => border(pen, p.art.s, 20 / p.k, placement(p))).join('')}</g>` : '') +
      '</g>'
    : ''

  const viewBox = opts.frame === 'pose' ? POSE_BOX : opts.frame === 'tete' ? headBox(spot, k) : '0 -12 100 142'
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${viewBox}"><defs>${body.defs}${pen.defs}${glow}</defs>`
  if (gesture?.halo) svg += `<g${fit}>${gesture.halo}</g>`
  svg += borders + (cushionAt ? piece(cushionAt) : base?.svg ?? '')
  if (shape) {
    svg += `<g${fit}>${gesture?.arms ?? ''}${placed.filter((p) => p.behind).map(piece).join('')}<g transform="scale(.05)">${pen.draw(spot && opts.face ? withoutFace(shape, spot) : shape, '0', body)}</g>`
    if (spot && opts.face) svg += faceLayer(opts.face, look, shape, spot, body)
    svg += placed.filter((p) => !p.behind).map(piece).join('') + (gesture?.hands ?? '') + '</g>'
  } else if (state === 'failed') {
    svg += fallbackBody(pen, body)
  }
  return svg + '</svg>'
}

export type PawnEyes = {
  x: number
  y: number
  gap: number
  tilt: number
  /** La couleur du visage, pour des paupières. */
  lid: string
}

const FACES: Readonly<Record<PawnStyle, string>> = { dessin: CREAM, email: '#fbe1b2', bois: '#fde4b3' }

/** Où sont les yeux dans l'image du pion ; null : une monture les cache, ou le dessin n'est pas arrivé. */
export function pawnEyes(input: PawnLook): PawnEyes | null {
  const look = sanitizePawnLook(input) ?? DEFAULT_PAWN_LOOK
  const style = look.style as PawnStyle
  const shape = shapeArt(style, look.shape)
  if (!shape || coversEyes(look.acc)) return null
  const { k } = dressed(look, shape)
  const [x, y, gap, tilt] = shape.p.y
  return { x: 50 + (x - 50) * k, y: BASE_Y + (y - BASE_Y) * k, gap: gap * k, tilt, lid: look.shape === 'alien' ? '#accc3c' : FACES[style] }
}

/** Le haut du pion coiffé, dans le repère de son image (0 à 130, le haut du cadre à -12). */
export function pawnTop(input: PawnLook): number {
  const look = sanitizePawnLook(input) ?? DEFAULT_PAWN_LOOK
  const shape = shapeArt(look.style as PawnStyle, look.shape)
  if (!shape) return 14
  const { placed, k } = dressed(look, shape)
  return BASE_Y + (pawnExtent(shape.b, placed).peak - BASE_Y) * k
}

/** Le bas de son visage, dans le même repère : une bulle posée plus haut le cacherait. */
export function pawnChin(input: PawnLook): number {
  const look = sanitizePawnLook(input) ?? DEFAULT_PAWN_LOOK
  const style = look.style as PawnStyle
  const spot = faceSpot(style, look.shape)
  const shape = shapeArt(style, look.shape)
  if (!spot || !shape) return 80
  const [, eyes, , scale, mouth] = spot.at
  const low = spot.plate ? spot.plate[1] + spot.plate[3] : eyes + mouth + 9 * scale
  return BASE_Y + (low - BASE_Y) * dressed(look, shape).k
}

const URI_CACHE_MAX = 200
const uriCache = new Map<string, string>()

/**
 * Le pion en data URI, pour un <img> ; mis en cache par look rendu. Dépend
 * des dessins déjà chargés : un composant passe par usePawnImage, qui les
 * charge et suit leur arrivée.
 */
export function pawnDataUri(look: PawnLook, opts: PawnSvgOptions = {}): string {
  const state = opts.state ?? pawnArtState(pawnArtKey(look))
  const key = [state, look.style, look.shape, look.finish, look.hat, look.acc, look.base, opts.counter ?? 0, opts.reducedMotion ? 1 : 0, opts.face ?? '', opts.gesture ?? '', opts.frame ?? ''].join('|')
  const hit = uriCache.get(key)
  if (hit !== undefined) return hit
  const uri = 'data:image/svg+xml;charset=utf-8,' + pawnSvg(look, { ...opts, state }).replace(/[%#<>"]/g, encodeURIComponent)
  if (uriCache.size >= URI_CACHE_MAX) {
    const oldest = uriCache.keys().next().value
    if (oldest !== undefined) uriCache.delete(oldest)
  }
  uriCache.set(key, uri)
  return uri
}
