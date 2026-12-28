import { DARTS, DART_FLIGHT_MS, DART_GAP_MS, PAWN_HALF, dartsThrown, wheelTurn } from '@/lib/rafale/mini/cible'
import { mix } from '@/lib/rafale/mini/kit'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, easeIn, flat, group, halo, inked, line, linear, pick, place, ring } from '../svg'

const X = 180
const Y = 190
const RIM = 112
/** La ventouse prête à partir : son caoutchouc, tourné vers la roue. */
const READY = 412
const RAY = Math.PI / 180

const onRim = (deg: number, r: number) => `${(r * Math.sin(deg * RAY)).toFixed(1)} ${(-r * Math.cos(deg * RAY)).toFixed(1)}`
const sector = (from: number, to: number, r: number) => `M0 0L${onRim(from, r)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${onRim(to, r)}Z`

const CUP = 'M-13 1C-13-10-6-13 0-13S13-10 13 1C8-2-8-2-13 1Z'
const FINS = 'M0-34 11-43V-56L0-49-11-56V-43Z'
/** Une fléchette à ventouse. (0, 0) : son caoutchouc ; le reste part vers le haut. */
const dart =
  halo(FINS, 7) + halo(CUP, 7) + line('M0-10V-46', CREAM, 12) +
  line('M0-10V-46', INK, 8.5) +
  line('M0-10V-46', '#f3d9a6', 3.5) +
  inked(FINS, GOLD, 2.6) +
  inked(CUP, RED, 2.6) +
  line('M-7-6C-5-9-3-10-1-10', '#ff9d96', 2.4)

const wheel = (() => {
  const free = Array.from({ length: 10 }, (_, i) => {
    const step = (360 - 2 * PAWN_HALF) / 10
    return flat(sector(PAWN_HALF + i * step, PAWN_HALF + (i + 1) * step, RIM - 8), i % 2 ? '#fbe7c0' : '#f4c04a')
  }).join('')
  return (
    circle(RIM + 4, CREAM) +
    circle(RIM, '#8a4a26', ring(3.4)) +
    circle(RIM - 8, '#fbe7c0', ring(2.6)) +
    free +
    flat(sector(-PAWN_HALF, PAWN_HALF, RIM - 8), '#1f7f7c') +
    `<path d="M0 0L${onRim(-PAWN_HALF, RIM - 8)}M0 0L${onRim(PAWN_HALF, RIM - 8)}" stroke="${INK}" stroke-width="3"/>` +
    // Deux sangles, derrière le pion : elles dépassent sans le cacher.
    [[-44, 17], [-70, 30]]
      .map(([y, half]) => line(`M${-half} ${y}H${half}`, INK, 12) + line(`M${-half} ${y}H${half}`, '#a5613a', 7) + [-half, half].map((x) => at(x, y, circle(3, GOLD, ring(2)))).join(''))
      .join('')
  )
})()

const arch = (() => {
  const d = `M14 700V${Y}A166 166 0 0 1 346 ${Y}V700`
  const bulbs = Array.from({ length: 9 }, (_, i) => {
    const deg = -90 + i * 22.5
    return `<g class="bulb" data-odd="${i % 2}">${at(X + 166 * Math.sin(deg * RAY), Y - 166 * Math.cos(deg * RAY), circle(6.5, '#fff3b8', ring(2.4)))}</g>`
  })
  const posts = [256, 324, 392, 460].flatMap((y, i) => [14, 346].map((x) => `<g class="bulb" data-odd="${(i + 1) % 2}">${at(x, y, circle(6.5, '#fff3b8', ring(2.4)))}</g>`))
  return line(d, INK, 31) + line(d, RED, 24) + line(d, '#8d1a2c', 4, 'stroke-dasharray="1 15"') + bulbs.join('') + posts.join('')
})()

/** Cible vivante : le pion tourne sur sa roue, les ventouses se plantent tout autour. */
export const cible: MiniScene<'cible'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [14, 366],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = arch + line(`M${X} ${Y} 104 400M${X} ${Y} 256 400`, INK, 17) + line(`M${X} ${Y} 104 400M${X} ${Y} 256 400`, '#a5613a', 10.5)
    const bulbs = Array.from(arena.back.querySelectorAll<SVGElement>('.bulb'))
    scene.innerHTML = `<g class="wheel">${wheel}</g>`
    const disc = pick(scene, '.wheel')
    const pawn = arena.mine({ height: 104, y: 2, shadow: false }, disc)
    group(disc, circle(9, GOLD, ring(2.8)) + circle(3, INK))
    const rack = Array.from({ length: DARTS - 1 }, (_, i) => {
      const node = group(scene, dart)
      place(node, X + (i < 3 ? -130 + i * 27 : 49 + (i - 3) * 27), 470, 'scale(.8)')
      return node
    })
    const ready = group(scene, dart)
    const turn = (angle: number, size = 1) => place(disc, X, Y, `rotate(${angle.toFixed(2)}) scale(${size.toFixed(3)})`)
    // Elle vole vers la roue, le caoutchouc devant.
    const load = (y = READY) => place(ready, X, y, 'rotate(180)')
    turn(plan.from)
    load()

    return async () => {
      const throws: number[] = []
      const round = arena.countdown(plan.durationMs)
      let hitAt = -1e9
      let hurtAt = -1e9

      const land = (i: number) => {
        const { spot, fate } = dartsThrown(plan, throws)[i]
        if (fate === 'stuck') {
          hitAt = arena.time()
          arena.sound('knock')
          arena.buzz(14)
          group(disc, dart, pawn.node).setAttribute('transform', `rotate(${spot.toFixed(2)}) translate(0 ${-RIM + 1})`)
          return
        }
        if (fate === 'self') {
          hurtAt = arena.time()
          arena.sound('skip')
          arena.buzz([30, 30, 40])
          arena.shake(6)
          arena.float(X, Y + RIM + 8, arena.text('ouch'), '#ffd9d2')
        } else {
          arena.sound('crunch')
          arena.buzz([20, 20])
        }
        const lost = group(scene, dart)
        const way = i % 2 ? 1 : -1
        void arena
          .tween(
            460,
            (e, k) => {
              place(lost, X + way * 96 * k, mix(Y + RIM, 560, e) - 46 * Math.sin(Math.PI * k), `rotate(${(180 + way * 400 * k).toFixed(0)})`)
              lost.setAttribute('opacity', String(Math.min(1, 2.5 * (1 - k))))
            },
            easeIn
          )
          .then(() => lost.remove())
      }
      arena.press({
        down: (t) => {
          const at = Math.round(t)
          if (throws.length === DARTS || at > plan.durationMs || at - (throws[throws.length - 1] ?? -DART_GAP_MS) < DART_GAP_MS) return
          const i = throws.push(at) - 1
          arena.sound('whoosh')
          const flying = group(scene, dart, disc.nextSibling as Element | null)
          ready.setAttribute('opacity', '0')
          void arena
            .tween(DART_FLIGHT_MS - 12, (e) => place(flying, X, mix(READY, Y + RIM, e), 'rotate(180)'), linear)
            .then(() => flying.remove())
          arena.at(at + DART_FLIGHT_MS, () => {
            land(i)
            if (throws.length === DARTS) return round.finish()
            // La suivante vient du râtelier.
            rack.pop()?.remove()
            ready.setAttribute('opacity', '1')
            void arena.tween(60, (e) => load(READY + 40 * (1 - e)))
          })
        },
      })
      arena.loop((t) => {
        const since = t - hitAt
        turn(wheelTurn(plan, t), since < 130 ? 1 - 0.025 * Math.sin((Math.PI * since) / 130) : 1)
        const hurt = t - hurtAt
        pawn.tilt = hurt < 420 ? 9 * Math.sin(hurt / 26) * (1 - hurt / 420) : 0
        pawn.draw()
        const lit = Math.floor(t / 260) % 2
        bulbs.forEach((bulb) => bulb.setAttribute('opacity', arena.calm || Number(bulb.dataset.odd) === lit ? '1' : '.45'))
      })
      await round.over
      // Lancée au gong, elle arrive quand même.
      const last = throws[throws.length - 1]
      if (last !== undefined) await arena.until(last + DART_FLIGHT_MS + 1)

      const stopped = wheelTurn(plan, Math.max(0, arena.time()))
      return {
        measure: { id: 'cible', throws },
        async reveal(points) {
          ready.remove()
          pawn.tilt = 0
          pawn.draw()
          const upright = 360 * Math.round((stopped + Math.sign(plan.turn) * 60) / 360)
          await arena.tween(520, (e) => turn(mix(stopped, upright, e)))
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(X, Y - 60, [GOLD, '#fff2cf', PAPER], 28, 0.8)
        },
      }
    }
  },
}
