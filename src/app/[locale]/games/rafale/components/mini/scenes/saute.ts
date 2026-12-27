import { hurdleClear, hurdleCrossMs, jumpAltitude } from '@/lib/rafale/mini/saute'
import { hurdles, shelf } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, at, easeOut, group, linear, pick, pickAll, place, show } from '../svg'

const GROUND = 408
const PAWN_X = 84
const PANEL = 74
const DUST = '#1a100b'
/** Un toucher donné juste avant d'atterrir compte : le saut part au sol. */
const EARLY_MS = 110

/** Saute-bouchon : le pion court sur le comptoir, un toucher le fait sauter. */
export const saute: MiniScene<'saute'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [300, 420],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = [[22, 8], [148, 21], [274, 34]].map(([y, seed]) => `<g class="passing">${at(0, y, shelf(seed, 1_520))}</g>`).join('')
    scene.innerHTML =
      `<rect x="-600" y="${GROUND}" width="1560" height="700" fill="#8a4a26" stroke="${INK}" stroke-width="3"/>` +
      `<g class="panels">${Array.from({ length: 24 }, (_, i) => `<path d="M${-400 + i * PANEL} ${GROUND + 26}h52v60h-52Z" fill="#7a3f1e" stroke="#5d2d13" stroke-width="3"/>`).join('')}</g>` +
      `<rect x="-600" y="${GROUND - 1}" width="1560" height="15" fill="#dfe6e4" stroke="${INK}" stroke-width="3"/><path d="M-600 ${GROUND + 4}H960" stroke="#fff" stroke-width="3" opacity=".85"/><g class="hurdles"></g>`
    const passing = pickAll(arena.back, '.passing')
    const panels = pick(scene, '.panels')
    const track = pick(scene, '.hurdles')
    const pawn = arena.mine({ height: 98, x: PAWN_X, y: GROUND + 2 })

    return async () => {
      const jumps: number[] = []
      const round = arena.countdown(plan.durationMs)
      let flying = false
      let hitAt = -1e9
      const rolling = plan.hurdles.map((hurdle) => {
        const node = group(track, hurdles[hurdle.kind])
        show(node, false)
        return { ...hurdle, node, wheel: node.querySelector('.rolls'), judged: false, thrown: null as { at: number; x: number } | null, gone: false }
      })
      arena.press({
        down: (t) => {
          if (t > plan.durationMs) return
          const last = jumps[jumps.length - 1]
          if (last === undefined || t >= last + plan.jumpMs) jumps.push(Math.round(t))
          else if (t > last + plan.jumpMs - EARLY_MS && last + plan.jumpMs <= plan.durationMs) jumps.push(last + plan.jumpMs)
        },
      })

      arena.loop((t) => {
        const height = jumpAltitude(plan, jumps, t)
        if (height > 0 && !flying) {
          flying = true
          arena.sound('hop')
          arena.buzz(10)
          arena.puff(PAWN_X, GROUND, 5, DUST, 0.7)
        }
        if (height === 0 && flying) {
          flying = false
          arena.puff(PAWN_X, GROUND, 4, DUST, 0.6)
        }
        pawn.lift = height > 0 ? height : 5 * Math.abs(Math.sin(t / 82))
        pawn.tall = height > 0 ? 1.05 : 1
        pawn.tilt = t - hitAt < 420 ? 360 * easeOut((t - hitAt) / 420) : height > 0 ? -9 : 5 * Math.sin(t / 82)
        pawn.draw()
        if (!arena.calm) passing.forEach((row, i) => place(row, -t * plan.pace * (0.12 + 0.12 * i), 0))
        place(panels, -((t * plan.pace) % PANEL), 0)

        for (const hurdle of rolling) {
          const x = PAWN_X + (hurdle.atMs - t) * plan.pace
          if (hurdle.gone || x > 760) continue
          show(hurdle.node, true)
          if (hurdle.thrown) {
            const k = (t - hurdle.thrown.at) / 480
            place(hurdle.node, hurdle.thrown.x + 130 * k, GROUND - 130 * k * (1.7 - k * 1.4), `rotate(${240 * k})`)
            hurdle.gone = k > 1.3
          } else {
            place(hurdle.node, x, GROUND)
            hurdle.wheel?.setAttribute('transform', `rotate(${((x * 3.1) % 360).toFixed(0)})`)
            const around = hurdleCrossMs(plan, hurdle.kind)
            if (!hurdle.judged && t > hurdle.atMs + around) {
              hurdle.judged = true
              arena.sound('crunch')
              arena.float(PAWN_X, GROUND - 150, arena.text('over'), GOLD)
            } else if (!hurdle.judged && t >= hurdle.atMs - around && height < hurdleClear(hurdle.kind)) {
              // Trop bas au moment où ils se croisent : le choc a lieu tout de suite.
              hurdle.judged = true
              hurdle.thrown = { at: t, x }
              hitAt = t
              arena.sound('bump')
              arena.buzz([30, 30, 40])
              arena.shake(6)
              arena.sparks(110, GROUND - 30, [GOLD, '#fff2cf'], 12, 0.5)
            }
            hurdle.gone = x < -160
          }
          if (hurdle.gone) hurdle.node.remove()
        }
      })
      await round.over

      return {
        measure: { id: 'saute', jumps },
        async reveal(points) {
          pawn.tilt = 0
          pawn.tall = 1
          pawn.lift = 0
          pawn.draw()
          if (points < 100) return
          arena.sound('hop')
          await arena.tween(
            380,
            (_, k) => {
              pawn.lift = 70 * Math.sin(Math.PI * k)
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
