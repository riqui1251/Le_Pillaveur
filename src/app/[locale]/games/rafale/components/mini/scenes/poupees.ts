import { clamp, mix } from '@/lib/rafale/mini/kit'
import { DOLL_SPOTS } from '@/lib/rafale/mini/poupees'
import { ARROW_STEPS, type MiniScene } from '../mini-arena'
import { GOLD, PAPER, group, inked, line, linear, place, ring, show } from '../svg'

const COLUMNS = [70, 180, 290]
const SHELVES = [150, 290, 430]
/** De la plus petite à la plus grande : chacune dépasse la précédente d'autant, à l'œil. */
const SMALLEST = 42
const TALLEST = 122
/** Une gamme qui monte à chaque emboîtement. */
const SCALE = [0, 2, 4, 5, 7, 9, 12]
const NEST_MS = 190

const spotOf = (spot: number) => ({ x: COLUMNS[spot % 3], y: SHELVES[Math.floor(spot / 3)] })

const dresser =
  inked('M-6 16Q-6 2 8 2H352Q366 2 366 16V462H-6Z', '#c07a3f', 3.4) +
  `<rect x="10" y="20" width="340" height="424" rx="8" fill="#5f3216" ${ring(3)}/><rect x="10" y="20" width="340" height="26" fill="#44210c" opacity=".55"/>` +
  SHELVES.map(
    (y) =>
      `<rect x="11.5" y="${y + 13}" width="337" height="16" fill="#44210c" opacity=".55"/><rect x="4" y="${y - 1}" width="352" height="14" rx="4" fill="#d89a5a" ${ring(3)}/>` +
      line(`M12 ${y + 4}H200`, '#f3c48b', 3)
  ).join('') +
  inked('M-16-6Q-16-14-8-14H368Q376-14 376-6V8H-16Z', '#d89a5a', 3.4) +
  line('M-6-7H190', '#f3c48b', 3.5) +
  inked('M2 462H40L32 484H8ZM320 462H358L352 484H328Z', '#9a5a2a', 3)

/** Poupées russes : le pion en plusieurs tailles, chacun saute dans le suivant. */
export const poupees: MiniScene<'poupees'> = {
  demo: 'order',
  pad: 'none',
  align: 'middle',
  view: [0, 446],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = dresser
    const grow = (TALLEST / SMALLEST) ** (1 / (plan.spots.length - 1))
    const dolls = plan.spots.map((spot, size) => ({ ...spotOf(spot), spot, pawn: arena.mine({ height: SMALLEST * grow ** size, ...spotOf(spot) }) }))
    const cursor = group(scene, `<rect x="-48" y="-126" width="96" height="130" rx="18" fill="none" ${ring(8)}/><rect x="-48" y="-126" width="96" height="130" rx="18" fill="none" stroke="${PAPER}" stroke-width="4"/>`)
    show(cursor, false)

    return async () => {
      const round = arena.countdown(plan.durationMs)
      const times: number[] = []
      const shaken = new Map<number, number>()
      let misses = 0
      let pointed: number | null = null

      const choose = (spot: number, t: number) => {
        const size = plan.spots.indexOf(spot)
        // Une place vide, ou une poupée déjà choisie.
        if (size < times.length || t > plan.durationMs || times.length === plan.spots.length) return
        const { x, y, pawn } = dolls[size]
        if (size > times.length) {
          misses += 1
          shaken.set(size, t)
          arena.sound('skip')
          arena.buzz([20, 20, 20])
          return arena.float(x, y - pawn.height - 4, arena.text('tooBig'))
        }
        times.push(Math.max(Math.round(t), times[times.length - 1] ?? 0))
        arena.sing(SCALE[size])
        arena.buzz(12)
        const small = dolls[size - 1]
        if (small) {
          scene.append(small.pawn.node)
          void arena
            .tween(
              NEST_MS,
              (_, k) => {
                small.pawn.lift = 44 * Math.sin(Math.PI * k)
                small.pawn.size = 1 - 0.45 * k
                small.pawn.moveTo(mix(small.x, x, k), mix(small.y, y - pawn.height * 0.3 * k, k))
              },
              linear
            )
            .then(() => {
              small.pawn.node.remove()
              arena.sparks(x, y - pawn.height * 0.6, [GOLD, '#fff2cf'], 6, 0.4)
              return arena.tween(150, (e, k) => {
                pawn.tall = 1 + 0.16 * Math.sin(Math.PI * k) * (1 - e / 2)
              })
            })
        }
        if (times.length === plan.spots.length) round.finish()
      }
      arena.listen({
        down: ({ x, y }, t) => {
          const shelf = SHELVES.findIndex((edge) => y <= edge + 14)
          if (shelf < 0 || x < 10 || x > 350) return
          choose(shelf * 3 + clamp(Math.floor((x - 15) / 110), 0, 2), t)
        },
        key: (key, down, t) => {
          if (!down) return
          if (key === ' ') {
            if (pointed !== null) choose(pointed, t)
            return
          }
          const way = ARROW_STEPS[key]
          if (!way) return
          pointed = pointed === null ? (DOLL_SPOTS - 1) / 2 : clamp((pointed % 3) + way[0], 0, 2) + 3 * clamp(Math.floor(pointed / 3) + way[1], 0, 2)
          show(cursor, true)
          place(cursor, spotOf(pointed).x, spotOf(pointed).y)
        },
      })
      arena.loop((t) =>
        dolls.forEach(({ pawn }, size) => {
          if (size < times.length - 1) return
          const since = t - (shaken.get(size) ?? -1_000)
          // La dernière choisie trépigne : elle attend la suivante.
          pawn.lift = size === times.length - 1 ? 9 * Math.abs(Math.sin(t / 95)) : 0
          pawn.tilt = since < 300 ? 11 * Math.sin(since / 23) : 0
          pawn.draw()
        })
      )
      await round.over

      return {
        measure: { id: 'poupees', times, misses: Math.min(misses, 60) },
        async reveal() {
          show(cursor, false)
          const left = dolls.slice(Math.max(0, times.length - 1))
          if (times.length < dolls.length) {
            // Celles qui restaient, dans l'ordre.
            for (const { pawn } of left) {
              void arena.tween(
                260,
                (_, k) => {
                  pawn.tilt = 0
                  pawn.lift = 20 * Math.sin(Math.PI * k)
                  pawn.draw()
                },
                linear
              )
              await arena.wait(130)
            }
            return
          }
          await arena.wait(NEST_MS)
          const { pawn, x, y } = left[0]
          arena.view = [y - 150, y + 14]
          scene.append(pawn.node)
          arena.sound('bell')
          arena.sparks(x, y - 80, [GOLD, '#fff2cf', arena.color], 26, 0.7)
          await arena.tween(
            460,
            (_, k) => {
              pawn.tall = 1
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
