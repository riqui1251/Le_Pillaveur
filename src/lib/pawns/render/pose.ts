import type { PawnAnchors, PawnPieceArt } from './art'

/**
 * Où se posent les coiffes et les accessoires, d'après les points d'accroche
 * de la forme et les réglages `q` de la pièce :
 * - coiffe : [largeur de tête couverte, descente, inclinaison, largeur maxi] ;
 * - lunettes, masque : [écart des verres, hauteur des yeux, décalage, agrandissement] ;
 * - monocle : [centre x, centre y, rayon] ;
 * - moustache, nœud, médaille : [hauteur du point d'attache].
 */

export type PlacedPiece = {
  art: PawnPieceArt
  x: number
  y: number
  /** Échelle : 1 = 40 unités de large. */
  k: number
  tilt: number
  /** Derrière le corps (chapeau pointu glissé dans une couronne). */
  behind?: boolean
}

const PIECE_WIDTH = 40
const FLOWER_WIDTH = 15.5
const EYEWEAR = new Set(['lunettes', 'soleil', 'coeur', 'masque', 'videur'])

export const coversEyes = (accessory: string) => EYEWEAR.has(accessory) || accessory === 'monocle'

/** Décale (dx, dy) dans le repère incliné de `tilt` degrés. */
const turned = (x: number, y: number, dx: number, dy: number, tilt: number) => {
  const r = (tilt * Math.PI) / 180
  return { x: x + dx * Math.cos(r) - dy * Math.sin(r), y: y + dx * Math.sin(r) + dy * Math.cos(r) }
}

export function placeHat(id: string, art: PawnPieceArt, a: PawnAnchors): PlacedPiece {
  const [cover, drop, tilt, maxWidth] = art.q ?? []
  const [x, y, width, lean] = a.h
  const k = Math.min(width / cover, maxWidth / PIECE_WIDTH)
  if (id === 'pointu' && a.q !== undefined) return { art, x, y: a.q, k, tilt: 0, behind: true }
  return { art, x, y: id === 'aureole' && a.a !== undefined ? a.a : y + drop * k, k, tilt: tilt + lean }
}

function placeGarland(piece: (id: string) => PawnPieceArt | null, a: PawnAnchors): PlacedPiece[] {
  const [x, y, half, sag] = a.c
  const flowers = ['fleur1', 'fleur2', 'fleur3'].map(piece).filter((art) => art !== null)
  if (flowers.length === 0) return []
  const count = Math.max(5, Math.round((half * 2) / 9.4) + 1)
  const k = FLOWER_WIDTH / PIECE_WIDTH
  return Array.from({ length: count }, (_, i) => ({ i, t: (i / (count - 1)) * 2 - 1 }))
    .sort((p, q) => Math.abs(q.t) - Math.abs(p.t))
    .map(({ i, t }) => {
      const art = flowers[i % flowers.length]
      const tilt = i * 29
      return { art, k, tilt, ...turned(x + t * half, y + sag * (1 - t * t), 0, (art.h / 2) * k, tilt) }
    })
}

export function placeAccessory(id: string, piece: (id: string) => PawnPieceArt | null, a: PawnAnchors): PlacedPiece[] {
  if (id === 'lei') return placeGarland(piece, a)
  const art = piece(id)
  if (!art) return []
  const q = art.q ?? []
  if (EYEWEAR.has(id)) {
    const [spacing, eyes, shift, zoom] = q
    const [x, y, width, tilt] = a.y
    const k = Math.max(0.56, (width / spacing) * zoom)
    return [{ art, k, tilt, ...turned(x, y, -shift * k, eyes * k, tilt) }]
  }
  if (id === 'monocle') {
    const [cx, cy, radius] = q
    const [x, y, width, tilt] = a.y
    const k = Math.max(0.44, width / 2 / radius)
    const eye = turned(x, y, width / 2, 0, tilt)
    return [{ art, k, tilt: 0, x: eye.x - cx * k, y: eye.y + cy * k }]
  }
  if (id === 'moustache') {
    const [x, y, width, tilt] = a.b
    const k = width / PIECE_WIDTH
    return [{ art, k, tilt, ...turned(x, y, 0, q[0] * k, tilt) }]
  }
  const [x, y, width] = id === 'noeud' ? a.n : a.d
  const k = width / PIECE_WIDTH
  return [{ art, k, tilt: 0, x, y: y + q[0] * k }]
}

/** Jusqu'où va le pion coiffé : de chaque côté de son axe, et vers le haut. */
export function pawnExtent(box: readonly number[], placed: readonly PlacedPiece[]): { reach: number; peak: number } {
  const [left, top, right] = box
  let reach = Math.max(50 - left, right - 50)
  let peak = top
  for (const { art, x, y, k, tilt } of placed) {
    const half = (art.h * k) / 2
    const center = turned(x, y, 0, -half, tilt)
    reach = Math.max(reach, Math.abs(center.x - 50) + (k * PIECE_WIDTH) / 2)
    peak = Math.min(peak, center.y - half)
  }
  return { reach, peak }
}

/** Échelle qui fait tenir le pion coiffé dans son cadre, sans jamais l'agrandir. */
export function fitScale(box: readonly number[], placed: readonly PlacedPiece[]): number {
  const { reach, peak } = pawnExtent(box, placed)
  const bottom = box[3]
  return Math.min(1, 47.2 / reach, (bottom + 8.6) / (bottom - peak))
}
