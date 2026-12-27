/**
 * Les couleurs de la maison (identité « Le bistrot ») : celles des affiches de
 * jeu, déclinées en nuances, et la règle qui garde tout lisible : une surface
 * pose elle-même l'encre de ce qu'elle porte.
 */
const COAL = '#1a100b'
const CARTON = '#fffaf0'
const CREAM = '#fdeccb'
const GOLD = '#fcbb28'
const RED = '#bd2c37'

const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const mix = (a, b, share) => {
  const [from, to] = [channels(a), channels(b)]
  return toHex(from.map((v, i) => v + (to[i] - v) * share))
}
const triplet = (hex) => channels(hex).join(' ')
const luminance = (hex) => {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Une teinte d'affiche en onze nuances : éclaircie au carton, assombrie à l'encre. */
const shades = (base) => ({
  50: mix(base, CARTON, 0.9),
  100: mix(base, CARTON, 0.8),
  200: mix(base, CARTON, 0.62),
  300: mix(base, CARTON, 0.4),
  400: mix(base, CARTON, 0.18),
  500: base,
  600: mix(base, COAL, 0.14),
  700: mix(base, COAL, 0.28),
  800: mix(base, COAL, 0.44),
  900: mix(base, COAL, 0.58),
  950: mix(base, COAL, 0.74),
})

const NEUTRAL = '#8d7865'
const BASES = {
  red: '#d2353f',
  rose: '#e0557a',
  pink: '#f283a4',
  fuchsia: '#c14bb0',
  purple: '#7b45c2',
  violet: '#6a39ad',
  indigo: '#4a43a8',
  blue: '#3f62dc',
  sky: '#6db9e6',
  cyan: '#4fb9d6',
  teal: '#157a80',
  emerald: '#1c8f63',
  green: '#5cab43',
  lime: '#a5c23f',
  yellow: '#fccb45',
  amber: GOLD,
  orange: '#f2752f',
  slate: NEUTRAL,
  gray: NEUTRAL,
  zinc: NEUTRAL,
  neutral: NEUTRAL,
  stone: NEUTRAL,
}
const hues = Object.fromEntries(Object.entries(BASES).map(([name, base]) => [name, shades(base)]))

/** Famille d'encre de chaque teinte : foncée sur le papier, claire sur le feutre (--t-*, globals.css). */
const INK_FAMILY = {
  red: 'red', rose: 'red',
  pink: 'violet', fuchsia: 'violet', purple: 'violet', violet: 'violet',
  indigo: 'blue', blue: 'blue', sky: 'blue', cyan: 'blue',
  teal: 'green', emerald: 'green', green: 'green', lime: 'green',
  yellow: 'amber', amber: 'amber', orange: 'amber',
  slate: 'soft', gray: 'soft', zinc: 'soft', neutral: 'soft', stone: 'soft',
}
/** 50 à 600 servent d'encre et suivent leur support ; au-delà, la nuance est voulue foncée. */
const inkShades = Object.fromEntries(
  Object.entries(INK_FAMILY).map(([hue, family]) => [
    hue,
    Object.fromEntries([50, 100, 200, 300, 400, 500, 600].map((s) => [s, `rgb(var(--t-${family}-rgb) / <alpha-value>)`])),
  ])
)

const DARK = { '--ink-rgb': triplet(CREAM), '--pop-rgb': triplet(GOLD), '--clair': '1' }
const LIGHT = { '--ink-rgb': triplet(COAL), '--pop-rgb': triplet(RED), '--clair': '0' }
/** Le papier et la feuille rendent l'encre du support courant, même posés sur une couleur. */
const BASE = { '--ink-rgb': 'var(--ink-base-rgb)', '--pop-rgb': 'var(--pop-base-rgb)', '--clair': 'var(--clair-base)' }
/** Un feutre est un support entier : ses encres de couleur passent au clair aussi. */
const FELT = {
  ...DARK,
  '--t-red-rgb': '255 176 166',
  '--t-green-rgb': '158 224 184',
  '--t-blue-rgb': '173 216 245',
  '--t-violet-rgb': '221 200 247',
  '--t-amber-rgb': triplet(GOLD),
  '--t-soft-rgb': '214 206 180',
}
const inkFor = (hex) => (contrast(hex, CREAM) >= contrast(hex, COAL) ? DARK : LIGHT)

const surfaces = {
  paper: BASE,
  sheet: BASE,
  carton: LIGHT,
  cream: LIGHT,
  gold: LIGHT,
  'gold-strong': LIGHT,
  'suit-red': DARK,
  'chip-blue': DARK,
  action: DARK,
  'action-strong': DARK,
  coal: FELT,
  felt: FELT,
  'felt-deep': FELT,
}
for (const [hue, scale] of Object.entries(hues)) {
  for (const [shade, hex] of Object.entries(scale)) surfaces[`${hue}-${shade}`] = inkFor(hex)
}

/** `.bg-suit-red`, `.bg-suit-red\/90`… : en dessous de 70 %, c'est une teinte, l'encre reste celle du support. */
const surfaceUtilities = Object.fromEntries(
  Object.entries(surfaces).flatMap(([name, vars]) => ['', '\\/70', '\\/75', '\\/80', '\\/90', '\\/95'].map((alpha) => [`.bg-${name}${alpha}`, vars]))
)
/* Le voile d'une fenêtre. */
for (const alpha of ['60', '70', '75', '80', '90']) surfaceUtilities[`.bg-coal\\/${alpha}`] = FELT

module.exports = { hues, inkShades, surfaceUtilities, contrast, BASES }
