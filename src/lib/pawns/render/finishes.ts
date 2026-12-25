import type { PawnStyle } from './art'

/**
 * Finitions : ce qui recolore le corps d'un pion. Les dégradés et les motifs
 * sont exprimés en vingtièmes d'unité, comme les chemins qu'ils remplissent.
 */

type Finish = {
  /** Teinte et ombre. */
  c: string
  o: string
  /** Reflets de métal : clair, moyen. */
  bands?: readonly [string, string]
  /** Dégradé pastel. */
  blend?: readonly string[]
  pattern?: keyof typeof PATTERNS
  holo?: boolean
  /** Contour lumineux. */
  neon?: string
  /** Bois peint : le corps est clair, les zones crème y perdent leur bord. */
  pale?: readonly [c: string, o: string]
  /** Bois peint : le corps est rouge, les accents rouges s'y perdent. */
  red?: boolean
}

const pattern = (size: string, body: string, turn = '') =>
  `<pattern id="p" ${size} patternUnits="userSpaceOnUse" patternTransform="scale(20)${turn}">${body}</pattern>`

const PATTERNS = {
  bois: pattern('width="15" height="34"', '<path d="M3 -2Q6.5 8 3 17T3 36M10.5 -2Q8 7 10.8 17T10.5 36" stroke="#8f5429" stroke-width="1.25" fill="none"/>'),
  marbre: pattern('width="36" height="40"', '<path d="M-2 8C8 10 11 21 19 23S31 34 38 48M-2 -32C8 -30 11 -19 19 -17S31 -6 38 8M8 -1C10 7 18 9 19 16" stroke="#b3a9a1" stroke-width="1.35" fill="none" stroke-linecap="round"/>'),
  velours: pattern(
    'width="9" height="9"',
    '<path d="M0 0H9M0 0V9" stroke="#b8385a" stroke-width="1.1"/><g fill="#fcbb28"><circle r="1.3"/><circle r="1.3" cx="9"/><circle r="1.3" cy="9"/><circle r="1.3" cx="9" cy="9"/></g>',
    ' rotate(45)'
  ),
  feutre: pattern('width="7" height="7"', '<circle cx="1.6" cy="1.8" r=".75" fill="#6fce9f"/><circle cx="5.2" cy="5.3" r=".75" fill="#0f4a30"/>'),
  maison: pattern(
    'width="17" height="17"',
    '<path transform="translate(4.6 4.6) scale(.42)" d="M0-8C3-4 7-2 7 2.4A3.6 3.6 0 0 1 1 5L2.4 9H-2.4L-1 5A3.6 3.6 0 0 1-7 2.4C-7-2-3-4 0-8Z" fill="#a8690c"/><path d="M13 9.4L16 13.1L13 16.8L10 13.1Z" fill="#a8690c"/>'
  ),
} as const

const GOLD_BANDS = ['#fff1b4', '#e09c1c'] as const

export const FINISHES: Readonly<Record<string, Finish>> = {
  ivoire: { c: '#f3dfb4', o: '#cfae78', pale: ['#ecd3a0', '#c9a469'] },
  encre: { c: '#4a464b', o: '#2b2729' },
  rouge: { c: '#c8323c', o: '#841a2a', red: true },
  bleu: { c: '#3350c4', o: '#1c2a78' },
  vert: { c: '#2f9e5b', o: '#18643a' },
  ambre: { c: '#f09a26', o: '#b05f12' },
  rose: { c: '#f583a8', o: '#c14d78' },
  violet: { c: '#8a52c4', o: '#54297f' },
  bois: { c: '#c98544', o: '#8a4f2a', pattern: 'bois' },
  argent: { c: '#c3ccd6', o: '#8592a0', bands: ['#eef3f7', '#a9b5c2'], pale: ['#b4c0cc', '#7b8897'] },
  cuivre: { c: '#dc8350', o: '#94482a', bands: ['#ffc49c', '#c0663a'] },
  nacre: { c: '#f4e6f1', o: '#c2abd2', blend: ['#ffffff', '#e2effc', '#fbe2ee', '#ece4fb', '#ffffff'], pale: ['#ecdcec', '#b9a0cb'] },
  neon: { c: '#33124f', o: '#1b0730', neon: '#ff4fd8' },
  verre: { c: '#bfe4e8', o: '#86bac6', bands: ['#ecfafb', '#a8d6dd'], pale: ['#b2dde3', '#7bb0bd'] },
  marbre: { c: '#f1ebe3', o: '#c6bcb2', pattern: 'marbre', pale: ['#e6ddd2', '#b9ada1'] },
  or: { c: '#f6bc36', o: '#b1740f', bands: GOLD_BANDS },
  velours: { c: '#8f1f3b', o: '#560e22', pattern: 'velours', red: true },
  holo: { c: '#c9b6ff', o: '#7a5fb0', holo: true },
  feutre: { c: '#1f7d52', o: '#114c31', pattern: 'feutre' },
  maison: { c: '#f6bc36', o: '#b1740f', bands: GOLD_BANDS, pattern: 'maison' },
}

const HOLO = ['#ff8fd0', '#ffd977', '#92f5bd', '#7fcbff', '#c39bff'] as const

const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16)
/** Mélange de deux couleurs #rrggbb : `part` de la seconde. */
export const mix = (a: string, b: string, part: number) =>
  '#' + [1, 3, 5].map((at) => Math.round(channel(a, at) * (1 - part) + channel(b, at) * part).toString(16).padStart(2, '0')).join('')

export type BodyPaint = {
  defs: string
  /** Remplissages du corps, du dessous vers le dessus. */
  fills: readonly string[]
  shade: string
  /** Bois peint : tons clairs du corps. */
  light: string
  glint: string
  pale: boolean
  red: boolean
  neon?: string
}

type Stops = readonly (readonly [at: number, color: string])[]

const gradient = (stops: Stops, vector: string, extra = '', inside = '') =>
  `<linearGradient id="f" gradientUnits="userSpaceOnUse" ${vector}${extra}>${stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('')}${inside}</linearGradient>`

const DIAGONAL = 'x1="120" y1="480" x2="1560" y2="1920"'

function bodyGradient(f: Finish, c: string, o: string, style: PawnStyle, still: boolean): string | null {
  if (f.holo) {
    const stops = HOLO.flatMap((color, i) => [[i / 5, color], [(i + 1) / 5, color]] as const)
    const slide = still ? '' : '<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="1040 760" dur="3.6s" repeatCount="indefinite"/>'
    return gradient(stops, 'x1="0" y1="0" x2="1040" y2="760"', ' spreadMethod="repeat"', slide)
  }
  if (f.bands) {
    const [light, mid] = f.bands
    if (style === 'email') return gradient([[0, c], [0.22, light], [0.36, c], [0.44, light], [0.56, c], [0.8, mid], [1, o]], DIAGONAL)
    return gradient(
      [[0, c], [0.2, c], [0.2, light], [0.33, light], [0.33, c], [0.39, c], [0.39, light], [0.43, light], [0.43, c], [0.68, c], [0.68, mid], [0.8, mid], [0.8, c], [1, c]],
      DIAGONAL
    )
  }
  if (f.blend) return gradient(f.blend.map((color, i, all) => [i / (all.length - 1), color] as const), DIAGONAL)
  if (style === 'email') return gradient([[0, mix(c, '#ffffff', 0.14)], [0.45, c], [1, mix(c, o, 0.75)]], DIAGONAL)
  return null
}

export function bodyPaint(id: string, style: PawnStyle, still: boolean): BodyPaint {
  const f = Object.prototype.hasOwnProperty.call(FINISHES, id) ? FINISHES[id] : FINISHES.ivoire
  const [c, o] = style === 'bois' && f.pale ? f.pale : [f.c, f.o]
  const defs = bodyGradient(f, c, o, style, still)
  const flat = !defs && !f.pattern
  const fills = [defs ? 'url(#f)' : c]
  if (f.pattern) fills.push('url(#p)')
  return {
    defs: (defs ?? '') + (f.pattern ? PATTERNS[f.pattern] : ''),
    fills,
    shade: flat || style === 'dessin' ? (f.holo ? 'rgba(38,14,70,.36)' : o) : 'rgba(40,14,8,.3)',
    light: flat ? mix(c, '#ffffff', 0.2) : 'rgba(255,255,255,.3)',
    glint: flat ? mix(c, '#ffffff', 0.55) : 'rgba(255,255,255,.62)',
    pale: f.pale !== undefined,
    red: f.red === true,
    neon: f.neon,
  }
}
