/** Briques des scènes : du SVG écrit au trait des pions, encre brune, liseré crème et aplats. */

import { CREAM, INK } from '@/lib/pawns/render/pens'

export { CREAM, GOLD, INK, RED } from '@/lib/pawns/render/pens'
export const PAPER = '#fffaf0'

export const at = (x: number, y: number, body: string, extra = '') => `<g transform="translate(${x} ${y})" ${extra}>${body}</g>`
/** Un aplat sans trait. */
export const flat = (d: string, color: string, extra = '') => `<path d="${d}" fill="${color}" ${extra}/>`
/** Une forme cernée d'encre. */
export const inked = (d: string, color = 'none', width = 3, extra = '') =>
  `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`
/** Le liseré crème, glissé sous une forme cernée. */
export const halo = (d: string, width = 8.5) =>
  `<path d="${d}" fill="${CREAM}" stroke="${CREAM}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`
export const line = (d: string, color: string, width: number, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`

export const circle = (r: number, color: string, extra = '') => `<circle r="${r}" fill="${color}" ${extra}/>`
/** Le trait d'encre d'un cercle, d'un ovale ou d'un rectangle. */
export const ring = (width: number) => `stroke="${INK}" stroke-width="${width}"`

const ENTITIES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
/** Un texte traduit, avant d'entrer dans une chaîne de SVG. */
export const plain = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c])

export function group(parent: Element, html = '', before: Element | null = null): SVGGElement {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  g.innerHTML = html
  parent.insertBefore(g, before)
  return g
}

export const place = (node: Element, x: number, y: number, rest = '') =>
  node.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})${rest && ` ${rest}`}`)

export function pick(root: ParentNode, selector: string): SVGElement {
  const node = root.querySelector<SVGElement>(selector)
  if (!node) throw new Error(`La Rafale : « ${selector} » manque à la scène`)
  return node
}
export const pickAll = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll<SVGElement>(selector))

export const show = (node: SVGElement, on: boolean) => {
  node.style.display = on ? '' : 'none'
}
/** Range des personnages du fond vers l'avant ; ne touche à la scène que si l'ordre a changé. */
export function stack(parent: Element, all: readonly { node: Element; depth: number }[]) {
  const sorted = [...all].sort((a, b) => a.depth - b.depth)
  if (sorted.some(({ node }, i) => parent.children[i] !== node)) parent.append(...sorted.map(({ node }) => node))
}

export const linear = (k: number) => k
export const easeIn = (k: number) => k * k
export const easeOut = (k: number) => 1 - (1 - k) ** 3
export const easeBoth = (k: number) => k * k * (3 - 2 * k)
