import { hand } from './drawings'
import { CREAM, GOLD, INK, PAPER, RED, at } from './svg'

export type MiniDemo = 'tap' | 'hold' | 'rhythm' | 'circle' | 'sweep' | 'pull' | 'choose' | 'sides' | 'order' | 'rub' | 'path' | 'gather' | 'slash' | 'swipe'

const MINE = 'var(--c)'
const each = (xs: readonly number[], draw: (x: number, i: number) => string) => xs.map(draw).join('')

/** La plaque où taper, en petit : son dessus en (0, 0), sa tranche marquée dessous. */
const plaque = (width: number, marks: readonly number[], face: string) => {
  const slab = (height: number) =>
    `<rect x="${-width / 2}" y="-13" width="${width}" height="${height}" rx="10" fill="${MINE}" stroke="${INK}" stroke-width="3"/>`
  return `${slab(34)}${each(marks, (x) => `<path d="M${x - 5} 14H${x + 5}V19.5H${x - 5}Z" fill="${CREAM}"/>`)}${slab(26)}${face}`
}
const button = at(
  66,
  55,
  plaque(80, [-22, 0, 22], `<rect x="-34.5" y="-8" width="69" height="16" rx="5" fill="none" stroke="${PAPER}" stroke-width="1.8" stroke-dasharray="4 3"/>`)
)
/** La flèche des deux plaques de « Tiens debout ». */
const arrow = (way: 1 | -1) =>
  `<path transform="scale(${0.34 * way} .34) translate(-30 -26)" d="M27 5 6 26l21 21V34h27V18H27Z" fill="${PAPER}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>`

const GROUNDS: Readonly<Record<MiniDemo, string>> = {
  tap: button,
  hold: `${button}<path class="rfm-demo-held" pathLength="100" d="M66 35H98a15 15 0 0 1 15 15V68a15 15 0 0 1-15 15H34a15 15 0 0 1-15-15V50a15 15 0 0 1 15-15H66" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round"/>`,
  rhythm: each([22, 44, 66, 110], (x) => `<circle class="rfm-demo-beat" cx="${x}" cy="66" r="6" fill="${MINE}" stroke="${INK}" stroke-width="2.6"/>`),
  circle: `<path class="rfm-demo-lap" pathLength="100" d="M66 56C101 56 101 12 66 12S31 56 66 56" fill="none" stroke="${MINE}" stroke-width="7" stroke-linecap="round"/><circle cx="66" cy="34" r="7.5" fill="#e79a2c" stroke="${INK}" stroke-width="2.6"/>`,
  sweep: `<path d="M22 56H110M30 47L20 56L30 65M102 47L112 56L102 65" fill="none" stroke="${MINE}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  pull: `<path class="rfm-demo-band" d="M36 24L66 54L96 24" fill="none" stroke="${RED}" stroke-width="6.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>${each([36, 96], (x) => `<circle cx="${x}" cy="24" r="6" fill="${GOLD}" stroke="${INK}" stroke-width="2.6"/>`)}`,
  choose: each([28, 66, 104], (x, i) => `<circle cx="${x}" cy="46" r="13" fill="${i === 1 ? MINE : '#1a100b'}" stroke="${INK}" stroke-width="2.8"/>`),
  sides: each([34, 98], (x, i) => at(x, 55, plaque(52, [-11, 11], arrow(i ? -1 : 1)))),
  order: each([22, 58, 104], (x, i) => `<circle class="rfm-demo-size" cx="${x}" cy="${56 - i * 6}" r="${8 + i * 6}" fill="${MINE}" stroke="${INK}" stroke-width="2.8"/>`),
  rub: `<path class="rfm-demo-stain" d="M36 50C34 34 52 26 66 32C82 24 100 36 96 50C100 66 80 72 66 66C52 74 34 66 36 50Z" fill="${RED}" stroke="${INK}" stroke-width="2.8"/>`,
  path: `${each([20, 92], (x) => `<circle cx="${x}" cy="54" r="8" fill="${RED}" stroke="${INK}" stroke-width="2.6"/>`)}${each([42, 114], (x) => `<circle cx="${x}" cy="28" r="8" fill="${RED}" stroke="${INK}" stroke-width="2.6"/>`)}<path class="rfm-demo-lap" pathLength="100" d="M56 78C56 58 78 56 78 40S72 18 72 8" fill="none" stroke="${MINE}" stroke-width="7" stroke-linecap="round"/>`,
  gather: `<path class="rfm-demo-lap" pathLength="100" d="M22 74C12 46 24 22 46 22S64 58 84 58 110 44 110 18" fill="none" stroke="${MINE}" stroke-width="7" stroke-linecap="round"/>${each([0, 1, 2], (i) => `<circle cx="${[46, 78, 110][i]}" cy="${[22, 57, 20][i]}" r="9" fill="${[GOLD, '#4fa04c', '#e8788a'][i]}" stroke="${INK}" stroke-width="2.8"/>`)}`,
  slash: `<g transform="rotate(-33 66 44)">${each([1, -1], (way) => `<g class="rfm-demo-half"><path transform="translate(66 44) scale(1 ${way})" d="M-24-1.5A24 24 0 0 1 24-1.5Z" fill="#f7932a" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/></g>`)}<path class="rfm-demo-cut" pathLength="100" d="M12 44H120" stroke="${MINE}" stroke-width="7" stroke-linecap="round"/></g>`,
  swipe: `${[[34, 62], [82, 62], [82, 22]].map(([x, y], i) => at(x, y, `<rect x="-14" y="-14" width="28" height="28" rx="6" fill="#1a100b" stroke="${INK}" stroke-width="2.8"/>${i ? `<rect class="rfm-demo-tile" data-turn="${i}" x="-14" y="-14" width="28" height="28" rx="6" fill="${GOLD}" stroke="${INK}" stroke-width="2.8"/>` : ''}`)).join('')}<path class="rfm-demo-swipe" pathLength="100" d="M34 62H82V22" fill="none" stroke="${MINE}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
}

/** Le geste du mini-jeu, montré par une main sur la carte de consigne. */
export function GestureDemo({ demo }: { demo: MiniDemo }) {
  return (
    <div className="rfm-demo" data-demo={demo} aria-hidden>
      <svg className="rfm-demo-ground" viewBox="0 0 132 84" dangerouslySetInnerHTML={{ __html: GROUNDS[demo] }} />
      <svg className="rfm-demo-hand" viewBox="-30 -14 84 104" dangerouslySetInnerHTML={{ __html: hand }} />
    </div>
  )
}
