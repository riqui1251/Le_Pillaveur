import { mix } from '@/lib/rafale/mini/kit'
import { stoolAt, type StoolPush, type StoolSide } from '@/lib/rafale/mini/debout'
import { hand, stool } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { INK, at, easeIn, linear, pick, pickAll } from '../svg'

const FLOOR = 452
const MAX_PUSHES = 140

/** Tiens debout : un tabouret qui penche, une main de chaque côté. */
export const debout: MiniScene<'debout'> = {
  demo: 'sides',
  pad: 'two',
  align: 'bottom',
  view: [120, 468],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = `<rect x="-600" y="430" width="1560" height="700" fill="#5a2433"/><path d="M-600 430H960" stroke="${INK}" stroke-width="4"/><ellipse cx="180" cy="${FLOOR}" rx="176" ry="30" fill="#ffe8b8" opacity=".32"/>`
    const palm = (transform: string) => `<g class="hand"><g transform="${transform}">${hand}</g></g>`
    scene.innerHTML =
      `<ellipse class="under" cx="180" cy="${FLOOR}" rx="58" ry="11" fill="#120804" opacity=".4"/><g class="tower">${at(0, 0, stool)}</g>` +
      palm('translate(44 268) rotate(90)') +
      palm('translate(316 268) scale(-1 1) rotate(90)')
    const under = pick(scene, '.under')
    const tower = pick(scene, '.tower')
    const hands = pickAll(scene, '.hand')
    const pawn = arena.mine({ height: 112, y: -156, shadow: false }, tower)
    const lean = (angle: number, dx = 0) => {
      tower.setAttribute('transform', `translate(${(180 + dx).toFixed(1)} ${FLOOR}) rotate(${angle.toFixed(2)})`)
      under.setAttribute('cx', String(180 + dx))
    }
    void arena.tween(300, (e) => lean(plan.angle * e))

    return async () => {
      const pushes: StoolPush[] = []
      const round = arena.countdown(plan.durationMs)
      let { angle } = plan
      let fell = false
      const push = (side: StoolSide, t: number) => {
        if (fell || t >= plan.durationMs || pushes.length >= MAX_PUSHES) return
        pushes.push([Math.min(plan.durationMs - 1, Math.max(Math.round(t), pushes[pushes.length - 1]?.[0] ?? 0)), side])
        arena.sound('shove')
        arena.buzz(12)
        arena.pressSide(side > 0 ? 'right' : 'left')
        const palm = hands[side > 0 ? 1 : 0]
        void arena.tween(210, (_, k) => palm.setAttribute('transform', `translate(${(-side * 46 * Math.sin(Math.PI * k)).toFixed(1)} 0)`), linear)
      }
      arena.listen({
        down: ({ right }, t) => push(right ? 1 : -1, t),
        key: (key, down, t) => {
          if (down && (key === 'ArrowLeft' || key === 'ArrowRight')) push(key === 'ArrowRight' ? 1 : -1, t)
        },
      })
      arena.loop((t) => {
        const now = stoolAt(plan, pushes, Math.min(t, plan.durationMs))
        angle = now.angle
        lean(angle)
        pawn.tilt = -angle * 0.35 + Math.sin(t / 120) * Math.min(4, Math.abs(angle) / 6)
        pawn.draw()
        if (now.fellAt === null || fell) return
        fell = true
        round.finish()
      })
      await round.over

      // Une chute au dernier instant, pas encore dessinée : la règle, elle, l'a vue.
      fell = stoolAt(plan, pushes).fellAt !== null
      return {
        measure: { id: 'debout', pushes },
        async reveal() {
          if (!fell) {
            arena.sound('bell')
            await arena.tween(200, (e) => lean(angle * (1 - e)))
            return arena.tween(
              420,
              (_, k) => {
                pawn.tilt = 0
                pawn.lift = 44 * Math.sin(Math.PI * k)
                pawn.draw()
              },
              linear
            )
          }
          const side = Math.sign(angle)
          arena.sound('fall')
          // Les pieds glissent de l'autre côté : le pion reste à l'écran jusqu'au sol.
          await arena.tween(330, (e) => lean(mix(angle, side * 90, e), -side * 104 * e), easeIn)
          arena.sound('bump')
          arena.buzz([40, 30, 40])
          arena.shake(9)
          arena.puff(180 + side * 90, 446, 12, '#e2cfae', 1.3)
        },
      }
    }
  },
}
