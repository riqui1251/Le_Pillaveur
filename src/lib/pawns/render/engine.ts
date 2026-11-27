import { sampleProfile, type Profile, type Pt } from './geometry'

/**
 * Moteur de dessin 2D des pions : conversion des unités de pion en
 * coordonnées SVG (viewBox "0 -12 100 142"), primitives, finitions, socles,
 * coiffes, accessoires et assemblage du corps.
 */

const S = 78
const X0 = 50
const Y0 = 116
export const INK = '#1d1914'

export const X = (x: number): number => +(X0 + x * S).toFixed(2)
export const Y = (y: number): number => +(Y0 - y * S).toFixed(2)
export const L2 = (v: number): number => +(v * S).toFixed(2)

const hex = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a: string, b: string, t: number): string =>
  '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')

export type Stop = string | readonly [string, number]

export const stop = (c: Stop, o: number): string =>
  typeof c === 'string'
    ? `<stop offset="${o.toFixed(3)}" stop-color="${c}"/>`
    : `<stop offset="${o.toFixed(3)}" stop-color="${c[0]}" stop-opacity="${c[1]}"/>`
const stops = (st: readonly Stop[]): string => st.map((c, i) => stop(c, i / (st.length - 1))).join('')
export const lgrad = (id: string, st: readonly Stop[], a = 'x1="0" x2="1" y1="0" y2="0"'): string =>
  `<linearGradient id="${id}" ${a}>${stops(st)}</linearGradient>`
export const rgrad = (id: string, st: readonly Stop[], a = 'cx=".36" cy=".3" r=".82"'): string =>
  `<radialGradient id="${id}" ${a}>${stops(st)}</radialGradient>`
const P = (pts: readonly Pt[]): string => 'M' + pts.map(([x, y]) => `${(+x).toFixed(2)},${(+y).toFixed(2)}`).join('L') + 'Z'
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))

/** Entrée propre d'une table (jamais héritée : « constructor » n'est pas une coiffe). */
export const own = <T>(rec: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : undefined

/* ---------- Chemins en unités de pion ---------- */

const isPoints = (src: Profile | readonly Pt[]): src is readonly Pt[] => src.length > 0 && typeof src[0][0] === 'number'

/** Pièce tournée : le profil (ou ses points) reflété autour de l'axe x = 0. */
export function lath(src: Profile | readonly Pt[]): string {
  const pts = isPoints(src) ? src : sampleProfile(src, 8)
  const right = pts.map(([r, y]): Pt => [X(r), Y(y)])
  const left = pts.slice().reverse().map(([r, y]): Pt => [X(-r), Y(y)])
  return P(right.concat(left))
}

export function pth(cmds: Profile, sx = 1, sy = 1, ox = 0, oy = 0, close = true): string {
  const x = (v: number): number => X(v * sx + ox)
  const y = (v: number): number => Y(v * sy + oy)
  return cmds.map((c) => {
    switch (c[0]) {
      case 'M':
      case 'L':
        return `${c[0]}${x(c[1])},${y(c[2])}`
      case 'Q':
        return `Q${x(c[1])},${y(c[2])} ${x(c[3])},${y(c[4])}`
      case 'C':
        return `C${x(c[1])},${y(c[2])} ${x(c[3])},${y(c[4])} ${x(c[5])},${y(c[6])}`
      default:
        return ''
    }
  }).join('') + (close ? 'Z' : '')
}

export const ell = (cx: number, cy: number, rx: number, ry: number): string => {
  const a = X(cx - rx), b = X(cx + rx), y = Y(cy), r1 = L2(rx), r2 = L2(ry)
  return `M${a},${y}A${r1},${r2} 0 1 0 ${b},${y}A${r1},${r2} 0 1 0 ${a},${y}Z`
}

export function rr(x0: number, y0: number, x1: number, y1: number, r: number): string {
  const a = X(x0), b = X(x1), t = Y(y1), d = Y(y0), k = L2(r)
  return `M${a + k},${t}H${b - k}Q${b},${t} ${b},${t + k}V${d - k}Q${b},${d} ${b - k},${d}H${a + k}Q${a},${d} ${a},${d - k}V${t + k}Q${a},${t} ${a + k},${t}Z`
}

export function cyl(cx: number, rx: number, y0: number, y1: number, k = .27): string {
  const a = X(cx - rx), b = X(cx + rx), ry = L2(rx * k), r1 = L2(rx), t = Y(y1), d = Y(y0)
  return `M${a},${t}L${a},${d}A${r1},${ry} 0 0 0 ${b},${d}L${b},${t}A${r1},${ry} 0 0 1 ${a},${t}Z`
}

export const poly = (pts: readonly Pt[]): string => P(pts.map(([x, y]): Pt => [X(x), Y(y)]))

export const shape = (d: string, fill: string, sw = 1.3, extra = ''): string =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"${extra}/>`

export const line = (d: string, col = INK, sw = 1.2, extra = ''): string =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`

export const dot = (x: number, y: number, r: number, fill: string, sw = .8): string =>
  `<circle cx="${X(x)}" cy="${Y(y)}" r="${L2(r)}" fill="${fill}"${sw ? ` stroke="${INK}" stroke-width="${sw}"` : ''}/>`

export type TextOpts = { font?: string; w?: number; ls?: number; op?: number }

export const txt = (x: number, y: number, s: string, size: number, fill: string, o: TextOpts = {}): string =>
  `<text x="${X(x)}" y="${Y(y)}" text-anchor="middle" font-family="${o.font || 'Georgia, \'Times New Roman\', serif'}" font-weight="${o.w || 800}" font-size="${L2(size)}" fill="${fill}"${o.ls ? ` letter-spacing="${o.ls}"` : ''}${o.op ? ` opacity="${o.op}"` : ''}>${s}</text>`

export const shine = (x: number, y: number, rx: number, ry: number, rot = -30, op = .55): string =>
  `<ellipse cx="${X(x)}" cy="${Y(y)}" rx="${L2(rx)}" ry="${L2(ry)}" fill="#fff" opacity="${op}" transform="rotate(${rot} ${X(x)} ${Y(y)})"/>`

export const streak = (x0: number, y0: number, x1: number, y1: number, w = 2, op = .55): string =>
  line(`M${X(x0)},${Y(y0)}L${X(x1)},${Y(y1)}`, '#fff', w, ` opacity="${op}"`)

/* ---------- Finitions ---------- */

/** Teinte de base de chaque finition ; `dark` = texte et détails clairs par-dessus. */
export const FINISH_COLORS: Readonly<Record<string, { c: string; dark?: boolean }>> = {
  ivoire: { c: '#EFE4C8' },
  encre: { c: '#2B2620', dark: true },
  rouge: { c: '#B3382E', dark: true },
  bleu: { c: '#2F5BA8', dark: true },
  vert: { c: '#3E9E6A', dark: true },
  ambre: { c: '#D9A441' },
  rose: { c: '#E37FA0' },
  violet: { c: '#7A55B0', dark: true },
  bois: { c: '#9A6638', dark: true },
  argent: { c: '#D5DAE0' },
  cuivre: { c: '#C9784A' },
  nacre: { c: '#F1E6EE' },
  neon: { c: '#FF4FD8', dark: true },
  verre: { c: '#9CC3CC' },
  marbre: { c: '#ECE8E1' },
  or: { c: '#E2B149' },
  velours: { c: '#7A1A2E', dark: true },
  holo: { c: '#C9B6FF' },
  feutre: { c: '#1F6B4A', dark: true },
  maison: { c: '#E2B149' },
}

export const isDarkFinish = (fid: string): boolean => FINISH_COLORS[fid]?.dark === true

type PatternKind = 'wood' | 'marble' | 'felt' | 'suits'
type Material = { st: readonly Stop[]; hd: readonly Stop[]; over?: PatternKind }

const MATERIALS: Readonly<Record<string, Material>> = {
  argent: { st: ['#596068', '#c9cfd6', '#f7f9fb', '#9ea6ae', '#e6eaee', '#4b5158'], hd: ['#ffffff', '#c9cfd6', '#5d646c'] },
  cuivre: { st: ['#4f2512', '#b4653a', '#f2b48c', '#a4572d', '#e8a074', '#43200f'], hd: ['#ffd9bf', '#c27245', '#4f2512'] },
  or: { st: ['#6a4710', '#c4912f', '#fbe39a', '#d6a43f', '#fff0b6', '#7d5716'], hd: ['#fff6cf', '#e0b04b', '#6a4710'] },
  maison: { st: ['#6a4710', '#c4912f', '#fbe39a', '#d6a43f', '#fff0b6', '#7d5716'], hd: ['#fff6cf', '#e0b04b', '#6a4710'], over: 'suits' },
  nacre: { st: ['#bfb0c9', '#f6ecf4', '#ffffff', '#e1ecf8', '#f6e4ee', '#b2a6c3'], hd: ['#ffffff', '#f1e4ef', '#b9adc8'] },
  velours: { st: ['#2b0610', '#6a1527', '#8c2339', '#6a1527', '#22040c'], hd: ['#a83a52', '#6e1729', '#2b0610'] },
  bois: { st: ['#4e3119', '#8f5d32', '#b7804e', '#8a5a30', '#46290f'], hd: ['#c99260', '#8f5d32', '#4e3119'], over: 'wood' },
  marbre: { st: ['#b4aea6', '#efebe5', '#ffffff', '#e5e0d9', '#a39e96'], hd: ['#ffffff', '#ece8e1', '#a9a49c'], over: 'marble' },
  feutre: { st: ['#0f3626', '#1d6646', '#2a7d57', '#1d6646', '#0c2f21'], hd: ['#3a9a6c', '#1f6b4a', '#0f3626'], over: 'felt' },
}

const PATTERNS: Readonly<Record<PatternKind, (id: string) => string>> = {
  wood: (id) => `<pattern id="${id}" width="9" height="46" patternUnits="userSpaceOnUse"><path d="M2.2 0Q4.4 11.5 2.2 23T2.2 46" stroke="#3c220d" stroke-width=".8" fill="none" opacity=".5"/><path d="M6.6 0Q8.4 13 6.4 26T6.6 46" stroke="#d29a62" stroke-width=".55" fill="none" opacity=".45"/></pattern>`,
  marble: (id) => `<pattern id="${id}" width="34" height="40" patternUnits="userSpaceOnUse"><path d="M-2 6C8 9 10 20 18 22S30 34 36 38" stroke="#8f8a82" stroke-width=".9" fill="none" opacity=".55"/><path d="M4 0C6 8 14 10 15 16" stroke="#b9b3aa" stroke-width=".6" fill="none" opacity=".6"/><path d="M22 2C24 10 30 12 34 18" stroke="#a49f97" stroke-width=".5" fill="none" opacity=".5"/></pattern>`,
  felt: (id) => `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.6" r=".55" fill="#7fd1a6" opacity=".25"/><circle cx="4.3" cy="4.2" r=".5" fill="#06261a" opacity=".35"/></pattern>`,
  suits: (id) => `<pattern id="${id}" width="13" height="13" patternUnits="userSpaceOnUse"><text x="1.5" y="6" font-size="5.5" fill="#7a5512" opacity=".45">♠</text><text x="7.6" y="12.3" font-size="5.5" fill="#7a5512" opacity=".45">♦</text></pattern>`,
}

const HOLO_STOPS: readonly Stop[] = ['#ff9ad5', '#ffe28a', '#9dffc8', '#8fd3ff', '#c9a2ff', '#ff9ad5']

export type Paint = {
  defs: string
  stroke: string
  sw: number
  glow: boolean
  over: boolean
  headLinear: boolean
  holo: boolean
  rm: boolean
  st: readonly Stop[]
}

/** Dégradés, motif et contour d'une finition ; `fid` doit être une finition connue. */
export function paint(fid: string, u: string, rm: boolean): Paint {
  const p: Paint = { defs: '', stroke: INK, sw: 1.6, glow: false, over: false, headLinear: false, holo: fid === 'holo', rm, st: [] }
  let st: readonly Stop[] = []
  let hd: readonly Stop[] = []
  const material: Material | undefined = MATERIALS[fid]
  if (material) {
    st = material.st
    hd = material.hd
  } else if (fid === 'verre') {
    st = [['#6aa5b5', .62], ['#cfeef6', .34], ['#ffffff', .62], ['#bfe3ec', .3], ['#5d97a8', .64]]
    hd = [['#ffffff', .78], ['#cfeef6', .38], ['#5d97a8', .62]]
    p.stroke = 'rgba(232,248,255,.95)'
    p.sw = 1.35
  } else if (fid === 'neon') {
    st = ['#12081c', '#26103a', '#341650', '#26103a', '#12081c']
    hd = ['#4a1f6e', '#26103a', '#12081c']
    p.stroke = '#ff6fe0'
    p.sw = 2.1
    p.glow = true
  } else if (fid !== 'holo') {
    const c = FINISH_COLORS[fid].c
    st = [mix(c, '#000000', .42), mix(c, '#000000', .1), mix(c, '#ffffff', .36), c, mix(c, '#000000', .18), mix(c, '#000000', .5)]
    hd = [mix(c, '#ffffff', .55), c, mix(c, '#000000', .45)]
  }
  p.st = st
  if (p.holo) {
    p.st = HOLO_STOPS
    p.defs += `<linearGradient id="${u}f" x1="0" x2="1" y1="0" y2=".4" spreadMethod="repeat">${stops(HOLO_STOPS)}${rm ? '' : '<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="1 0" dur="3.6s" repeatCount="indefinite"/>'}</linearGradient>`
    p.headLinear = true
  } else p.defs += lgrad(u + 'f', st) + rgrad(u + 'h', hd)
  if (p.glow) p.defs += `<filter id="${u}g" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
  if (material?.over) {
    p.over = true
    p.defs += PATTERNS[material.over](u + 'p')
  }
  return p
}

/* ---------- Socles ---------- */

export function socle(id: string, u: string, counter: number): { defs: string; svg: string } {
  const rx = 33, ry = 8, cx = 50
  let d = rgrad(u + 'sh', [['#000', .55], ['#000', 0]], 'cx=".5" cy=".5" r=".5"')
  const shadow = (t: number): string => `<ellipse cx="${cx}" cy="${Y0 + t + 2.5}" rx="41" ry="8.5" fill="url(#${u}sh)"/>`
  const band = (t: number): string => `M${cx - rx},${Y0}L${cx - rx},${Y0 + t}A${rx},${ry} 0 0 0 ${cx + rx},${Y0 + t}L${cx + rx},${Y0}A${rx},${ry} 0 0 1 ${cx - rx},${Y0}Z`
  const side = (t: number, f: string): string => `<path d="${band(t)}" fill="${f}" stroke="${INK}" stroke-width="1.2"/>`
  const top = (f: string, extra = ''): string => `<ellipse cx="${cx}" cy="${Y0}" rx="${rx}" ry="${ry}" fill="${f}" stroke="${INK}" stroke-width="1.2"/>${extra}`
  let s: string
  switch (id) {
    case 'sousbock':
      s = shadow(3) + side(3, '#d8cbb0') + top('#EFE4C8', `<ellipse cx="${cx}" cy="${Y0}" rx="27" ry="6.3" fill="none" stroke="#B3382E" stroke-width="1.7"/><ellipse cx="${cx}" cy="${Y0}" rx="23.5" ry="5.4" fill="none" stroke="#B3382E" stroke-width=".6"/>`)
      break
    case 'jeton': {
      let st = ''
      for (const a of [-1.25, -.75, -.25, .25, .75, 1.25]) {
        const x = cx + rx * Math.sin(a), w = 4.2 * Math.cos(a), dy = ry * Math.cos(a)
        st += `<rect x="${(x - w / 2).toFixed(2)}" y="${(Y0 + dy).toFixed(2)}" width="${w.toFixed(2)}" height="6" fill="#F3EAD3"/>`
      }
      s = shadow(6) + `<path d="${band(6)}" fill="#9f2f26"/>${st}<path d="${band(6)}" fill="none" stroke="${INK}" stroke-width="1.2"/>` + top('#B3382E', `<ellipse cx="${cx}" cy="${Y0}" rx="24" ry="5.7" fill="none" stroke="#F3EAD3" stroke-width="2" stroke-dasharray="4.5 3"/><ellipse cx="${cx}" cy="${Y0}" rx="15" ry="3.5" fill="#c4473c"/>`)
      break
    }
    case 'plateau':
      d += lgrad(u + 's1', ['#5d646c', '#e9edf0', '#9ea6ae', '#f7f9fb', '#596068']) + rgrad(u + 's2', ['#ffffff', '#c9cfd6', '#7d848c'])
      s = shadow(4) + side(4, `url(#${u}s1)`) + top(`url(#${u}s2)`, `<ellipse cx="${cx}" cy="${Y0 + .4}" rx="29" ry="6.6" fill="none" stroke="#5d646c" stroke-width="1"/>`)
      break
    case 'marbre':
      d += lgrad(u + 's1', ['#a39e96', '#ece8e1', '#ffffff', '#ddd8d0', '#9a958d']) + PATTERNS.marble(u + 'sm')
      s = shadow(9) + side(9, `url(#${u}s1)`) + `<path d="${band(9)}" fill="url(#${u}sm)"/>` + top('#f4f1ec', `<ellipse cx="${cx}" cy="${Y0}" rx="${rx}" ry="${ry}" fill="url(#${u}sm)"/>`)
      break
    case 'certifie':
      d += lgrad(u + 's1', ['#0e0d0b', '#2c2823', '#3a352f', '#24201b', '#0c0b09'])
      s = shadow(8) + side(8, `url(#${u}s1)`) + top('#2a2621', `<ellipse cx="${cx}" cy="${Y0}" rx="${rx - 1.6}" ry="${ry - .5}" fill="none" stroke="#D9A441" stroke-width="1.2"/>`) + `<rect x="${cx - 19}" y="${Y0 + 3.2}" width="38" height="8.2" rx="1.5" fill="#1b1916" stroke="#D9A441" stroke-width=".8"/><text x="${cx}" y="${Y0 + 9.1}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="5" letter-spacing=".35" fill="#EBC665">${counter} VICTOIRES</text>`
      break
    case 'coussin':
      d += rgrad(u + 's1', ['#b03c56', '#7a1a2e', '#3c0a16'])
      s = `<ellipse cx="${cx}" cy="${Y0 + 9}" rx="42" ry="8" fill="url(#${u}sh)"/><path d="M13,${Y0 + 1}C12,${Y0 - 8} 88,${Y0 - 8} 87,${Y0 + 1}C88,${Y0 + 11} 12,${Y0 + 11} 13,${Y0 + 1}Z" fill="url(#${u}s1)" stroke="${INK}" stroke-width="1.2"/><path d="M12,${Y0 + 1}l-3,6l3.4,1.2l1.6-6z M88,${Y0 + 1}l3,6l-3.4,1.2l-1.6-6z" fill="#E9C46A" stroke="${INK}" stroke-width=".7"/>`
      break
    case 'staff': {
      const oct: Pt[] = []
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + Math.PI / 8
        oct.push([cx + Math.cos(a) * rx, Y0 + Math.sin(a) * ry])
      }
      s = shadow(8) + side(8, '#1b1916') + `<path d="${P(oct)}" fill="#2b2722" stroke="${INK}" stroke-width="1.2"/><text x="${cx}" y="${Y0 + 7.4}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="5.2" letter-spacing="1.4" fill="#EBC665">STAFF</text>`
      break
    }
    case 'numerote':
      d += lgrad(u + 's1', ['#6a4710', '#c4912f', '#fbe39a', '#d6a43f', '#7d5716']) + rgrad(u + 's2', ['#fff6cf', '#e0b04b', '#8a6020'])
      s = shadow(9) + side(9, `url(#${u}s1)`) + top(`url(#${u}s2)`) + `<rect x="${cx - 13}" y="${Y0 + 3.6}" width="26" height="8" rx="1.4" fill="#24201A" stroke="#7a5512" stroke-width=".7"/><text x="${cx}" y="${Y0 + 9.5}" text-anchor="middle" font-family="Georgia, serif" font-weight="800" font-size="5.6" fill="#EBC665">N° 001</text>`
      break
    default:
      d += lgrad(u + 's1', ['#3f240f', '#7d5029', '#a06d3d', '#7a4d26', '#3a210c']) + rgrad(u + 's2', ['#c08a55', '#9b6838', '#7a4d26'])
      s = shadow(7) + side(7, `url(#${u}s1)`) + top(`url(#${u}s2)`, `<g fill="none" stroke="#5a3617" stroke-width=".6" opacity=".55"><ellipse cx="${cx}" cy="${Y0}" rx="24" ry="5.6"/><ellipse cx="${cx}" cy="${Y0}" rx="14" ry="3.3"/></g>`)
  }
  return { defs: d, svg: s }
}

/* ---------- Coiffes : repère local, base de la coiffe en 0,0, tête de demi-largeur 11,7 ---------- */

export const HATS: Readonly<Record<string, (u: string) => string>> = {
  pointu: (u) => `<g transform="rotate(-10)"><path d="M-10.5,1L0,-27L10.5,1Z" fill="url(#${u}hp)" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/><circle cx="0" cy="-28" r="3.8" fill="#E9C46A" stroke="${INK}" stroke-width="1.2"/></g>`,
  beret: () => `<g transform="rotate(-13) translate(1,0)"><ellipse cx="0" cy="-4.6" rx="14.6" ry="5.8" fill="#222a3d" stroke="${INK}" stroke-width="1.4"/><path d="M-12,-2.6Q0,1.6 12,-2.6" stroke="#0f1320" fill="none" stroke-width="1.4"/><ellipse cx="-4" cy="-7" rx="5" ry="1.6" fill="#fff" opacity=".12"/><rect x="-1" y="-12.6" width="2" height="3.4" rx="1" fill="#222a3d" stroke="${INK}" stroke-width="1"/></g>`,
  galette: () => `<path d="M-12.5,1L-12.5,-8L-8.3,-3.2L-4.2,-11.5L0,-3.8L4.2,-11.5L8.3,-3.2L12.5,-8L12.5,1Z" fill="#E8C25A" stroke="#7a5512" stroke-width="1.2" stroke-linejoin="round"/><path d="M-12.5,-2H12.5" stroke="#b8862f" stroke-width=".8"/><circle cx="-4.2" cy="-9" r="1.6" fill="#C0392B"/><circle cx="4.2" cy="-9" r="1.6" fill="#2F5BA8"/><circle cx="0" cy="-1" r="1.4" fill="#C0392B"/>`,
  sombrero: () => `<ellipse cx="0" cy="-1" rx="27" ry="5.8" fill="#D8B66A" stroke="${INK}" stroke-width="1.3"/><path d="M-10,-2C-11,-17 -6,-21 0,-21C6,-21 11,-17 10,-2Z" fill="#E2C27A" stroke="${INK}" stroke-width="1.3"/><path d="M-10.4,-6.6L10.4,-6.6L10.1,-3L-10.1,-3Z" fill="#B3382E"/><path d="M-9,-4.8h3m2,0h3m2,0h3m2,0h3" stroke="#3E9E6A" stroke-width="1.2"/>`,
  cornes: (u) => `<path d="M-6,-1C-9,-6 -12.5,-12 -9.5,-20C-7.2,-13 -3.5,-8.2 -1.2,-4Z" fill="url(#${u}hr)" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path d="M6,-1C9,-6 12.5,-12 9.5,-20C7.2,-13 3.5,-8.2 1.2,-4Z" fill="url(#${u}hr)" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`,
  aureole: (u) => `<g filter="url(#${u}hg)"><ellipse cx="0" cy="-11" rx="12.5" ry="3.6" fill="none" stroke="#FFE08A" stroke-width="2.7"/></g>`,
  couronne: (u) => `<path d="M-12,0L-12,-7L-13.4,-14.5L-7.2,-8.6L-4,-16.5L0,-8.6L4,-16.5L7.2,-8.6L13.4,-14.5L12,-7L12,0Z" fill="url(#${u}g2)" stroke="#6e4a12" stroke-width="1.2" stroke-linejoin="round"/>${[[-13.4, -15.3], [-4, -17.3], [4, -17.3], [13.4, -15.3]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="url(#${u}g2)" stroke="#6e4a12" stroke-width=".7"/>`).join('')}<circle cx="0" cy="-3.6" r="2.2" fill="#C0392B" stroke="#6e4a12" stroke-width=".6"/><circle cx="-7" cy="-3.6" r="1.5" fill="#2F5BA8"/><circle cx="7" cy="-3.6" r="1.5" fill="#1f9e5a"/>`,
  plumes: () => `<ellipse cx="-5.5" cy="-14" rx="3.4" ry="11.5" transform="rotate(-24 -5.5 -14)" fill="#F06BA8" stroke="${INK}" stroke-width="1"/><ellipse cx="5.5" cy="-14" rx="3.4" ry="11.5" transform="rotate(24 5.5 -14)" fill="#F06BA8" stroke="${INK}" stroke-width="1"/><ellipse cx="0" cy="-17" rx="3.8" ry="13.5" fill="#FBD3E5" stroke="${INK}" stroke-width="1"/><path d="M0,-29V-5" stroke="#d45b95" stroke-width=".7"/><rect x="-12.5" y="-4.2" width="25" height="4.4" rx="2.2" fill="#E9C46A" stroke="${INK}" stroke-width="1"/><circle cx="0" cy="-2" r="2.8" fill="#8E2B88" stroke="#E9C46A" stroke-width="1"/>`,
  visiere: () => `<path d="M-12.4,2.4Q0,-1.6 12.4,2.4L12.4,5Q0,1 -12.4,5Z" fill="#26231f" stroke="${INK}" stroke-width=".8"/><path d="M-12.6,4.4Q0,1.6 12.6,4.4L17.4,10.4Q0,6.8 -17.4,10.4Z" fill="#2eaa60" fill-opacity=".66" stroke="#0f4d2c" stroke-width="1.2" stroke-linejoin="round"/>`,
  melon: (u) => `<ellipse cx="0" cy="0" rx="17" ry="3.9" fill="#26221d" stroke="${INK}" stroke-width="1.2"/><path d="M-11,-.6C-11.5,-17.5 11.5,-17.5 11,-.6Z" fill="url(#${u}hm)" stroke="${INK}" stroke-width="1.2"/><path d="M-11,-4.4Q0,-2.4 11,-4.4L11,-1.2Q0,.8 -11,-1.2Z" fill="#5a4a3a"/>`,
  hautforme: () => `<ellipse cx="0" cy="0" rx="17" ry="4" fill="#161313" stroke="${INK}" stroke-width="1.2"/><path d="M-11,-1L-11.9,-29Q0,-31.6 11.9,-29L11,-1Z" fill="#1d1918" stroke="${INK}" stroke-width="1.2"/><ellipse cx="0" cy="-29.4" rx="11.9" ry="2.7" fill="#2c2626" stroke="${INK}" stroke-width="1"/><path d="M-11.2,-7.4L11.2,-7.4L11,-2.4L-11,-2.4Z" fill="#D9A441"/><path d="M-6,-27V-10" stroke="#fff" stroke-opacity=".12" stroke-width="2.4"/><g transform="translate(6.2,-10.5) rotate(15)"><rect x="-3.6" y="-5.2" width="7.2" height="10" rx="1" fill="#F3EAD3" stroke="${INK}" stroke-width=".8"/><text x="0" y="2.3" text-anchor="middle" font-size="6.4" fill="#24201A">♠</text></g>`,
}

export function hatDefs(id: string, u: string): string {
  if (id === 'pointu') return `<pattern id="${u}hp" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="7" height="7" fill="#B3382E"/><rect width="3.2" height="7" fill="#F3EAD3"/></pattern>`
  if (id === 'cornes') return lgrad(u + 'hr', ['#7d1414', '#d93a3a', '#a81e1e'])
  if (id === 'aureole') return `<filter id="${u}hg" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="1.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
  if (id === 'melon') return rgrad(u + 'hm', ['#5b5148', '#2c2722', '#141210'])
  return ''
}

/* ---------- Accessoires de visage : repère local, yeux à ±6 ; `one` = pion de profil, un seul œil ---------- */

const heartLens = (x: number): string =>
  `<path d="M${x},3.8C${x - 5.9},-.5 ${x - 4.7},-5.4 ${x - 1.7},-5C${x - .7},-4.9 ${x},-4 ${x},-3.2C${x},-4 ${x + .7},-4.9 ${x + 1.7},-5C${x + 4.7},-5.4 ${x + 5.9},-.5 ${x},3.8Z" fill="#ff5fa0" fill-opacity=".85" stroke="#6b1236" stroke-width="1.1"/>`

export const FACES: Readonly<Record<string, (one: boolean, u: string) => string>> = {
  lunettes: (one) => one
    ? `<circle cx="0" cy="0" r="4.7" fill="#fff" fill-opacity=".18" stroke="${INK}" stroke-width="1.5"/><path d="M4.7,-.5L15,-1.5" stroke="${INK}" stroke-width="1.3"/>`
    : `<g fill="#fff" fill-opacity=".18" stroke="${INK}" stroke-width="1.5"><circle cx="-6" cy="0" r="4.7"/><circle cx="6" cy="0" r="4.7"/></g><path d="M-1.4,-.6Q0,-2.2 1.4,-.6" stroke="${INK}" fill="none" stroke-width="1.3"/><path d="M-7.6,-2.2Q-6.4,-3.2 -5,-2.8" stroke="#fff" stroke-width=".9" fill="none" opacity=".8"/>`,
  soleil: (one) => one
    ? `<rect x="-5" y="-3.4" width="9.6" height="6.6" rx="2.8" fill="#121212" stroke="${INK}"/><path d="M4.6,-1L15,-2" stroke="${INK}" stroke-width="1.4"/>`
    : `<rect x="-11" y="-3.4" width="9.6" height="6.8" rx="2.9" fill="#121212" stroke="${INK}"/><rect x="1.4" y="-3.4" width="9.6" height="6.8" rx="2.9" fill="#121212" stroke="${INK}"/><path d="M-1.4,-1.5Q0,-2.4 1.4,-1.5" stroke="${INK}" fill="none" stroke-width="1.3"/><path d="M-9.4,-1.8L-6.2,-1.8M3,-1.8L6.2,-1.8" stroke="#fff" stroke-width=".9" opacity=".55"/>`,
  coeur: (one) => one
    ? heartLens(0) + `<path d="M5,-1L15,-2" stroke="#6b1236" stroke-width="1.2"/>`
    : heartLens(-6) + heartLens(6) + `<path d="M-1,-1.4Q0,-2.4 1,-1.4" stroke="#6b1236" fill="none" stroke-width="1.1"/>`,
  masque: (one, u) => one
    ? `<path d="M-7,-1C-6,-5 2,-6 6,-3C9,-1 9,3 6,4C2,5 -6,4 -7,-1ZM-3.4,-.6C-2,-2.8 1.8,-2.8 2.8,-.4C1.4,1.4 -2.2,1.2 -3.4,-.6Z" fill="url(#${u}g2)" fill-rule="evenodd" stroke="#5a2a6e" stroke-width="1"/><ellipse cx="9" cy="-7" rx="2" ry="6.4" transform="rotate(32 9 -7)" fill="#8E2B88"/>`
    : `<path d="M-14,-1C-13,-6 -7,-7 -3,-4C-1.5,-3 -.5,-3 0,-3.5C.5,-3 1.5,-3 3,-4C7,-7 13,-6 14,-1C13,4 8,6 4,4C2,3 1,2.5 0,3.6C-1,2.5 -2,3 -4,4C-8,6 -13,4 -14,-1ZM-9.6,-1C-8,-3.1 -4.6,-3.1 -3.6,-.8C-5,1.3 -8.3,1.1 -9.6,-1ZM9.6,-1C8,-3.1 4.6,-3.1 3.6,-.8C5,1.3 8.3,1.1 9.6,-1Z" fill="url(#${u}g2)" fill-rule="evenodd" stroke="#5a2a6e" stroke-width="1"/><ellipse cx="15.5" cy="-8" rx="2.2" ry="7" transform="rotate(32 15.5 -8)" fill="#8E2B88" stroke="${INK}" stroke-width=".6"/><circle cx="0" cy="-3" r="1.2" fill="#C0392B"/>`,
  videur: (one) => one
    ? `<path d="M-6,-3Q0,-4 7,-3L6.6,2.6Q0,4 -5.6,2.6Z" fill="#0f0f10" stroke="${INK}"/><path d="M7,0q3,2 1,4q-2,2 0,4q2,2 0,4q-2,2 0,5" stroke="#3a3a3a" fill="none" stroke-width="1.2"/>`
    : `<path d="M-13,-3Q0,-5 13,-3L12.5,2.8Q7,4.6 1,2.6Q0,2 -1,2.6Q-7,4.6 -12.5,2.8Z" fill="#0f0f10" stroke="${INK}"/><path d="M-10,-1.6L-5,-2M4,-2L9,-1.6" stroke="#fff" stroke-width=".9" opacity=".45"/><path d="M13,0q3,2 1,4q-2,2 0,4q2,2 0,4q-2,2 0,5" stroke="#3a3a3a" fill="none" stroke-width="1.2"/>`,
  monocle: (one) => `<circle cx="${one ? 0 : 6}" cy="0" r="5.3" fill="#fff" fill-opacity=".2" stroke="#C99634" stroke-width="1.7"/><path d="M${one ? 4.5 : 10.5},2.5C${one ? 9 : 14},8 ${one ? 8 : 13},14 ${one ? 4 : 9},20" stroke="#C99634" stroke-width=".9" stroke-dasharray="1.6 1" fill="none"/>`,
  moustache: (one) => one
    ? `<path d="M0,0C-3,-2 -7,-1.6 -9,1.5C-10.2,3.3 -11.8,2.8 -12.2,1C-11.4,4.4 -7.6,5.4 -4,4C-2,3.3 -.6,2 0,0Z" fill="#3b2516"/>`
    : `<g fill="#3b2516"><path d="M0,6.2C-2.5,4.6 -6.5,4.4 -9.5,6.8C-11.5,8.3 -13.2,7.6 -13.6,5.6C-12.4,8.2 -8.4,9.6 -4.6,8.8C-2.4,8.4 -.8,7.6 0,6.2Z"/><path d="M0,6.2C2.5,4.6 6.5,4.4 9.5,6.8C11.5,8.3 13.2,7.6 13.6,5.6C12.4,8.2 8.4,9.6 4.6,8.8C2.4,8.4 .8,7.6 0,6.2Z"/></g>`,
}

/* ---------- Points d'accroche des accessoires et coiffes, en unités de pion ---------- */

export type Anchors = {
  hat: { x?: number; y: number; w: number; rot?: number }
  face: { x?: number; y: number; w: number; profile?: boolean }
  nose?: { x: number; y: number }
  bow: { x?: number; y: number; s?: number }
  lei: { x?: number; y: number; w: number }
  med: { x?: number; y: number }
}

function bowTie(A: Anchors, finish: string): string {
  const b = A.bow, c = (finish === 'rouge' || finish === 'velours' || finish === 'rose') ? '#24201A' : '#B3382E'
  return `<g transform="translate(${X(b.x || 0)},${Y(b.y)}) scale(${b.s || 1})"><path d="M0,0L-9,-5Q-11,0 -9,5Z" fill="${c}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/><path d="M0,0L9,-5Q11,0 9,5Z" fill="${c}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/><rect x="-2.3" y="-2.7" width="4.6" height="5.4" rx="1.5" fill="${c}" stroke="${INK}" stroke-width="1.1"/></g>`
}

function lei(A: Anchors): string {
  const l = A.lei, cx = X(l.x || 0), cy = Y(l.y), w = L2(l.w), cols = ['#ff7aa8', '#ffd166', '#ffffff', '#ff9f5a']
  const m = Math.max(4, Math.min(9, Math.round((w * 2) / 6.5)))
  let s = ''
  for (let i = 0; i < m; i++) {
    const t = (i / (m - 1)) * 2 - 1, x = cx + t * w, y = cy + 2 + 5 * (1 - t * t)
    s += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="3.1" fill="${cols[i % 4]}" stroke="${INK}" stroke-width=".7"/><circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="1" fill="#E9C46A"/>`
  }
  return s
}

function medal(A: Anchors): string {
  const m = A.med
  return `<g transform="translate(${X(m.x || 0)},${Y(m.y)})"><rect x="-5.4" y="-6" width="3.6" height="6" fill="#2F5BA8"/><rect x="-1.8" y="-6" width="3.6" height="6" fill="#F3EAD3"/><rect x="1.8" y="-6" width="3.6" height="6" fill="#C0392B"/><rect x="-5.4" y="-6" width="10.8" height="6" fill="none" stroke="${INK}" stroke-width=".8"/><circle cx="0" cy="4.4" r="5.2" fill="#E9C46A" stroke="#6e4a12" stroke-width="1"/><text x="0" y="6.6" text-anchor="middle" font-size="5.6" fill="#7a5512">♠</text></g>`
}

/** Accessoire posé sur le pion ; chaîne vide pour `none` ou un id inconnu. */
export function accessory(acc: string, A: Anchors, finish: string, u: string): string {
  if (acc === 'noeud') return bowTie(A, finish)
  if (acc === 'lei') return lei(A)
  if (acc === 'medaille') return medal(A)
  if (acc === 'moustache' && A.nose) {
    return `<g transform="translate(${X(A.nose.x)},${Y(A.nose.y)}) scale(${clamp((A.face.w / .075) * 1.1, .55, 1.2).toFixed(3)})">${FACES.moustache(true, u)}</g>`
  }
  const face = own(FACES, acc)
  if (!face) return ''
  const f = A.face, k = clamp(f.w / .075, .6, 1.3)
  return `<g transform="translate(${X(f.x || 0)},${Y(f.y)}) scale(${k.toFixed(3)})">${face(!!f.profile, u)}</g>`
}

/** Coiffe posée sur le pion ; chaîne vide pour `none` ou un id inconnu. */
export function hat(id: string, A: Anchors, u: string): string {
  const draw = own(HATS, id)
  if (!draw) return ''
  const h = A.hat, k = clamp(h.w / .15, .55, 1.5)
  return `<g transform="translate(${X(h.x || 0)},${Y(h.y)}) scale(${k.toFixed(3)})${h.rot ? ` rotate(${h.rot})` : ''}">${draw(u)}</g>`
}

/* ---------- Corps ---------- */

/** Ce que dessine une silhouette ; les chaînes sont du SVG déjà en coordonnées du viewBox. */
export type ShapeDraw = {
  /** Chemins du corps, remplis par la finition. */
  parts?: readonly string[]
  /** Têtes rondes [x, y, r] en unités de pion. */
  circles?: readonly (readonly [number, number, number])[]
  /** Remplissage propre à une pièce de `parts` (même indice), à la place de la finition. */
  fills?: readonly (string | undefined)[]
  /** Détail dessiné juste après chaque pièce de `parts` quand `ordered`. */
  per?: readonly string[]
  /** Dessine chaque pièce avec son contour avant la suivante (piles). */
  ordered?: boolean
  /** Détails dans le corps, sous les contours. */
  inner?: string
  /** Derrière le corps. */
  behind?: string
  /** Devant le corps. */
  extras?: string
  defs?: string
  /** Silhouette fusionnée : un seul contour et un seul dégradé pour toutes les pièces. */
  merge?: boolean
  /** Étendue horizontale du dégradé fusionné, en unités de pion. */
  span?: readonly [number, number]
  top?: number
  bot?: number
}

/* Silhouette fusionnée : toutes les pièces partagent un contour extérieur et un dégradé posé
   sur le pion entier, si bien qu'aucun trait ni saut de teinte ne marque leurs raccords. */
function bodyMerged(sh: ShapeDraw, pt: Paint, u: string): string {
  const ds = sh.parts || [], cs = sh.circles || []
  const [xa, xb] = sh.span || [-.34, .34], top = sh.top || 1.05
  const shapes = ds.map((d) => `<path d="${d}"/>`).join('') + cs.map((c) => `<circle cx="${X(c[0])}" cy="${Y(c[1])}" r="${L2(c[2])}"/>`).join('')
  const BOX = 'x="-40" y="-40" width="180" height="200"', R = `<rect ${BOX}`
  const x1 = X(xa), x2 = X(xb), dx = +(x2 - x1).toFixed(2), dy = +(dx * .4).toFixed(2)
  const gstops = stops(pt.st)
  let defs = `<clipPath id="${u}cp">${shapes}</clipPath><mask id="${u}mo" maskUnits="userSpaceOnUse" ${BOX}>${R} fill="#fff"/><g fill="#000">${shapes}</g></mask>`
  defs += pt.holo
    ? `<linearGradient id="${u}fm" gradientUnits="userSpaceOnUse" x1="${x1}" y1="0" x2="${x2}" y2="${dy}" spreadMethod="repeat">${gstops}${pt.rm ? '' : `<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="${dx} ${dy}" dur="3.6s" repeatCount="indefinite"/>`}</linearGradient>`
    : `<linearGradient id="${u}fm" gradientUnits="userSpaceOnUse" x1="${x1}" y1="0" x2="${x2}" y2="0">${gstops}</linearGradient>`
  defs += `<linearGradient id="${u}vs" gradientUnits="userSpaceOnUse" x1="0" y1="${Y(top)}" x2="0" y2="${Y(sh.bot || 0)}">${stop(['#ffffff', .2], 0)}${stop(['#ffffff', 0], .38)}${stop(['#000000', 0], .62)}${stop(['#000000', .24], 1)}</linearGradient>`
  let s = `<defs>${defs}</defs>` + (sh.behind || '')
  const fill = `<g clip-path="url(#${u}cp)">${R} fill="url(#${u}fm)"/>` + (pt.over ? `${R} fill="url(#${u}p)"/>` : '') + `${R} fill="url(#${u}vs)"/>` + (sh.inner || '') + '</g>'
  const edge = `<g mask="url(#${u}mo)" fill="none" stroke-linejoin="round"><g stroke="#F3EAD3" stroke-opacity=".3" stroke-width="${(pt.sw * 2 + 2.2).toFixed(2)}">${shapes}</g><g stroke="${pt.stroke}" stroke-width="${(pt.sw * 2).toFixed(2)}">${shapes}</g></g>`
  s += `<g${pt.glow ? ` filter="url(#${u}g)"` : ''}>${fill}${edge}</g>`
  return s + (sh.extras || '')
}

export function body(sh: ShapeDraw, pt: Paint, u: string): string {
  if (sh.merge) return bodyMerged(sh, pt, u)
  const ds = sh.parts || [], cs = sh.circles || []
  const ownFill = (i: number): string | undefined => sh.fills?.[i]
  const fillOf = (i: number): string => ownFill(i) || `url(#${u}f)`
  const headFill = pt.headLinear ? `url(#${u}f)` : `url(#${u}h)`
  const C = (c: readonly [number, number, number]): [number, number, number] => [X(c[0]), Y(c[1]), L2(c[2])]
  let s = sh.behind || ''
  s += `<g fill="none" stroke="#F3EAD3" stroke-opacity=".3" stroke-width="3.6" stroke-linejoin="round">${ds.map((d) => `<path d="${d}"/>`).join('')}${cs.map((c) => { const [x, y, r] = C(c); return `<circle cx="${x}" cy="${y}" r="${r}"/>` }).join('')}</g>`
  const outline = (d: string): string => `<path d="${d}" fill="none" stroke="${pt.stroke}" stroke-width="${pt.sw}" stroke-linejoin="round"/>`
  let g = ''
  if (sh.ordered) {
    ds.forEach((d, i) => {
      g += `<path d="${d}" fill="${fillOf(i)}"/>` + (pt.over && !ownFill(i) ? `<path d="${d}" fill="url(#${u}p)"/>` : '') + (sh.per?.[i] || '') + outline(d)
    })
  } else {
    ds.forEach((d, i) => {
      g += `<path d="${d}" fill="${fillOf(i)}"/>` + (pt.over && !ownFill(i) ? `<path d="${d}" fill="url(#${u}p)"/>` : '')
    })
    for (const c of cs) {
      const [x, y, r] = C(c)
      g += `<circle cx="${x}" cy="${y}" r="${r}" fill="${headFill}"/>` + (pt.over ? `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${u}p)"/>` : '')
    }
    g += sh.inner || ''
    g += ds.map(outline).join('') + cs.map((c) => { const [x, y, r] = C(c); return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${pt.stroke}" stroke-width="${pt.sw}"/>` }).join('')
    for (const c of cs) {
      const [x, y, r] = C(c)
      g += `<ellipse cx="${(x - r * .36).toFixed(2)}" cy="${(y - r * .38).toFixed(2)}" rx="${(r * .26).toFixed(2)}" ry="${(r * .17).toFixed(2)}" fill="#fff" opacity=".55" transform="rotate(-30 ${(x - r * .36).toFixed(2)} ${(y - r * .38).toFixed(2)})"/>`
    }
  }
  s += `<g${pt.glow ? ` filter="url(#${u}g)"` : ''}>${g}</g>`
  return s + (sh.extras || '')
}

/** Dégradés communs, référencés par les silhouettes et le masque vénitien. */
export function sharedDefs(u: string): string {
  return lgrad(u + 'g2', ['#7d5716', '#d6a43f', '#fff0b6', '#c4912f', '#6a4710'])
    + lgrad(u + 'm', ['#6d747c', '#f7f9fb', '#a7aeb6', '#e9edf0', '#596068'])
    + lgrad(u + 'w', ['#c9c2b3', '#f6f1e6', '#ffffff', '#efe9db', '#bfb8a8'])
    + lgrad(u + 'gl', [['#bfe6f0', .5], ['#ffffff', .22], ['#ffffff', .5], ['#d7f0f6', .2], ['#9ccfdd', .55]])
    + lgrad(u + 'sk', ['#c9926e', '#f2c9a8', '#f8dcc4', '#e6b693', '#b98260'])
    + lgrad(u + 'wd', ['#4a2c13', '#8c5a30', '#b07a48', '#7a4d26', '#3f240f'])
    + lgrad(u + 'cr', ['#a8975f', '#efe4c8', '#fff8e6', '#e2d6b5', '#9c8c58'])
    + lgrad(u + 'mk', ['#1a1c20', '#3c4048', '#5a606a', '#2c3036', '#141518'])
}
