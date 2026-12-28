import { mix } from '@/lib/rafale/mini/kit'
import { BRIDGE_MS, STRAW_FALL_MS, STRAW_SHORTEST_MS, strawLands, strawLength, strawLongestMs } from '@/lib/rafale/mini/pont'
import { pips } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, easeBoth, easeIn, flat, group, halo, inked, line, linear, pick, place, ring } from '../svg'

const DECK = 344
const SEA = 398
/** Où se tient à l'écran le bord du tonneau d'où l'on part. */
const EDGE = 84
const FIRST_WIDE = 74
const TICK_MS = 85
const TRACK = 58

/** Un tonneau qui flotte. (0, 0) : le milieu de son dessus. */
function barrel(wide: number): string {
  const h = wide / 2
  const body = `M${-h} 0C${-h - 7} 24 ${-h - 7} 62 ${-h} 86H${h}C${h + 7} 62 ${h + 7} 24 ${h} 0Z`
  const hoop = (y: number, out: number) => line(`M${-h - out} ${y}Q0 ${y + 9} ${h + out} ${y}`, INK, 10) + line(`M${-h - out} ${y}Q0 ${y + 9} ${h + out} ${y}`, '#8d97a3', 5)
  return (
    halo(body, 8) +
    inked(body, '#c07a3f', 3) +
    [-0.36, 0, 0.36].map((x) => line(`M${wide * x} 6C${wide * x * 1.16} 28 ${wide * x * 1.16} 58 ${wide * x} 82`, '#8a4f22', 2.4)).join('') +
    hoop(17, 3) +
    hoop(60, 4) +
    `<ellipse rx="${h}" ry="8" fill="#e3ab6b" ${ring(3)}/><ellipse cy="-1" rx="${h - 7}" ry="4" fill="none" stroke="#b87a3f" stroke-width="2"/>`
  )
}
const straw = (long: number) =>
  long < 1 ? '' : line(`M0 0V${-long}`, CREAM, 17) + `<path d="M0 0V${-long}" stroke="${INK}" stroke-width="13"/><path d="M0-1V${-long + 1}" stroke="${PAPER}" stroke-width="8"/><path d="M0-1V${-long + 1}" stroke="${RED}" stroke-width="8" stroke-dasharray="8 9"/>`

const waves = (y: number, tall: number, step: number, color: string, extra = '') =>
  flat(`M-660 ${y}${Array.from({ length: Math.ceil(1_680 / step) }, () => `q${step / 4} ${-tall} ${step / 2} 0t${step / 2} 0`).join('')}V1400H-660Z`, color, extra)
const cloud = 'M-40 8C-56 8-56-14-38-14C-36-32-8-34-3-18C8-30 32-22 28-6C44-8 46 8 34 8Z'
const seaside =
  at(298, 142, circle(34, '#ffd75e', ring(3)) + circle(22, '#ffe99a')) +
  at(74, 150, `<g transform="scale(.9)">${flat(cloud, PAPER, ring(3))}</g>`) +
  at(214, 214, `<g transform="scale(.62)">${flat(cloud, PAPER, ring(4))}</g>`) +
  at(-190, 120, flat(cloud, PAPER, ring(3))) +
  at(560, 140, flat(cloud, PAPER, ring(3))) +
  `<path d="M-600 330C-420 268-300 300-200 322S20 286 130 320S380 282 520 316S800 276 960 326V420H-600Z" fill="#6fbf7a" ${ring(3)}/>` +
  `<rect x="-600" y="330" width="1560" height="900" fill="#58b7cf" ${ring(3)}/>` +
  [[-40, 350], [120, 358], [262, 346], [420, 356], [-240, 354]].map(([x, y]) => line(`M${x} ${y}h34M${x + 46} ${y}h12`, '#d6f3f7', 4, 'opacity=".8"')).join('')

/** Pont de paille : tenir pour allonger la paille, lâcher quand elle touche l'autre bord. */
export const pont: MiniScene<'pont'> = {
  demo: 'hold',
  pad: 'one',
  align: 'bottom',
  view: [38, 440],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = seaside
    scene.innerHTML =
      `<g class="world"></g><g class="sea">${waves(SEA, 9, 60, '#2f8fae', `opacity=".82" ${ring(3)}`)}${waves(SEA + 26, 7, 76, '#22789a', 'opacity=".8"')}</g>`
    const world = pick(scene, '.world')
    const sea = pick(scene, '.sea')
    // Le bord droit de chaque tonneau, compté depuis celui du départ.
    const rights = plan.spans.reduce<number[]>((all, [gap, wide]) => [...all, all[all.length - 1] + gap + wide], [0])
    const wides = [FIRST_WIDE, ...plan.spans.map(([, wide]) => wide)]
    const barrels = rights.map((right, i) => {
      const node = group(world, barrel(wides[i]))
      return { node, x: right - wides[i] / 2 }
    })
    const mark = pips(scene, plan.spans.length, 180, TRACK)
    const stand = (i: number) => rights[i] - Math.min(26, wides[i] / 2)
    const pawn = arena.mine({ height: 88, x: stand(0), y: DECK, shadow: false }, world)
    let camera = 0
    const look = (x: number) => {
      camera = x
      place(world, EDGE - x, 0)
    }
    look(0)
    const bob = (t: number) => barrels.forEach(({ node, x }, i) => place(node, x, DECK, arena.calm ? '' : `rotate(${(1.1 * Math.sin(t / 420 + i * 1.7)).toFixed(2)})`))
    bob(0)

    return async () => {
      const holds: number[] = []
      const round = arena.countdown(plan.durationMs)
      let grow: { at: number; node: SVGGElement; ticked: number } | null = null
      let held = false
      let crossing: Promise<void> | null = null

      const begin = (t: number) => {
        const node = group(world, '', pawn.node.nextSibling as Element | null)
        place(node, rights[holds.length], DECK - 3)
        grow = { at: t, node, ticked: 0 }
      }
      const traverse = async (i: number, ms: number, node: SVGGElement, released: number) => {
        const long = strawLength(plan, ms)
        const lands = strawLands(plan, i, ms)
        const lay = (angle: number) => place(node, rights[i], DECK - 3, `rotate(${angle.toFixed(1)})`)
        const from = pawn.x
        const walk = (to: number, time: number) =>
          arena.tween(
            time,
            (_, k) => {
              pawn.lift = 7 * Math.abs(Math.sin(k * 12))
              pawn.tilt = 7 * Math.sin(k * 12)
              pawn.moveTo(mix(from, to, k), DECK)
            },
            linear
          )
        const follow = async (wait: number, time: number) => {
          await arena.until(released + wait)
          await arena.tween(time, (e) => look(mix(rights[i], rights[i + 1], e)), easeBoth)
        }
        await arena.tween(STRAW_FALL_MS - 20, (e) => lay(90 * e), easeIn)
        arena.sound('thud')
        mark(i, lands === 0)
        if (lands === 0) {
          arena.buzz(14)
          arena.note(Math.min(3, i))
          void follow(250, 360)
          await walk(stand(i + 1), 330)
        } else {
          void follow(400, 220)
          await walk(rights[i] + long + (lands < 0 ? 4 : 16), 210)
          arena.buzz([30, 30, 40])
          if (lands < 0) void arena.tween(160, (e) => lay(90 + 66 * e), easeIn)
          await arena.tween(110, (_, k) => pawn.moveTo(pawn.x, DECK + 96 * k * k), linear)
          arena.sound('splash')
          arena.sparks(pawn.x - camera + EDGE, SEA, ['#d6f3f7', '#58b7cf', PAPER], 16, 0.7)
          arena.float(pawn.x - camera + EDGE, DECK - 104, arena.text('splash'), '#d6f3f7')
          // Repêché, déposé sur le tonneau d'en face.
          pawn.x = stand(i + 1)
          await arena.tween(80, (_, k) => {
            pawn.lift = 60 * (1 - k)
            pawn.moveTo(stand(i + 1), DECK)
          }, linear)
        }
        pawn.lift = 0
        pawn.tilt = 0
        pawn.draw()
        await arena.until(released + BRIDGE_MS)
        look(rights[i + 1])
        node.remove()
      }
      const drop = (t: number) => {
        if (!grow) return
        const { at: from, node } = grow
        grow = null
        // Arrondi en dessous : additionnés, les appuis ne dépassent jamais le temps écoulé.
        const ms = Math.min(strawLongestMs(plan), Math.floor(Math.min(t, plan.durationMs) - from))
        if (ms < STRAW_SHORTEST_MS) return node.remove()
        const i = holds.push(ms) - 1
        node.innerHTML = straw(strawLength(plan, ms))
        arena.sound('slide')
        crossing = traverse(i, ms, node, t).then(() => {
          crossing = null
          if (holds.length === plan.spans.length) round.finish()
          else if (held && arena.time() < plan.durationMs) begin(arena.time())
        })
      }
      arena.press({
        carry: true,
        down: (t) => {
          held = true
          if (!crossing && !grow && holds.length < plan.spans.length && t < plan.durationMs) begin(t)
        },
        up: (t) => {
          held = false
          drop(t)
        },
      })
      arena.loop((t) => {
        bob(t)
        if (!arena.calm) place(sea, 9 * Math.sin(t / 620), 3 * Math.sin(t / 480))
        const now = grow as { at: number; node: SVGGElement; ticked: number } | null
        if (!now) return
        const ms = Math.max(0, t - now.at)
        now.node.innerHTML = straw(strawLength(plan, ms))
        pawn.tall = 0.96 + 0.02 * Math.sin(t / 40)
        pawn.draw()
        if (Math.floor(ms / TICK_MS) > now.ticked) {
          now.ticked = Math.floor(ms / TICK_MS)
          arena.sound('tick')
        }
        if (ms >= strawLongestMs(plan)) drop(t)
      })
      await round.over
      drop(plan.durationMs)
      // Un pont lancé au gong va au bout.
      await (crossing as Promise<void> | null)

      return {
        measure: { id: 'pont', holds },
        async reveal(points) {
          pawn.tall = 1
          pawn.draw()
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(pawn.x - camera + EDGE, DECK - 60, [GOLD, '#fff2cf'], 26, 0.8)
          await arena.tween(
            460,
            (_, k) => {
              pawn.lift = 60 * Math.sin(Math.PI * k)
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
