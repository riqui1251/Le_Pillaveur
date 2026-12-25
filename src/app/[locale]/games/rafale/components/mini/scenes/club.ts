import { CLUB_ARMED_MS, CLUB_FALL_MS, CLUB_WIDTH, clubStack, clubSwing } from '@/lib/rafale/mini/club'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import { SLICE_THICK, plate, skewer, slice } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, at, easeBoth, easeIn, group, linear, pick, pickAll, place } from '../svg'

const PLATE_Y = 450
/** La tranche se balance à cette hauteur au-dessus de la pile. */
const HOVER = 70
/** Entre deux tranches, le pion file au bord d'où repart la suivante. */
const SWITCH_MS = 170

/** Club sandwich : lâcher chaque tranche au-dessus de la pile, sans rien laisser dépasser. */
export const club: MiniScene<'club'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [180, 472],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = at(180, 456, plate)
    scene.innerHTML =
      `<g class="falling"></g><g class="pile">${at(180, PLATE_Y, slice('bread', CLUB_WIDTH))}</g>` +
      `<g class="crane"><path class="rope" stroke="${INK}" stroke-width="6.5" stroke-linecap="round"/><path class="rope" stroke="#e6b56a" stroke-width="3" stroke-linecap="round"/><g class="held"></g></g>`
    const falling = pick(scene, '.falling')
    const pile = pick(scene, '.pile')
    const crane = pick(scene, '.crane')
    const ropes = pickAll(crane, '.rope')
    const held = pick(crane, '.held')
    const pawn = arena.mine({ height: 88, shadow: false }, crane)
    let topY = PLATE_Y - SLICE_THICK.bread
    let x = 180
    let y = topY - HOVER
    place(crane, x, y)

    return async () => {
      const drops: number[] = []
      let index = 0
      let width = CLUB_WIDTH
      let since = 0
      let fromX = x
      let empty = false
      let closed = false
      const round = arena.countdown(plan.durationMs)

      const grab = (t: number) => {
        const { kind } = plan.slices[index]
        held.innerHTML = slice(kind, width, index)
        pawn.moveTo(0, 1 - SLICE_THICK[kind])
        ropes.forEach((rope) => rope.setAttribute('d', `M${7 - width / 2} -8V-900M${width / 2 - 7} -8V-900`))
        since = t
        fromX = x
        empty = false
      }
      const tumble = (centerX: number, wide: number, side: number) => {
        const node = group(falling, slice(plan.slices[index].kind, wide, index))
        const floor = topY
        void arena
          .tween(620, (_, k) => place(node, centerX + side * 70 * k, floor + 420 * k * k - 40 * k, `rotate(${side * 150 * k})`), linear)
          .then(() => node.remove())
      }
      const drop = async (t: number) => {
        const swung = Math.round(t - since)
        if (empty || index >= plan.slices.length || swung < CLUB_ARMED_MS || t > plan.durationMs) return
        empty = true
        drops.push(swung)
        const { kind } = plan.slices[index]
        const before = width
        const layer = clubStack(plan, drops).layers[index]
        const loose = group(pile, held.innerHTML)
        held.innerHTML = ''
        x = layer.center
        const from = y
        arena.sound('swish')
        await arena.tween(CLUB_FALL_MS, (e) => place(loose, layer.center, mix(from, topY, e)), easeIn)
        loose.remove()
        const side = Math.sign(layer.offset)
        if (layer.width === 0) {
          tumble(layer.center, before, side)
          arena.sound('fall')
          arena.buzz([30, 30, 30])
          return void arena.at(arena.time() + 420, round.finish)
        }
        place(group(pile, slice(kind, layer.width, index)), layer.x, topY)
        if (layer.exact) {
          arena.sound('bell')
          arena.float(layer.x, topY - 26, arena.text('exact'), GOLD)
          arena.sparks(layer.x, topY, [GOLD, '#fff2cf'], 12, 0.5)
        } else {
          arena.sound('thud')
          tumble(layer.x + (side * (layer.width + layer.cut)) / 2, layer.cut, side)
        }
        arena.buzz(14)
        if (!arena.calm) {
          void arena.tween(
            150,
            (_, k) => {
              const squash = Math.sin(Math.PI * k)
              pile.setAttribute('transform', `translate(180 ${PLATE_Y}) scale(${1 + 0.03 * squash} ${1 - 0.05 * squash}) translate(-180 -${PLATE_Y})`)
            },
            linear
          )
        }
        width = layer.width
        topY -= SLICE_THICK[kind]
        index += 1
        if (index === plan.slices.length) arena.at(arena.time() + 120, round.finish)
        else if (!closed) grab(arena.time())
      }

      arena.press({ down: (t) => void drop(t) })
      grab(0)
      arena.loop((t, dt) => {
        y += (topY - HOVER - y) * (1 - Math.exp(-dt / 70))
        if (!empty) {
          const swung = t - since
          x = mix(fromX, clubSwing(plan.slices[index], swung), clamp(swung / SWITCH_MS, 0, 1))
        }
        place(crane, x, y)
      })
      await round.over

      closed = true
      return {
        measure: { id: 'club', drops },
        async reveal() {
          const stack = clubStack(plan, drops)
          held.innerHTML = ''
          ropes.forEach((rope) => rope.remove())
          scene.append(pawn.node)
          const from = { x, y }
          pawn.moveTo(from.x, from.y)
          if (drops.length < plan.slices.length || stack.missed) return
          arena.sound('hop')
          await arena.tween(
            300,
            (e) => {
              pawn.lift = 40 * Math.sin(Math.PI * e)
              pawn.moveTo(mix(from.x, stack.x, e), mix(from.y, topY + 2, e))
            },
            easeBoth
          )
          const pinned = group(scene, skewer, pawn.node)
          await arena.tween(140, (e) => place(pinned, stack.x + Math.min(34, stack.width / 2 - 6), mix(topY - 120, topY + 8, e)), easeIn)
          arena.sound('crunch')
        },
      }
    }
  },
}
