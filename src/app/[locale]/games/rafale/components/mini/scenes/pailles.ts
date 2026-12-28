import { clamp, mix } from '@/lib/rafale/mini/kit'
import { PAILLES_NEXT_MS, strawEnd, type PaillesKnot, type PaillesPick } from '@/lib/rafale/mini/pailles'
import { extrasFor } from '../cast'
import { cross, tick } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, easeBoth, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

/** Le haut des pailles, là où les pions sont assis, puis la hauteur de chaque étage. */
const TOP = 152
const FLOOR = 74
const GLASS_Y = 442
const TALL = 66
/** On touche un verre, ou juste au-dessus. */
const PICK_Y = 340

const columns = (count: number) => Array.from({ length: count }, (_, i) => 180 + (i - (count - 1) / 2) * (count === 3 ? 108 : count === 4 ? 84 : 69))

/** Le chemin d'une paille, de la bouche du pion au fond du verre. */
function path({ levels }: PaillesKnot, column: number): string {
  const xs = columns(levels[0].length)
  let at = column
  let d = `M${xs[at]} ${TOP - 8}V${TOP}`
  levels.forEach((level, i) => {
    const [from, to] = [xs[at], xs[level[at]]]
    const y = TOP + i * FLOOR
    d += `C${from} ${y + FLOOR * 0.62} ${to} ${y + FLOOR * 0.38} ${to} ${y + FLOOR}`
    at = level[at]
  })
  return `${d}V${GLASS_Y - 22}`
}
const straw = (d: string) => line(d, CREAM, 19) + line(d, INK, 14) + line(d, PAPER, 9) + line(d, RED, 9, 'stroke-dasharray="8 11" stroke-linecap="butt"')

const FLOW = 'pathLength="100" stroke-dasharray="0 200"'
/** La boisson monte du verre au pion, de 0 à 1. */
const fill = (sip: SVGElement, k: number) => Array.from(sip.children).forEach((node) => node.setAttribute('stroke-dasharray', `0 ${(100 - 100 * k).toFixed(1)} ${(100 * k).toFixed(1)} 200`))

const GLASS = 'M-24-60-19-5Q-18 0-13 0H13Q18 0 19-5L24-60Z'
/** Le verre au bout d'une paille, son pied en (0, 0). Le bord avant passe devant elle. */
const glassFront =
  flat('M-22.4-43-19-5Q-18 0-13 0H13Q18 0 19-5L22.4-43Z', '#ffc93c', 'opacity=".9"') +
  flat('M10-43H22.4L19-5Q18 0 13 0H4C10-14 12-30 10-43Z', '#e08a1e', 'opacity=".5"') +
  line('M-22-43H22', '#fff0b0', 4) +
  inked(GLASS, 'none', 3.2) +
  line('M-17-34-14-12', '#fff', 4, 'opacity=".9"')
const glassBack = halo(GLASS, 8) + flat(GLASS, '#e8f6f4', 'opacity=".9"')

const counter =
  `<rect x="-600" y="${GLASS_Y - 14}" width="1560" height="36" fill="${PAPER}" ${ring(3.4)}/>` +
  line(`M-600 ${GLASS_Y + 8}H960`, '#dccfb4', 5) +
  `<rect x="-600" y="${GLASS_Y + 22}" width="1560" height="900" fill="#e8615c" ${ring(3.4)}/>` +
  Array.from({ length: 27 }, (_, i) => `<rect x="${-588 + i * 58}" y="${GLASS_Y + 34}" width="34" height="900" rx="6" fill="#d14b4b"/>`).join('')

/** Pailles emmêlées : au bout de laquelle le pion boit-il ? */
export const pailles: MiniScene<'pailles'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [72, 462],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = counter
    const others = [...arena.companions, ...extrasFor([arena.look, ...arena.companions], 2)]
    const knots = plan.knots.map((knot, i) => {
      const xs = columns(knot.levels[0].length)
      const node = group(scene)
      const paths = xs.map((_, column) => path(knot, column))
      node.innerHTML =
        `<g class="heads"></g><g class="backs">${xs.map((x) => at(x, GLASS_Y, glassBack)).join('')}</g>${paths.map(straw).join('')}` +
        `<g class="sip" style="display:none">${[line(paths[knot.mine], INK, 18, FLOW), line(paths[knot.mine], GOLD, 11.5, FLOW)].join('')}</g>` +
        `<g class="fronts">${xs.map((x) => at(x, GLASS_Y, glassFront)).join('')}</g><g class="cursor" style="display:none">${circle(31, 'none', `stroke="${RED}" stroke-width="6"`)}</g><g class="marks"></g>`
      const heads = pick(node, '.heads')
      const crowd = xs.flatMap((x, column) => (column === knot.mine ? [] : [arena.pawn(others[(column + i) % others.length], { height: TALL - 6, x, y: TOP + 2, shadow: false }, heads)]))
      show(node, i === 0)
      return { knot, node, xs, crowd, end: strawEnd(knot, knot.mine), sip: pick(node, '.sip'), cursor: pick(node, '.cursor'), marks: pick(node, '.marks') }
    })
    const player = group(scene)
    const pawn = arena.mine({ height: TALL + 10, x: knots[0].xs[knots[0].knot.mine], y: TOP + 4, shadow: false }, player)
    const pointer = group(player, inked('M-12-20H12V-4H22L0 18-22-4H-12Z', GOLD, 3))
    pointer.setAttribute('class', 'mine')

    return async () => {
      const picks: PaillesPick[] = []
      const round = arena.countdown(plan.durationMs)
      let readyAt = 0
      let cursor = -1
      let cheerAt = -1e9
      let hurtAt = -1e9

      const choose = (glass: number, t: number) => {
        const i = picks.length
        const now = Math.round(t)
        if (i === knots.length || t < readyAt || now > plan.durationMs) return
        const { knot, node, xs, end, sip, marks } = knots[i]
        picks.push([now, glass])
        readyAt = now + PAILLES_NEXT_MS
        const good = glass === end
        group(marks, at(xs[glass], GLASS_Y - 78, good ? tick : cross))
        if (good) {
          cheerAt = t
          arena.sound('drink')
          arena.note(picks.filter(([, one], n) => one === knots[n].end).length)
          arena.buzz(16)
          arena.sparks(xs[glass], GLASS_Y - 40, [GOLD, '#fff2cf'], 14, 0.7)
        } else {
          hurtAt = t
          arena.sound('skip')
          arena.buzz([30, 30, 40])
        }
        // Sa vraie paille se remplit, du verre jusqu'à lui.
        show(sip, true)
        void arena.tween(330, (e) => fill(sip, e), easeBoth)
        if (picks.length === knots.length) return void arena.wait(360).then(round.finish)
        const next = knots[i + 1]
        arena.at(readyAt - 150, () => {
          cursor = -1
          show(next.node, true)
          const from = xs[knot.mine]
          void arena
            .tween(
              150,
              (e) => {
                place(node, -420 * e, 0)
                place(next.node, 420 * (1 - e), 0)
                pawn.x = mix(from, next.xs[next.knot.mine], e)
              },
              easeBoth
            )
            .then(() => node.remove())
        })
      }
      const light = () => {
        const { cursor: node, xs } = knots[Math.min(picks.length, knots.length - 1)]
        show(node, cursor >= 0)
        if (cursor >= 0) place(node, xs[cursor], GLASS_Y - 30, 'scale(1 1.25)')
      }
      arena.listen({
        down: ({ x, y }, t) => {
          if (y < PICK_Y || picks.length === knots.length) return
          const { xs } = knots[picks.length]
          choose(xs.reduce((a, one, i) => (Math.abs(one - x) < Math.abs(xs[a] - x) ? i : a), 0), t)
        },
        key: (key, down, t) => {
          if (!down || picks.length === knots.length || t < readyAt) return
          const count = knots[picks.length].xs.length
          if (key === 'ArrowLeft' || key === 'ArrowRight') {
            const way = key === 'ArrowLeft' ? -1 : 1
            cursor = cursor < 0 ? (way > 0 ? 0 : count - 1) : clamp(cursor + way, 0, count - 1)
            light()
          } else if (key === ' ') {
            if (cursor >= 0) choose(cursor, t)
          } else if (Number(key) >= 1 && Number(key) <= count) choose(Number(key) - 1, t)
        },
      })
      arena.loop((t) => {
        const cheer = t - cheerAt
        const hurt = t - hurtAt
        pawn.lift = cheer < 380 ? 24 * Math.sin((Math.PI * cheer) / 380) : 0
        pawn.tilt = hurt < 420 ? 9 * Math.sin(hurt / 28) * (1 - hurt / 420) : 0
        pawn.draw()
        place(pointer, pawn.x, TOP - TALL - 32 - (arena.calm ? 0 : 6 * Math.abs(Math.sin(t / 190))) - pawn.lift)
        const now = knots[Math.min(picks.length, knots.length - 1)]
        if (!arena.calm) now.crowd.forEach((one, i) => {
          one.tilt = 4 * Math.sin(t / 210 + i * 1.7)
          one.draw()
        })
      })
      await round.over

      return {
        measure: { id: 'pailles', picks },
        async reveal() {
          const { sip } = knots[Math.min(picks.length, knots.length - 1)]
          show(sip, true)
          fill(sip, 1)
          pawn.lift = 0
          pawn.tilt = 0
          pawn.draw()
          if (picks.length < knots.length || picks.some(([, glass], i) => glass !== knots[i].end)) return
          arena.sound('bell')
          arena.sparks(pawn.x, TOP - 40, [GOLD, '#fff2cf', RED], 26, 0.8)
          await arena.tween(
            460,
            (_, k) => {
              pawn.lift = 26 * Math.abs(Math.sin(2 * Math.PI * k))
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
