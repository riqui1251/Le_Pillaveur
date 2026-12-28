import { clamp } from '@/lib/rafale/mini/kit'
import { murFits, murTurns } from '@/lib/rafale/mini/mur'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, easeIn, flat, group, line, linear, pick, place, ring, show } from '../svg'

/** Le milieu du pion. */
const X = 180
const Y = 300
/** Les murs viennent de bien plus haut : au loin, le pion ne cache pas leur trou. */
const FAR_Y = 84
const TALL = 138
/** Du socle à son milieu : c'est autour de lui qu'il tourne. */
const WAIST = TALL * 0.472
const WIDE = 330
const HIGH = 296
/** Un mur encore loin n'est qu'un timbre au fond du couloir. */
const FAR = 2.1
const PAINTS = [
  ['#e0713c', '#a94818'],
  ['#4f9d69', '#2f6d45'],
  ['#d1495b', '#93293a'],
  ['#8064c4', '#553c93'],
  ['#e0a52c', '#a8740f'],
  ['#3a8fbd', '#1f6088'],
]

const bricks = ([color, shade]: string[]) => {
  const [left, top] = [-WIDE / 2, -HIGH / 2]
  const rows = Array.from({ length: 6 }, (_, row) => {
    const y = top + row * (HIGH / 6)
    const joints = Array.from({ length: 6 }, (_, i) => left + (i + (row % 2 ? 0.5 : 1)) * 60).filter((x) => x < -left - 8)
    return `${row > 0 ? `M${left} ${y}H${-left}` : ''}${joints.map((x) => `M${x} ${y}V${y + HIGH / 6}`).join('')}`
  }).join('')
  return (
    `<rect x="${left - 5}" y="${top - 5}" width="${WIDE + 10}" height="${HIGH + 10}" rx="13" fill="${CREAM}"/>` +
    `<rect x="${left}" y="${top}" width="${WIDE}" height="${HIGH}" rx="9" fill="${color}" ${ring(3.6)}/>` +
    `<path d="${rows}" stroke="${shade}" stroke-width="4.5" fill="none"/>` +
    [[-140, -128], [-38, 118], [86, -128], [116, 20], [-150, 66]].map(([x, y]) => flat(`M${x} ${y}h34v9h-34Z`, '#fff', 'opacity=".28"')).join('')
  )
}
/** Un mur ou un anneau du couloir, à cette taille : plus il est petit, plus il est loin. */
const loom = (node: Element, size: number) => place(node, X, FAR_Y + (Y - FAR_Y) * Math.min(1.6, size), `scale(${size.toFixed(3)})`)
const CRACKS = 'M0-148 12-96-22-60 6-20M-165 30-104 14-66 44-20 26M165-40 110-22 74-50 34-30M40 148 28 96 58 60 22 34'

/** Passe-muraille : chaque mur est percé à la forme du pion, à lui de se mettre dans le bon sens. */
export const mur: MiniScene<'mur'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [40, 452],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = '<g class="rings"></g>'
    const rings = Array.from({ length: 5 }, () => group(pick(arena.back, '.rings'), `<rect x="-190" y="-170" width="380" height="340" rx="16" fill="none" stroke="#fff" stroke-width="5" opacity=".35" vector-effect="non-scaling-stroke"/>`))
    scene.innerHTML = '<g class="behind"></g><g class="spinner"></g><g class="ahead"></g>'
    const behind = pick(scene, '.behind')
    // Le plus lointain d'abord : chaque mur cache ceux qui le suivent.
    const walls = plan.walls
      .map((wall, i) => ({ ...wall, i }))
      .reverse()
      .map(({ atMs, turn, i }) => {
        const node = group(behind, `${bricks(PAINTS[i % PAINTS.length])}<g class="hole" transform="rotate(${90 * turn})"></g><g class="cracks" style="display:none">${line(CRACKS, INK, 6)}</g>`)
        const hole = arena.hole(TALL * 1.12, pick(node, '.hole'))
        place(hole.node, 0, WAIST * 1.12)
        show(node, false)
        return { atMs, i, node, cracks: pick(node, '.cracks'), passed: null as boolean | null }
      })
      .reverse()
    const spinner = pick(scene, '.spinner')
    const pawn = arena.mine({ height: TALL, y: WAIST, shadow: false }, spinner)
    const spin = (angle: number, size = 1) => place(spinner, X, Y, `rotate(${angle.toFixed(1)}) scale(${size.toFixed(3)})`)
    spin(0)
    const approach = (t: number) => {
      rings.forEach((node, i) => {
        const k = arena.calm ? (i + 1) / 5 : (t / 2_600 + i / 5) % 1
        loom(node, 0.13 + 1.8 * k ** 2.4)
      })
      for (const { atMs, node, passed } of walls) {
        if (passed !== null) continue
        const left = (atMs - t) / 1000
        show(node, left < 3.1)
        loom(node, 1 / (1 + FAR * Math.max(0, left)))
      }
    }
    approach(0)

    return async () => {
      const taps: number[] = []
      arena.countdown(plan.durationMs)
      const over = arena.until(plan.durationMs)
      let angle = 0
      let hurtAt = -1e9
      arena.press({
        down: (t) => {
          const now = Math.round(t)
          if (now > plan.durationMs || taps.length >= 80) return
          taps.push(now)
          arena.sound('swish')
          arena.buzz(8)
        },
      })
      arena.loop((t, dt) => {
        angle += (90 * murTurns(taps, t) - angle) * (1 - Math.exp(-dt / 26))
        const hurt = t - hurtAt
        spin(angle + (hurt < 420 ? 12 * Math.sin(hurt / 24) * (1 - hurt / 420) : 0), hurt < 160 ? 1.1 - 0.1 * (hurt / 160) : 1)
        approach(t)
        for (const wall of walls) {
          if (wall.passed !== null || t < wall.atMs) continue
          wall.passed = murFits(plan, taps, wall.i)
          if (wall.passed) {
            // Il passe : le mur finit devant lui, et s'efface.
            pick(scene, '.ahead').append(wall.node)
            arena.note(wall.i % 4)
            arena.buzz(16)
            arena.sparks(X, Y, [GOLD, '#fff2cf', '#ffffff'], 14, 0.8)
            void arena
              .tween(
                230,
                (_, k) => {
                  place(wall.node, X, Y, `scale(${(1 + 1.3 * k).toFixed(3)})`)
                  wall.node.setAttribute('opacity', (1 - k).toFixed(2))
                },
                linear
              )
              .then(() => wall.node.remove())
          } else {
            hurtAt = t
            show(wall.cracks, true)
            arena.sound('bump')
            arena.buzz([40, 30, 50])
            arena.shake(9)
            arena.float(X, Y - 96, arena.text('ouch'), '#ffd9d2')
            void arena
              .tween(
                460,
                (_, k) => {
                  place(wall.node, X, Y + 460 * k * k, `rotate(${(16 * k).toFixed(1)}) scale(${(1 - 0.12 * k).toFixed(3)})`)
                  wall.node.setAttribute('opacity', Math.min(1, 2.4 * (1 - k)).toFixed(2))
                },
                linear
              )
              .then(() => wall.node.remove())
          }
        }
      })
      await over

      return {
        measure: { id: 'mur', taps },
        async reveal(points) {
          const from = angle % 360
          await arena.tween(240, (e) => spin(from * (1 - e)), easeIn)
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(X, Y - 20, [GOLD, '#fff2cf', '#ffffff'], 28, 0.9)
          await arena.tween(
            300,
            (_, k) => {
              pawn.lift = 34 * Math.sin(Math.PI * clamp(k, 0, 1))
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
