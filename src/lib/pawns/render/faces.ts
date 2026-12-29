import type { PawnFace } from '../expressions'
import type { PawnStyle } from './art'

/**
 * Les neuf têtes qu'un pion peut faire, dans la main de chaque style.
 *
 * Tout est dessiné autour du milieu des yeux, pour un écart de 20 entre eux ;
 * `m` est la hauteur de la bouche dans ce repère. face-spots.ts dit où ce
 * repère se pose sur chaque forme.
 */

type FacePaint = {
  ink: string
  white: string
  water: string
  red: string
  blush: string
  spark: string
  /** Filet d'or autour des petites formes pleines (émail). */
  gold?: true
}

const PAINTS: Readonly<Record<PawnStyle, FacePaint>> = {
  dessin: { ink: '#1a100b', white: '#fffdf6', water: '#7cc4ea', red: '#c8323c', blush: '#f0808a', spark: '#fff6d0' },
  email: { ink: '#191715', white: '#fff6e4', water: '#3f7fd0', red: '#b00d24', blush: '#e08c80', spark: '#ffd968', gold: true },
  bois: { ink: '#46190c', white: '#fef8ea', water: '#68b3e4', red: '#c11928', blush: '#f1a08a', spark: '#fecb58' },
}

export const GOLD_EDGE = '#7a4c0e'
export const GOLD_WIRE = 'url(#mb)'

/** L'œil des vieux dessins animés : un ovale plein, une part de tarte en moins. */
const EYE = 'M.4 .6L3.76 -3.96A4.5 7.2 0 1 0 4.5 -.11Z'

export type FaceDrawing = { eyes: string; mouth: string }

/** Les yeux et la bouche à part : un museau garde la sienne, seul son regard change. `muzzle` : une truffe pour nez. */
export function drawFace(face: PawnFace, m: number, style: PawnStyle, muzzle = false): FaceDrawing {
  const p = PAINTS[style]
  const l = (d: string, width = 2.4, color = p.ink) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
  const at = (x: number, y: number, scale: number, turn: number, svg: string) => `<g transform="translate(${x} ${y})${turn ? ` rotate(${turn})` : ''} scale(${scale})">${svg}</g>`
  const shape = (d: string, fill: string, width: number) => {
    const outline = (color: string, w: number) => `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${w}" stroke-linejoin="round"/>`
    return p.gold ? outline(GOLD_EDGE, width + 1.4) + outline(GOLD_WIRE, width) : outline(p.ink, width)
  }

  const eye = (x: number, y = 0, scale = 1, glance: 1 | -1 = 1) => `<path d="${EYE}" transform="translate(${x} ${y}) scale(${glance * scale} ${scale})" fill="${p.ink}"/>`
  /** Ce qui reste sous une paupière. */
  const lidded = (below: string, svg: string) => `<clipPath id="lid"><path d="${below}"/></clipPath><g clip-path="url(#lid)">${svg}</g>`
  const cheek = (x: number, y: number, r = 3.4) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${+(r * 0.72).toFixed(2)}" fill="${p.blush}" opacity=".75"/>`
  const drop = (x: number, y: number, scale: number, turn = 0) => at(x, y, scale, turn, shape('M0 -5C2.6 -1.2 3.8 .8 3.8 2.6A3.8 3.8 0 0 1 -3.8 2.6C-3.8 .8 -2.6 -1.2 0 -5Z', p.water, 1.5))
  const heart = (x: number, turn: number) => at(x, 0, 1.08, turn, shape('M0 6C-6.5 1.6 -7.6 -1.4 -6.4 -4C-5 -6.8 -1.3 -6.3 0 -3.3C1.3 -6.3 5 -6.8 6.4 -4C7.6 -1.4 6.5 1.6 0 6Z', p.red, 1.7))
  const fizz = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${p.white}" stroke="${p.ink}" stroke-width="1.5"/>`

  const nose = (y: number) => muzzle ? `<path d="M-4.6 ${y - 2.2}Q0 ${y - 4.4} 4.6 ${y - 2.2}C4.8 ${y + 0.6} 2 ${y + 2.6} 0 ${y + 2.8}C-2 ${y + 2.6} -4.8 ${y + 0.6} -4.6 ${y - 2.2}Z" fill="${p.ink}"/>` : l(`M-1.6 ${y - 1.8}C1.2 ${y - 3} 3.6 ${y - 0.6} 1.8 ${y + 1.2}C1 ${y + 1.9} -.4 ${y + 1.8} -1.2 ${y + 1.2}`, 1.7)
  const grin = (w: number, h: number) => {
    const to = (x: number, y: number) => `${+(x * w).toFixed(2)} ${+(y * h).toFixed(2)}`
    return (
      `<g transform="translate(0 ${m})"><path d="M${-w} -1.5Q0 1.8 ${w} -1.5C${to(0.96, 0.72)} ${to(0.5, 1)} 0 ${h}C${to(-0.5, 1)} ${to(-0.96, 0.72)} ${-w} -1.5Z" fill="${p.ink}" stroke="${p.ink}" stroke-width="2" stroke-linejoin="round"/>` +
      `<path d="M${to(-0.56, 0.66)}C${to(-0.3, 0.34)} ${to(0.3, 0.34)} ${to(0.56, 0.66)}C${to(0.3, 0.92)} ${to(-0.3, 0.92)} ${to(-0.56, 0.66)}Z" fill="${p.red}"/></g>`
    )
  }
  const dimples = (x: number) => l(`M${-x} ${m - 3.6}Q${-x + 1.4} ${m - 2.6} ${-x + 2.2} ${m - 0.6}M${x} ${m - 3.6}Q${x - 1.4} ${m - 2.6} ${x - 2.2} ${m - 0.6}`, 1.9)

  switch (face) {
    case 'rire':
      return {
        eyes: l('M-15.5 2.5Q-10 -8.5 -4.5 2.5M4.5 2.5Q10 -8.5 15.5 2.5', 2.8) + drop(-20, 2, 0.95, 58) + drop(20, 2, 0.95, -58),
        mouth: nose(m - 7) + grin(11.5, 13) + dimples(13.6),
      }
    case 'fier':
      return {
        eyes: lidded('M-40 .6H40V40H-40Z', eye(-10, 1.5) + eye(10, 1.5)) + l('M-15.6 .6H-4.4M4.4 .6H15.6', 2.6) + l('M-15.5 -7.5Q-10 -9 -5 -6.6M4.5 -10.5Q10 -15.5 16 -11', 2.5),
        mouth:
          nose(m - 7) +
          l(`M-9 ${m + 2}C-3 ${m + 5.5} 6 ${m + 4} 11.5 ${m - 2.5}`, 2.6) +
          l(`M9.3 ${m - 4.6}Q12.6 ${m - 4} 13.3 ${m - 1}`, 2) +
          at(16.5, m + 3.5, 0.72, 0, shape('M0 -6L1.5 -1.5L6 0L1.5 1.5L0 6L-1.5 1.5L-6 0L-1.5 -1.5Z', p.spark, 1.3)),
      }
    case 'choc':
      return {
        eyes:
          `<g fill="${p.white}" stroke="${p.ink}" stroke-width="2.2"><ellipse cx="-10" rx="7.2" ry="8.8"/><ellipse cx="10" rx="7.2" ry="8.8"/></g><circle cx="-9" cy=".6" r="2.3" fill="${p.ink}"/><circle cx="9" cy=".6" r="2.3" fill="${p.ink}"/>` +
          l('M-15.5 -13.5Q-10 -17.5 -5.5 -14.5M5.5 -14.5Q10 -17.5 15.5 -13.5'),
        mouth: `<ellipse cy="${m + 5}" rx="5.2" ry="7.2" fill="${p.ink}"/><path d="M-3.6 ${m + 8.2}Q0 ${m + 4.6} 3.6 ${m + 8.2}Q0 ${m + 12.2} -3.6 ${m + 8.2}Z" fill="${p.red}"/>`,
      }
    case 'fache':
      return {
        eyes: lidded('M-40 -16.5L0 0L40 -16.5V40H-40Z', eye(-9.5, 2) + eye(9.5, 2, 1, -1)) + l('M-16.5 -8.5L-3.5 -2.2M16.5 -8.5L3.5 -2.2', 3.6),
        mouth:
          nose(m - 6) +
          `<path d="M-9.5 ${m + 8}C-9 ${m + 1} -4 ${m - 0.5} 0 ${m - 0.5}C4 ${m - 0.5} 9 ${m + 1} 9.5 ${m + 8}Q0 ${m + 4.6} -9.5 ${m + 8}Z" fill="${p.white}" stroke="${p.ink}" stroke-width="2.3" stroke-linejoin="round"/>` +
          l(`M-4.6 ${m + 0.8}L-5 ${m + 6}M0 ${m + 0.2}V${m + 5.3}M4.6 ${m + 0.8}L5 ${m + 6}`, 1.4),
      }
    case 'triste':
      return {
        eyes: eye(-9.5, 2, 0.95) + eye(9.5, 2, 0.95, -1) + l('M-15 -4.5Q-10 -9.5 -4.5 -11.5M15 -4.5Q10 -9.5 4.5 -11.5', 2.6) + drop(-13.5, 14, 1.05),
        mouth: nose(m - 6) + l(`M-7.5 ${m + 6.5}Q0 ${m - 2.5} 7.5 ${m + 6.5}`, 2.6) + l(`M-3 ${m + 8.6}Q0 ${m + 7} 3 ${m + 8.6}`, 1.7),
      }
    case 'vapes':
      return {
        eyes:
          cheek(-14.5, 8.5) + cheek(14.5, 8.5) + lidded('M-40 1.6H40V40H-40Z', eye(-10, 1.5, 1, -1)) + l('M-15.8 1.8L-4.4 .2', 2.6) +
          l('M10 1C11.6 -.8 13.3 1 12.3 2.8C11 5 7.3 4.6 6.6 1.6C5.8 -2 9.2 -5.2 12.7 -4.2C16.3 -3.2 17.2 1.2 15.4 4.2', 2) +
          l('M-15.5 -7Q-10 -10.5 -5 -8M6 -10.5Q11 -13.5 16 -9.5', 2.3) + fizz(20, -9, 2.8) + fizz(24, -17, 2) + fizz(19, -21, 1.4),
        mouth:
          nose(m - 7) + l(`M-10.5 ${m + 1}Q-7 ${m - 2} -3.5 ${m + 1}T3.5 ${m + 1}T10.5 ${m + 1}`, 2.5) +
          `<path d="M1 ${m + 1.8}C1.5 ${m + 8.5} 8.5 ${m + 8.5} 8.3 ${m + 1.2}Z" fill="${p.red}" stroke="${p.ink}" stroke-width="1.8" stroke-linejoin="round"/>`,
      }
    case 'clin':
      return {
        eyes: l('M-15.5 1Q-10 5.5 -4.5 1', 2.8) + l('M-15.6 -6.5Q-10 -9 -5 -6M4.5 -11.5Q10 -15.5 16 -11') + eye(10, 0, 1.05),
        mouth: nose(m - 7) + grin(10, 10.5) + dimples(12),
      }
    case 'coeur':
      return { eyes: heart(-10, -6) + heart(10, 6), mouth: nose(m - 7) + grin(9.5, 10) + cheek(-15.5, 9.5, 2.8) + cheek(15.5, 9.5, 2.8) }
    case 'dort':
      return {
        eyes: l('M-15.5 0Q-10 5.5 -4.5 0M4.5 0Q10 5.5 15.5 0', 2.7) + l('M-14 -7Q-10 -8.6 -6 -7M6 -7Q10 -8.6 14 -7', 2.2),
        mouth: nose(m - 7) + `<ellipse cy="${m + 3.5}" rx="3.6" ry="3" fill="${p.ink}"/>`,
      }
  }
}
