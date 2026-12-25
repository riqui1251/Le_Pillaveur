import { CREAM, GOLD, INK, RED, type Pen } from './pens'

/**
 * Socles dessinés par le code (tous sauf le coussin) : des disques vus de
 * trois quarts, avec le trait du style du pion.
 */

export type PawnBase = {
  /** Contour, pour le liseré. */
  outline: string
  svg: string
}

const CX = 50
const CY = 112.4
const RX = 35
const RY = 7.8

const side = (t: number) => `M${CX - RX} ${CY}V${CY + t}A${RX} ${RY} 0 0 0 ${CX + RX} ${CY + t}V${CY}A${RX} ${RY} 0 0 1 ${CX - RX} ${CY}Z`
const outline = (t: number) => `M${CX - RX} ${CY}V${CY + t}A${RX} ${RY} 0 0 0 ${CX + RX} ${CY + t}V${CY}A${RX} ${RY} 0 0 0 ${CX - RX} ${CY}Z`
const ellipse = (rx: number, ry: number, attrs: string) => `<ellipse cx="${CX}" cy="${CY}" rx="${rx}" ry="${ry}" ${attrs}/>`
const drawn = (pen: Pen, el: (attrs: string) => string, scale = 1) =>
  pen.lines.map(([color, width]) => el(`fill="none" stroke="${color}" stroke-width="${+(width * scale).toFixed(2)}" stroke-linejoin="round"`)).join('')

type Disc = { t: number; side: string; top: string; onTop?: string; onSide?: string }

function disc(pen: Pen, { t, side: sideColor, top, onTop = '', onSide = '' }: Disc): PawnBase {
  return {
    outline: outline(t),
    svg:
      `<path d="${side(t)}" fill="${sideColor}"/>${onSide}${drawn(pen, (attrs) => `<path d="${side(t)}" ${attrs}/>`)}` +
      `${ellipse(RX, RY, `fill="${top}"`)}${onTop}${drawn(pen, (attrs) => ellipse(RX, RY, attrs))}`,
  }
}

const engraved = (y: number, text: string, size: number, color: string, more = '') =>
  `<text x="${CX}" y="${y}" text-anchor="middle" font-weight="900" font-size="${size}" fill="${color}" ${more}>${text}</text>`
const SANS = 'font-family="Arial Black,Arial,sans-serif"'

const plate = (pen: Pen, x: number, y: number, w: number, h: number, fill: string) => {
  const rect = (attrs: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.4" ${attrs}/>`
  return rect(`fill="${fill}"`) + drawn(pen, rect, 0.7)
}

const BASES: Readonly<Record<string, (pen: Pen, wins: number) => PawnBase>> = {
  bois: (pen) =>
    disc(pen, {
      t: 5.6, side: '#8a4f2a', top: '#cc8644',
      onTop: '<path d="M20 109.4Q34 107.4 48 109T80 108.6M17.5 113.4Q30 111.6 44 113.6T83 112.8M27 117.2Q42 115.6 56 117.4T74 116.8" stroke="#8a4f2a" stroke-width="1.1" fill="none" stroke-linecap="round"/>',
    }),
  sousbock: (pen) => disc(pen, { t: 3, side: '#d3b27e', top: CREAM, onTop: ellipse(28.5, 5.9, `fill="none" stroke="${RED}" stroke-width="2"`) }),
  jeton: (pen) => {
    const notches = [-1.2, -0.72, -0.24, 0.24, 0.72, 1.2].map((a) => {
      const w = 6.2 * Math.cos(a)
      return `<rect x="${(CX + RX * Math.sin(a) - w / 2).toFixed(1)}" y="${(CY + RY * Math.cos(a) - 0.6).toFixed(1)}" width="${w.toFixed(1)}" height="6.6" fill="${CREAM}"/>`
    })
    return disc(pen, { t: 5.6, side: '#8e1c2d', top: RED, onSide: notches.join(''), onTop: ellipse(27.5, 5.7, `fill="none" stroke="${CREAM}" stroke-width="2.6" stroke-dasharray="6.4 4.6"`) })
  },
  plateau: (pen) =>
    disc(pen, { t: 3, side: '#8592a0', top: '#cfd8e0', onTop: `<path d="M24 116.6L44 105.4H53L31 118.2Z" fill="#f4f8fa"/>${ellipse(29.5, 6, 'fill="none" stroke="#8592a0" stroke-width="1.2"')}` }),
  marbre: (pen) =>
    disc(pen, {
      t: 6.6, side: '#d8cec4', top: '#f5eee6',
      onTop: '<path d="M22 114.6C31 113 33 108.6 42 107.6S52 105.6 56 105M44 119C52 117 55 112.4 64 111.4S76 108.6 80 108" stroke="#b1a8a0" stroke-width="1.3" fill="none" stroke-linecap="round"/>',
      onSide: '<path d="M27 124.6L31 118.4M58 126.6L62 120.4M70 124.8L73 118.6" stroke="#b1a8a0" stroke-width="1.3" stroke-linecap="round"/>',
    }),
  certifie: (pen, wins) => {
    const base = disc(pen, { t: 6.8, side: '#2b2729', top: '#4a464b', onTop: ellipse(31, 6.3, `fill="none" stroke="${GOLD}" stroke-width="1.5"`) })
    const text = engraved(122.6, `${wins} VICTOIRE${wins > 1 ? 'S' : ''}`, 5.4, INK, `${SANS} textLength="40" lengthAdjust="spacingAndGlyphs"`)
    return { ...base, svg: base.svg + plate(pen, 28, 115.4, 44, 9.6, GOLD) + text }
  },
  staff: (pen) => {
    const base = disc(pen, { t: 6.8, side: '#2b2729', top: '#4a464b' })
    return { ...base, svg: base.svg + engraved(124.2, 'STAFF', 7, GOLD, `${SANS} letter-spacing="1.6"`) }
  },
  numerote: (pen) => {
    const base = disc(pen, { t: 6.8, side: '#b1740f', top: GOLD, onTop: '<path d="M22 115.4L39 105.6H46L28 117Z" fill="#fff1b4"/>' })
    return { ...base, svg: base.svg + `<rect x="33" y="115.2" width="34" height="9.8" rx="2.4" fill="${INK}"/>` + engraved(122.8, 'N° 001', 6.8, GOLD, 'font-family="Georgia,serif" letter-spacing=".2"') }
  },
}

/** Socle dessiné ; un id inconnu (ou le coussin, qui est une pièce) retombe sur le bois. */
export function pawnBase(id: string, pen: Pen, wins: number): PawnBase {
  return (Object.prototype.hasOwnProperty.call(BASES, id) ? BASES[id] : BASES.bois)(pen, wins)
}

export const CODED_BASES = Object.keys(BASES)
