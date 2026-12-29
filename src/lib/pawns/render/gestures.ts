import type { PawnGesture } from '../expressions'
import type { PawnStyle } from './art'
import { GOLD_EDGE, GOLD_WIRE } from './faces'

/**
 * Les gants d'un pion qui parle : le verre levé, le pouce, l'index, la main
 * ouverte. Le bras part de l'épaule (face-spots.ts), derrière le corps ; la
 * main passe devant, hors du cadre habituel du pion.
 */

type GlovePaint = {
  glove: string
  ink: string
  beer: string
  shine: string
  arm: number
  /** Liseré d'autocollant (dessin animé). */
  halo?: string
  gold?: true
}

const PAINTS: Readonly<Record<PawnStyle, GlovePaint>> = {
  dessin: { glove: '#fffaf0', ink: '#1a100b', beer: '#f5a623', shine: '#ffd98a', arm: 4, halo: '#fdeccb' },
  email: { glove: '#fbe1b2', ink: GOLD_EDGE, beer: '#d98a12', shine: '#ffd968', arm: 3.2, gold: true },
  bois: { glove: '#fff3d9', ink: '#46190c', beer: '#f1a726', shine: '#fecb58', arm: 4.2 },
}

/** [tracé, peinture, trait] ; `line` : un trait, sans fond. */
type Part = readonly [path: string, paint: 'glove' | 'beer' | 'shine' | 'line', width?: number]

const CUFF: Part = ['M-7.5 -2.5Q0 .5 7.5 -2.5L8.6 4Q0 7.5 -8.6 4Z', 'glove']
const FIST = 'M-9 -4C-12 -9 -11.5 -15 -8.5 -18.5C-6 -21 2 -21 7.5 -20.5C11.5 -20 12 -16 9.8 -15.3C12.8 -14.6 12.7 -10.8 10 -10.3C12.3 -9.6 12 -6 9.4 -5.6C10.8 -4.2 9.5 -1.8 7 -1.8L-5.5 -1.8C-7.5 -1.8 -8.4 -2.8 -9 -4Z'
const FOLDS: Part = ['M2.5 -15.3H9.8M2.5 -10.3H10M3 -5.6H9.4', 'line', 1.7]

const HANDS: Readonly<Record<'pouce' | 'doigt' | 'salut' | 'sante', readonly Part[]>> = {
  pouce: [
    ['M-9 -4C-12 -9 -11.5 -14 -8.8 -17.5C-8 -20.5 -8.8 -25 -8.3 -28.5C-7.6 -33 -1.5 -32.7 -1 -28.2C-.6 -25 -1.3 -22.5 -1.8 -20.6L7.5 -20.5C11.5 -20 12 -16 9.8 -15.3C12.8 -14.6 12.7 -10.8 10 -10.3C12.3 -9.6 12 -6 9.4 -5.6C10.8 -4.2 9.5 -1.8 7 -1.8L-5.5 -1.8C-7.5 -1.8 -8.4 -2.8 -9 -4Z', 'glove'],
    FOLDS,
    CUFF,
  ],
  doigt: [
    ['M-9 -4C-12 -9 -11.5 -15 -8.5 -18.5C-6 -21 2 -21 7.5 -21L22 -21.5C26.5 -21.3 26.5 -15.2 22 -15.2L9.8 -15.3C12.8 -14.6 12.7 -10.8 10 -10.3C12.3 -9.6 12 -6 9.4 -5.6C10.8 -4.2 9.5 -1.8 7 -1.8L-5.5 -1.8C-7.5 -1.8 -8.4 -2.8 -9 -4Z', 'glove'],
    ['M2.5 -10.3H10M3 -5.6H9.4M3 -15.3H10', 'line', 1.7],
    ['M-5 -20C-3.5 -25.5 2.5 -26.5 3.8 -23C4.6 -20.7 1.5 -18 -.5 -16', 'glove', 2],
    CUFF,
  ],
  salut: [
    ['M-8 -4C-9.5 -7 -10 -9.5 -9.5 -12C-12.5 -13 -16.5 -15.5 -18 -18C-19.5 -21.5 -15.8 -23.5 -13.2 -21.3L-8.8 -17.8C-9.5 -21 -11.3 -25.3 -11.8 -28.2C-12.3 -32.3 -7.3 -33 -6 -29.3L-3.3 -20.8C-3.3 -24.2 -3.6 -29 -3.3 -31.8C-2.8 -35.8 2.3 -35.7 2.6 -31.7L2.9 -20.9C3.9 -24 5 -28 6.3 -30.3C8.3 -33.5 12.5 -31.5 11.5 -27.8L8.4 -18.3C10 -20 11.8 -22 13.5 -22.8C16.7 -24 18.7 -20.8 16.6 -18.3C14 -15.2 11.5 -11 9.5 -7.5C8.7 -5.5 8.3 -4 7.5 -2L-6 -2C-6.8 -2.5 -7.5 -3 -8 -4Z', 'glove'],
    ['M-4 -11.5Q-1 -9.5 3 -10.5', 'line', 1.6],
    CUFF,
  ],
  sante: [
    ['M5 -27L24 -27L22 -2.5Q13.5 .5 7 -2.5Z', 'beer'],
    ['M8.3 -21L9.6 -6', 'shine'],
    ['M3.8 -26C2 -31 7 -34 10 -32C12 -36.5 19 -35.5 19.5 -32C24 -33.5 27.5 -29 24.6 -26C22 -23.8 19.5 -25.5 18 -24C16.5 -22 13.5 -22 12.5 -24.3C10 -23 5.5 -23 3.8 -26Z', 'glove'],
    [FIST, 'glove'],
    FOLDS,
    ['M-6 -19.5C-4 -25 4.5 -25.5 6 -22C7 -19.3 2 -18 -1 -16.3', 'glove', 2],
    CUFF,
  ],
}

type Raised = readonly [hand: keyof typeof HANDS, side: 1 | -1, dx: number, dy: number, turn: number]

const RAISED: Readonly<Record<PawnGesture, readonly Raised[]>> = {
  sante: [['sante', 1, 13, -25, 4]],
  pouce: [['pouce', 1, 14, -18, 6]],
  doigt: [['doigt', 1, 12, -14, -6]],
  salut: [['salut', 1, 13, -26, 14]],
  hourra: [['salut', 1, 13, -30, 16], ['salut', -1, 13, -30, 16]],
}

const SIZE = 0.92
const ROUND = 'stroke-linecap="round" stroke-linejoin="round"'

export type GestureLayers = {
  /** Sous le pion et son liseré. */
  halo: string
  /** Derrière le corps. */
  arms: string
  /** Devant tout. */
  hands: string
}

/** Le geste, bras compris, pour un corps dont les épaules sont en `arms`. */
export function drawGesture(gesture: PawnGesture, style: PawnStyle, arms: readonly [y: number, left: number, right: number]): GestureLayers {
  const p = PAINTS[style]
  const [y, left, right] = arms
  const wire = (d: string, width: number) =>
    p.gold
      ? `<path d="${d}" fill="none" stroke="${p.ink}" stroke-width="${width + 1.6}" ${ROUND}/><path d="${d}" fill="none" stroke="${GOLD_WIRE}" stroke-width="${width}" ${ROUND}/>`
      : `<path d="${d}" fill="none" stroke="${p.ink}" stroke-width="${width}" ${ROUND}/>`
  const part = ([d, paint, width = 2.2]: Part) => {
    if (paint === 'line') return `<path d="${d}" fill="none" stroke="${p.ink}" stroke-width="${width}" ${ROUND}/>`
    if (paint === 'shine') return `<path d="${d}" fill="none" stroke="${p.shine}" stroke-width="2.4" ${ROUND}/>`
    const fill = p[paint]
    return p.gold
      ? `<path d="${d}" fill="${fill}" stroke="${p.ink}" stroke-width="${width + 1.6}" ${ROUND}/><path d="${d}" fill="${fill}" stroke="${GOLD_WIRE}" stroke-width="${width}" ${ROUND}/>`
      : `<path d="${d}" fill="${fill}" stroke="${p.ink}" stroke-width="${width}" ${ROUND}/>`
  }

  const layers: GestureLayers = { halo: '', arms: '', hands: '' }
  for (const [hand, side, dx, dy, turn] of RAISED[gesture]) {
    const shoulder = side > 0 ? right : left
    const x = shoulder + side * dx
    const place = `translate(${+x.toFixed(1)} ${+(y + dy).toFixed(1)}) rotate(${side * turn}) scale(${side * SIZE} ${SIZE})`
    const arm = `M${shoulder - side * 6} ${y}C${shoulder + side * 7} ${y + 6} ${shoulder + side * (dx + 2)} ${y - 1} ${+x.toFixed(1)} ${+(y + dy + 3).toFixed(1)}`
    const parts = HANDS[hand]
    if (p.halo) {
      const outline = parts
        .filter(([, paint]) => paint === 'glove' || paint === 'beer')
        .map(([d, , width = 2.2]) => `<path d="${d}" fill="${p.halo}" stroke="${p.halo}" stroke-width="${+(width + 5).toFixed(1)}" stroke-linejoin="round"/>`)
        .join('')
      layers.halo += `<path d="${arm}" fill="none" stroke="${p.halo}" stroke-width="9" ${ROUND}/><g transform="${place}">${outline}</g>`
    }
    layers.arms += wire(arm, p.arm)
    layers.hands += `<g transform="${place}">${parts.map(part).join('')}</g>`
  }
  return layers
}
