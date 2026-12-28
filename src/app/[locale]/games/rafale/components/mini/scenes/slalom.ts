import { slalomAt, slalomPasses } from '@/lib/rafale/mini/slalom'
import { cross, tick } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, RED, at, easeOut, flat, group, inked, line, linear, pick, place, ring, show } from '../svg'

/** Il reste à cette hauteur : c'est la montagne qui remonte. */
const Y = 158
const TALL = 86
/** Les sapins reviennent toutes les tant d'unités. */
const LOOP = 264
const TRACE_MS = 1_350
const BLUE = '#2f6fd0'

const pine = (x: number, y: number, size: number) =>
  at(
    x,
    y,
    `<g transform="scale(${size})"><ellipse cx="4" cy="2" rx="34" ry="8" fill="#8fb4d0" opacity=".6"/><rect x="-6" y="-14" width="12" height="16" fill="#7a4a22" ${ring(2.8)}/>` +
      `${inked('M0-112 22-72H12L34-42H18L40-12H-40L-18-42H-34L-12-72H-22Z', '#2f7d54')}${flat('M0-112 22-72H12L34-42H18L40-12H12C16-40 10-80 0-112Z', '#1f5c3c', 'opacity=".7"')}` +
      `${flat('M0-112 13-88C6-84-5-84-13-88ZM-22-72H22L18-78C6-70-8-70-18-78ZM-34-42H34L28-50C10-38-12-38-28-50Z', '#fff')}</g>`
  )
const COLUMNS: readonly (readonly [number, number, number])[] = [[2, 40, 0.86], [358, 168, 0.9], [-74, 150, 1.15], [438, 30, 1.1], [-190, 60, 1.3], [556, 190, 1.3], [-330, 200, 1.4], [700, 90, 1.4]]
const woods = [0, 1, 2, 3, 4].flatMap((row) => COLUMNS.map(([x, y, size]) => ({ x, y: y + (row - 1) * LOOP, size }))).sort((a, b) => a.y - b.y)
/** Les bosses de la piste, et les congères de chaque côté. */
const slope =
  [0, 1, 2, 3, 4]
    .flatMap((row) => [[92, 20], [246, 78], [150, 142], [300, 196], [64, 226]].map(([x, y]) => line(`M${x - 13} ${y + (row - 1) * LOOP}Q${x} ${y - 9 + (row - 1) * LOOP} ${x + 13} ${y + (row - 1) * LOOP}`, '#bcd6ea', 4)))
    .join('') +
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    .map((i) => `<path d="M-600 ${(i - 2) * 132}H8Q26 ${(i - 2) * 132 + 66} 8 ${(i - 1) * 132}H-600ZM960 ${(i - 2) * 132}H352Q334 ${(i - 2) * 132 + 66} 352 ${(i - 1) * 132}H960Z" fill="#fff"/><path d="M8 ${(i - 2) * 132}Q26 ${(i - 2) * 132 + 66} 8 ${(i - 1) * 132}M352 ${(i - 2) * 132}Q334 ${(i - 2) * 132 + 66} 352 ${(i - 1) * 132}" fill="none" stroke="#a9c8e0" stroke-width="4"/>`)
    .join('')

/** Un fanion, le pied de son piquet en (0, 0). */
const flag = (color: string, way: 1 | -1) =>
  `<ellipse cx="2" rx="9" ry="3.4" fill="#8fb4d0"/>${line('M0 0V-52', CREAM, 9)}${line('M0 0V-52', INK, 5.5)}<g transform="scale(${way} 1)">${inked('M0-53C10-58 18-48 30-53V-31C18-26 10-36 0-31Z', color, 2.8)}</g>`
const SKIS = [-9, 9].map((y) => line(`M-27 ${y}H25Q33 ${y} 38 ${y - 5}`, INK, 9.5) + line(`M-27 ${y}H25Q33 ${y} 38 ${y - 5}`, GOLD, 4.5)).join('')
const START =
  [-1, 1].map((way) => line(`M${way * 128} 6V-74`, INK, 11) + line(`M${way * 128} 4V-74`, '#a5613a', 5.5)).join('') +
  `<rect x="-136" y="-92" width="272" height="32" rx="5" fill="${RED}" ${ring(3)}/>${line('M-118-76H118', CREAM, 6, 'stroke-dasharray="1 16"')}`
/** L'arrivée, peinte sur la neige. */
const FINISH = `<rect x="-160" y="-12" width="320" height="24" fill="${CREAM}" ${ring(3)}/>${Array.from({ length: 20 }, (_, i) => `<rect x="${-160 + i * 16}" y="${i % 2 ? 0 : -10.5}" width="16" height="10.5" fill="${INK}"/>`).join('')}`

/** Slalom : il file tout seul en travers de la pente, chaque toucher le fait virer. */
export const slalom: MiniScene<'slalom'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [58, 452],
  mount(arena, plan) {
    const { scene } = arena
    const { pace, side, half } = plan
    arena.back.innerHTML = `<g class="slope">${slope}</g>`
    scene.innerHTML =
      `<g class="end">${FINISH}</g><g class="trace">${line('', '#a9c8e0', 6)}${line('', '#a9c8e0', 6)}</g><g class="passed"></g><g class="start">${START}</g>` +
      `<g class="skis mine">${SKIS}</g><g class="rider"></g><g class="ahead"></g><g class="woods">${woods.map(({ x, y, size }) => pine(x, y, size)).join('')}</g>`
    const ground = pick(arena.back, '.slope')
    const trees = pick(scene, '.woods')
    const [start, end] = [pick(scene, '.start'), pick(scene, '.end')]
    const trace = Array.from(pick(scene, '.trace').children)
    const skis = pick(scene, '.skis')
    const passed = pick(scene, '.passed')
    const gates = plan.gates.map(({ atMs, x }, i) => {
      const color = i % 2 ? BLUE : RED
      const node = group(pick(scene, '.ahead'), `${line(`M${-half + 8} 0H${half - 8}`, color, 4, 'stroke-dasharray="2 10" opacity=".7"')}${at(-half, 0, flag(color, -1))}${at(half, 0, flag(color, 1))}<g class="mark"></g>`)
      return { atMs, x, node, mark: pick(node, '.mark'), judged: false }
    })
    const pawn = arena.mine({ height: TALL, x: 180, y: Y, shadow: false }, pick(scene, '.rider'))
    let lean: number = plan.way

    const draw = (t: number, turns: readonly number[]) => {
      const { x } = slalomAt(plan, turns, t)
      const down = pace * t
      const roll = `translate(0 ${(-(down % LOOP)).toFixed(1)})`
      ground.setAttribute('transform', roll)
      trees.setAttribute('transform', roll)
      show(start, down < 420)
      place(start, 180, Y - 6 - down)
      place(end, 180, Y + pace * (plan.durationMs - t))
      for (const { atMs, x: middle, node } of gates) {
        const y = Y + pace * (atMs - t)
        const near = y > -120 && y < 900
        show(node, near)
        if (near) place(node, middle, y)
      }
      place(skis, x, Y - 4, `rotate(${((Math.atan2(pace, lean * side) * 180) / Math.PI).toFixed(1)})`)
      pawn.tilt = 13 * lean
      pawn.moveTo(x, Y - 2)
      const points = Array.from({ length: 28 }, (_, i) => Math.max(0, t - (i * TRACE_MS) / 27)).map((then) => ({ x: slalomAt(plan, turns, then).x, y: Y - 4 - pace * (t - then) }))
      trace.forEach((path, i) => path.setAttribute('d', points.map((point, n) => `${n ? 'L' : 'M'}${(point.x + (i ? 8 : -8)).toFixed(1)} ${point.y.toFixed(1)}`).join('')))
    }
    draw(0, [])

    return async () => {
      const turns: number[] = []
      arena.countdown(plan.durationMs)
      const over = arena.until(plan.durationMs)
      let run = 0
      arena.press({
        down: (t) => {
          const now = Math.round(t)
          if (now > plan.durationMs || turns.length >= 80) return
          turns.push(now)
          arena.sound('swish')
          arena.buzz(8)
          arena.puff(slalomAt(plan, turns, now).x, Y, 5, '#ffffff', 0.7)
        },
      })
      arena.loop((t, dt) => {
        lean += (slalomAt(plan, turns, t).way - lean) * (1 - Math.exp(-dt / 38))
        draw(t, turns)
        gates.forEach((gate, i) => {
          if (gate.judged || t < gate.atMs) return
          gate.judged = true
          passed.append(gate.node)
          const good = slalomPasses(plan, turns, i)
          group(gate.mark, `<g transform="translate(0 -30)">${good ? tick : cross}</g>`)
          run = good ? run + 1 : 0
          if (good) {
            arena.note(Math.min(3, run - 1))
            arena.buzz(12)
            arena.sparks(gate.x, Y - 20, [GOLD, '#ffffff'], 8, 0.5)
          } else {
            arena.sound('skip')
            arena.buzz([30, 30, 40])
          }
        })
      })
      await over

      const { x } = slalomAt(plan, turns, plan.durationMs)
      return {
        measure: { id: 'slalom', turns },
        async reveal(points) {
          // Il freine de travers dans une gerbe de neige.
          arena.puff(x, Y, 14, '#ffffff', 1.1)
          const from = lean
          await arena.tween(260, (e) => {
            lean = from * (1 - e)
            place(skis, x, Y - 4, `rotate(${(90 - 90 * e).toFixed(1)})`)
            pawn.tilt = 13 * lean
            pawn.draw()
          }, easeOut)
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(x, Y - 50, [GOLD, '#ffffff', RED, BLUE], 28, 0.9)
          await arena.tween(
            480,
            (_, k) => {
              pawn.lift = 58 * Math.sin(Math.PI * k)
              pawn.tilt = 360 * k
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
