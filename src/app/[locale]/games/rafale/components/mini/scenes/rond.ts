import { clamp, mix } from '@/lib/rafale/mini/kit'
import { GLASS_RADIUS, LAP_CLOSED_DEG, rond as rules, rondCircle, rondTrace } from '@/lib/rafale/mini/rond'
import { glassFromAbove } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, at, group, pick, pickAll } from '../svg'

const X = 180
const Y = 240
/** Un doigt posé sur le verre ne plonge pas : le rond commence quand il s'en écarte. */
const TOO_CLOSE = 54
/** Reposé plus loin que ça du trait, c'est un nouveau rond, pas la suite de l'ancien. */
const NEW_START = 55
const TURN = 2 * Math.PI
/** Un rien de plus que la règle : elle relit le tracé arrondi. */
const CLOSED = ((LAP_CLOSED_DEG + 2) * Math.PI) / 180

/** Rond de verre : un tour de doigt autour du verre, et le rond le plus proche apparaît par-dessus. */
export const rond: MiniScene<'rond'> = {
  demo: 'circle',
  pad: 'none',
  align: 'middle',
  view: [110, 372],
  mount(arena, plan) {
    const { scene } = arena
    scene.innerHTML =
      `<path class="guide" d="M180 344A104 104 0 0 1 82 205" fill="none" stroke="${CREAM}" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 13" opacity=".7"/>` +
      `<path class="wet" fill="none" stroke="#1d0b03" stroke-width="17" stroke-linecap="round" stroke-linejoin="round" opacity=".4"/>` +
      `<path class="wet" fill="none" stroke="#ffe9c9" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".5" transform="translate(-3 -4)"/>` +
      at(X, Y, glassFromAbove)
    const guide = pick(scene, '.guide')
    const wet = pickAll(scene, '.wet')
    const pawn = arena.mine({ height: 88, x: X, y: 352 })

    return async () => {
      const points: [number, number][] = []
      let turned = 0
      let before: number | null = null
      let splash = false
      let held = false
      /** Au clavier, le pion tourne tout seul : Espace l'écarte du verre, relâcher l'en rapproche. */
      let auto: { radius: number; angle: number; away: boolean } | null = null
      const round = arena.countdown(plan.durationMs)

      const walk = (x: number, y: number) => {
        const dx = x - X
        const dy = y - Y
        const reach = Math.hypot(dx, dy)
        if (points.length === 0 && reach < TOO_CLOSE) return
        if (reach < GLASS_RADIUS) {
          splash = true
          return round.finish()
        }
        const angle = Math.atan2(dy, dx)
        if (before === null) {
          guide.remove()
          arena.sound('swish')
        } else {
          let step = angle - before
          if (step > Math.PI) step -= TURN
          if (step < -Math.PI) step += TURN
          turned += step
        }
        before = angle
        const last = points[points.length - 1]
        if (!last || Math.hypot(dx - last[0], dy - last[1]) >= 1.5) points.push([dx, dy])
        pawn.tilt = clamp((x - pawn.x) * 1.2 + pawn.tilt * 0.7, -14, 14)
        pawn.moveTo(x, y)
        const d = points.map(([px, py], i) => `${i ? 'L' : 'M'}${(px + X).toFixed(1)} ${(py + Y).toFixed(1)}`).join('')
        for (const path of wet) path.setAttribute('d', d)
        if (Math.abs(turned) >= TURN) round.finish()
      }

      arena.listen({
        down: ({ x, y }) => {
          held = true
          const last = points[points.length - 1]
          if (last && Math.hypot(x - X - last[0], y - Y - last[1]) > NEW_START) {
            points.length = 0
            turned = 0
            before = null
          }
          walk(x, y)
        },
        move: ({ x, y }) => {
          if (held) walk(x, y)
        },
        up: () => {
          held = false
          if (Math.abs(turned) >= CLOSED) round.finish()
        },
        key: (key, down) => {
          if (key !== ' ') return
          auto ??= { radius: 104, angle: Math.PI / 2, away: down }
          auto.away = down
        },
      })
      arena.loop((_, dt) => {
        pawn.tilt *= Math.exp(-dt / 110)
        pawn.draw()
        if (!auto) return
        auto.angle += (TURN * dt) / 4_800
        auto.radius = clamp(auto.radius + ((auto.away ? 46 : -46) * dt) / 1_000, 60, 160)
        walk(X + auto.radius * Math.cos(auto.angle), Y + auto.radius * Math.sin(auto.angle))
      })
      await round.over

      const measure = { id: 'rond' as const, trace: rondTrace(points), splash }
      return {
        measure,
        async reveal() {
          guide.remove()
          const { word } = rules.word(plan, measure)
          if (word === 'splash') {
            arena.sound('splash')
            const { x, y } = pawn
            await arena.tween(260, (e) => {
              pawn.size = 1 - 0.45 * e
              pawn.lift = 60 * Math.sin(e * Math.PI)
              pawn.moveTo(mix(x, X, e), mix(y, Y + 22, e))
            })
            return arena.sparks(X, Y - 4, ['#e79a2c', '#fff2cf'], 24, 0.7)
          }
          if (word === 'none' || word === 'open') return
          const best = rondCircle(measure.trace)
          const top = Y + best.y - best.r
          const circle = (color: string, width: number, extra = '') =>
            `<path pathLength="100" d="M${X + best.x} ${top}A${best.r} ${best.r} 0 1 1 ${X + best.x - 0.1} ${top}Z" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="100" ${extra}/>`
          const drawn = pickAll(group(scene, circle(INK, 7.5, 'opacity=".55"') + circle(GOLD, 4), pawn.node), 'path')
          arena.sound('bell')
          await arena.tween(480, (e) => drawn.forEach((path) => path.setAttribute('stroke-dashoffset', String(100 - 100 * e))))
        },
      }
    }
  },
}
