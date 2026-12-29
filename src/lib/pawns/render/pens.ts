import type { PawnDrawing, PawnStyle, PawnZone } from './art'
import type { BodyPaint } from './finishes'

/**
 * La main de chaque style : comment ses surfaces et son trait se peignent.
 * Tout est dessiné en vingtièmes d'unité, dans un groupe mis à l'échelle par
 * l'appelant.
 */

export type Pen = {
  defs: string
  /** Trait des socles, du dessous vers le dessus : [couleur, largeur en unités]. */
  lines: readonly (readonly [color: string, width: number])[]
  /** Liseré d'autocollant autour du pion : couleur et largeur du trait (0 = sans). */
  border: readonly [color: string, width: number]
  /** `body` : peinture du corps ; absente pour une pièce, qui a ses propres couleurs. */
  draw: (d: PawnDrawing, id: string, body?: BodyPaint) => string
}

export const INK = '#1a100b'
export const CREAM = '#fdeccb'
export const GOLD = '#fcbb28'
export const RED = '#bd2a3b'

const path = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`

/* ---------- Dessin animé : aplats francs, trait d'encre ---------- */

const CARTOON: Readonly<Record<string, string>> = { c: CREAM, w: '#ffffff', g: GOLD, r: RED, l: '#a9c93a', v: '#6d9a1c' }

function drawCartoon(d: PawnDrawing, _id: string, body?: BodyPaint): string {
  const ground = body ? body.fills.map((fill) => path(d.s, fill)).join('') : path(d.s, d.f ?? CREAM)
  const zones = d.a.map(([role, p]) => path(p, body && role === 'o' ? body.shade : CARTOON[role] ?? role)).join('')
  return `<g fill-rule="evenodd">${ground}${zones}${path(d.s + (d.t ?? ''), INK)}</g>`
}

/* ---------- Émail doré : cloisons d'or, émaux profonds ---------- */

const ENAMEL: Readonly<Record<string, string>> = { c: '#fbe1b2', r: '#a2061c', k: '#191715', w: '#ffffff' }

type Metal = { edge: string; shine: readonly string[]; base: readonly string[] }
const ENAMEL_GOLD: Metal = { edge: '#7a4c0e', shine: ['#fff6c9', '#ffd968', '#fff0a6', '#f0b93c'], base: ['#f0b63a', '#dc9b22', '#bd7d15'] }
const ENAMEL_NEON: Metal = { edge: '#4d0a52', shine: ['#ffe3f9', '#ff8ee6', '#ffd0f5', '#ff4fd8'], base: ['#ff7ce3', '#ff4fd8', '#c92aa8'] }

const metalDefs = (m: Metal) => {
  const ramp = (id: string, colors: readonly string[], at: readonly number[]) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${colors.map((c, i) => `<stop offset="${at[i]}" stop-color="${c}"/>`).join('')}</linearGradient>`
  return ramp('ms', m.shine, [0, 0.35, 0.55, 1]) + ramp('mb', m.base, [0, 0.5, 1])
}

const enamelDraw = (m: Metal) => (d: PawnDrawing, id: string, body?: BodyPaint) => {
  const e = d.e ?? 0
  const u = d.u ?? 1
  const use = (ref: string, attrs: string, width: number) => `<use xlink:href="#${ref}${id}" ${attrs} stroke-width="${width.toFixed(1)}"/>`
  const fill = ([role, p]: PawnZone) => (body && role === 'm' ? body.fills.map((f) => path(p, f)).join('') : path(p, ENAMEL[role] ?? role))
  return (
    `<defs><path id="s${id}" d="${d.s}"/><g id="z${id}">${d.a.map(([, p]) => `<path d="${p}"/>`).join('')}</g></defs>` +
    `<g fill-rule="evenodd" stroke-linejoin="round">` +
    (d.g ? path(d.g, 'rgba(176,222,240,.55)') : '') +
    use('s', `fill="${m.edge}" stroke="${m.edge}"`, 2 * e + 3.6 * u) +
    use('s', 'fill="url(#ms)" stroke="url(#mb)"', 2 * e - 1.4 * u) +
    use('z', 'fill="none" stroke="url(#mb)"', 13 * u) +
    use('z', `fill="none" stroke="${m.edge}"`, 4.6 * u) +
    d.a.map(fill).join('') +
    (d.x ?? []).map(fill).join('') +
    '</g>'
  )
}

/* ---------- Bois peint : trait brun, trois tons par couleur ---------- */

export const BROWN = '#46190c'
const WOOD: Readonly<Record<string, string>> = {
  c: '#fde4b3', co: '#e8c18b', cl: '#fef3dc',
  g: '#f1a726', gl: '#fecb58', go: '#d98a0e', gd: '#ad6806',
  r: '#c11928', ro: '#8d0916', rd: '#6d0409', rl: '#fba99b',
}
const WOOD_ON_PALE: Readonly<Record<string, string>> = { c: '#fff8ea', co: '#f3d9ae', cl: '#ffffff' }
const WOOD_ON_RED: Readonly<Record<string, string>> = { r: '#5c0c18', ro: '#45070f', rd: '#34050a', rl: '#b9525d' }

function drawWood(d: PawnDrawing, _id: string, body?: BodyPaint): string {
  const zone = ([role, p]: PawnZone) => {
    if (!body) return path(p, WOOD[role] ?? role)
    const tone = role === 'l' ? body.light : role === 'll' ? body.glint : role === 'o' ? body.shade : null
    if (role === 'm' || tone) {
      const ground = role === 'm' || tone?.startsWith('rgba') ? body.fills.map((fill) => path(p, fill)).join('') : ''
      return ground + (tone ? path(p, tone) : '')
    }
    const color = (body.pale && WOOD_ON_PALE[role]) || (body.red && WOOD_ON_RED[role]) || WOOD[role] || role
    const edge = body.pale && role === 'c' ? `<path d="${p}" fill="none" stroke="${BROWN}" stroke-width="40" stroke-linejoin="round"/>` : ''
    return edge + path(p, color)
  }
  return `<g fill-rule="evenodd">${path(d.s, BROWN)}${d.a.map(zone).join('')}${(d.x ?? []).map(zone).join('')}</g>`
}

/** La couleur claire d'un visage : celle de la surface qui le porte. */
export function skinOf(style: PawnStyle, role: string): string {
  return (style === 'dessin' ? CARTOON : style === 'email' ? ENAMEL : WOOD)[role] ?? role
}

export function penOf(style: PawnStyle, neon?: string): Pen {
  if (style === 'email') {
    const metal = neon ? ENAMEL_NEON : ENAMEL_GOLD
    return { defs: metalDefs(metal), lines: [[metal.edge, 3], ['url(#mb)', 2]], border: [neon ?? '', neon ? 3 : 0], draw: enamelDraw(metal) }
  }
  if (style === 'bois') return { defs: '', lines: [[BROWN, 2.7]], border: [neon ?? '', neon ? 4 : 0], draw: drawWood }
  return { defs: '', lines: [[INK, 2.4]], border: [neon ?? CREAM, 5], draw: drawCartoon }
}
