import { pawnEyes } from '@/lib/pawns/render'
import { NUTS_LAST_MS, bowlWithin, nutCaught } from '@/lib/rafale/mini/cacahuetes'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import { RAFALE_GOOD_POINTS } from '@/lib/rafale/solo'
import { bowl, iceCube, nut } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { INK, group, linear, pick, place, show } from '../svg'

/** Là où tout se joue : la hauteur du bol. */
const BOWL_Y = 392
const HEIGHT = 104
const KEY_SPEED = 0.48
const FROZEN_MS = 380

/** Cacahuètes : promener le bol sous ce qui tombe, sauf les glaçons. */
export const cacahuetes: MiniScene<'cacahuetes'> = {
  demo: 'sweep',
  pad: 'none',
  align: 'bottom',
  view: [330, 452],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = `<rect x="-600" y="444" width="1560" height="700" fill="#7a4526"/><path d="M-600 456H960" stroke="#a8663a" stroke-width="6"/><path d="M-600 444H960" stroke="${INK}" stroke-width="4"/>`
    scene.innerHTML = '<g class="behind"></g><g class="things"></g><g class="front"></g>'
    const things = pick(scene, '.things')
    // Le visage dépasse toujours du bol, où qu'il soit dessiné sur le pion.
    const eyes = pawnEyes(arena.look)?.y ?? 56
    const pawnY = Math.min(432, BOWL_Y - 22 + ((126 - eyes) * HEIGHT) / 142)
    const pawn = arena.mine({ height: HEIGHT, x: 180, y: pawnY }, pick(scene, '.behind'))
    const carried = group(pick(scene, '.front'), bowl)
    let x = 180
    const draw = () => {
      pawn.moveTo(x, pawnY)
      place(carried, x, BOWL_Y + 6, `rotate(${(pawn.tilt * 0.5).toFixed(1)})`)
    }
    draw()

    return async () => {
      const xs: (number | null)[] = plan.drops.map(() => null)
      const last = plan.drops[plan.drops.length - 1].atMs
      const round = arena.countdown(plan.durationMs)
      let aim = 180
      let arrow = 0
      let frozenAt = -1e9
      const falling = plan.drops.map((drop, i) => {
        const node = group(things, drop.ice ? iceCube : nut)
        show(node, false)
        return { ...drop, node, side: i % 2 ? 1 : -1, landed: null as { at: number; caught: boolean; dx: number } | null, gone: false }
      })
      const follow = (touch: { x: number }) => {
        aim = touch.x
      }
      arena.listen({
        down: follow,
        move: follow,
        hover: follow,
        key: (key, down) => {
          const way = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0
          if (way) arrow = down ? way : arrow === way ? 0 : arrow
        },
      })

      arena.loop((t, dt) => {
        if (arrow) aim = x + arrow * KEY_SPEED * dt
        aim = bowlWithin(aim)
        const before = x
        x += (aim - x) * (1 - Math.exp(-dt / 26))
        pawn.tilt += (clamp((x - before) * 1.5, -15, 15) - pawn.tilt) * 0.3
        if (t - frozenAt < FROZEN_MS) pawn.tilt += 7 * Math.sin(t / 15)
        draw()
        falling.forEach((thing, i) => {
          if (thing.gone) return
          const k = (t - (thing.atMs - plan.fallMs)) / plan.fallMs
          if (k < 0) return
          show(thing.node, true)
          if (!thing.landed) {
            place(
              thing.node,
              thing.x,
              mix(-150, BOWL_Y - 4, 0.3 * k + 0.7 * k * k),
              `rotate(${(thing.side * k * (thing.ice ? 90 : 300)).toFixed(0)}) scale(${thing.ice ? 1.08 : 1.15})`
            )
            if (t < thing.atMs) return
            const bowlX = Math.round(x)
            const caught = nutCaught(thing.x, bowlX)
            xs[i] = bowlX
            thing.landed = { at: t, caught, dx: thing.x - x }
            if (caught && thing.ice) {
              arena.sound('ice')
              arena.buzz([30, 30, 30])
              frozenAt = t
              arena.float(x, BOWL_Y - 26, arena.text('cold'), '#bfeaf6')
              arena.sparks(x, BOWL_Y, ['#a9dcea', '#fff'], 12, 0.5)
            } else if (caught) {
              arena.sound('crunch')
              arena.buzz(10)
              void arena.tween(
                140,
                (_, squash) => {
                  pawn.tall = 1 - 0.07 * Math.sin(Math.PI * squash)
                },
                linear
              )
            }
          }
          const since = t - thing.landed.at
          if (thing.landed.caught) {
            // Dans le bol : derrière son bord.
            place(thing.node, x + thing.landed.dx * 0.5, BOWL_Y + 2 + since * 0.16, `scale(${clamp(1.15 - since / 300, 0.3, 1.15)})`)
            thing.gone = since > 160
          } else {
            const roll = since / 520
            const bounce = 42 * Math.abs(Math.sin(Math.PI * clamp(roll * 1.6 - 0.6, 0, 1)))
            place(
              thing.node,
              thing.x + thing.side * 46 * roll,
              mix(BOWL_Y - 4, 452, clamp(roll * 2.6, 0, 1)) - bounce,
              `rotate(${thing.side * 260 * roll}) scale(1.1)`
            )
            thing.node.setAttribute('opacity', String(clamp(2.2 - 2.2 * roll, 0, 1)))
            thing.gone = roll >= 1
          }
          if (thing.gone) thing.node.remove()
        })
        if (t > last + NUTS_LAST_MS && falling.every((thing) => thing.landed)) round.finish()
      })
      await round.over

      return {
        measure: { id: 'cacahuetes', xs: xs.map((at) => Math.round(bowlWithin(at ?? x))) },
        async reveal(points) {
          pawn.tilt = 0
          if (points < RAFALE_GOOD_POINTS) return draw()
          arena.sound('hop')
          await arena.tween(
            340,
            (_, k) => {
              pawn.lift = 26 * Math.sin(Math.PI * k)
              draw()
            },
            linear
          )
        },
      }
    }
  },
}
