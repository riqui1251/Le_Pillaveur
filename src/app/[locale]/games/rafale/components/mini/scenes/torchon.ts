import { createRng } from '@/lib/petit-buveur/rng'
import { between, clamp } from '@/lib/rafale/mini/kit'
import { TORCHON_FASTEST_MS, stainRub, type Stain } from '@/lib/rafale/mini/torchon'
import { coaster, glassFromAbove } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, PAPER, RED, at, circle, easeOut, flat, group, halo, inked, line, linear, pick, place } from '../svg'

/** Le torchon déborde du doigt : on frotte même en passant à côté. */
const REACH = 18
const SQUEAK_MS = 170
/** Au clavier, une touche vaut un coup de torchon. */
const STROKE = 74
const START = { x: 180, y: 462 }
/** Vin, bière, grenadine, menthe, café. */
const SPILLS = [
  ['#9c2447', '#6d1632'],
  ['#e0952a', '#b06a12'],
  ['#d93a4a', '#a11f33'],
  ['#3aa268', '#217048'],
  ['#7a4526', '#532b14'],
]
/** Un arpège, une note par tache. */
const CHORD = [0, 4, 7, 12, 16]

/** Une flaque : un rond qui a coulé, fermé en courbes douces. */
function puddle(r: number, seed: number): string {
  const rng = createRng(seed)
  const n = 9
  const points = Array.from({ length: n }, (_, i) => {
    const reach = r * between(rng, 0.8, 1.14)
    const angle = (2 * Math.PI * (i + between(rng, -0.22, 0.22))) / n
    return [reach * Math.cos(angle), reach * Math.sin(angle)] as const
  })
  const halfway = (i: number) => {
    const [a, b] = [points[i % n], points[(i + 1) % n]]
    return `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`
  }
  return `M${halfway(0)}${points.map((_, i) => `Q${points[(i + 1) % n].map((c) => c.toFixed(1)).join(' ')} ${halfway(i + 1)}`).join('')}Z`
}
const spilled = ({ x, y, r }: Stain, i: number) => {
  const [color, shade] = SPILLS[i % SPILLS.length]
  const d = puddle(r, x * 1_000 + y)
  const drops = [0.7, 2.6, 4.4].map((a, k) => at(Math.cos(a + i) * (r + 11), Math.sin(a + i) * (r + 9), circle(4.5 - k, color, `stroke="${shade}" stroke-width="2"`)))
  return (
    `<path d="${d}" fill="${color}" stroke="${shade}" stroke-width="3.5" stroke-linejoin="round"/>` +
    `<g transform="scale(.62) translate(${r * 0.14} ${r * 0.2})">${flat(d, shade, 'opacity=".35"')}</g>` +
    line(`M${-r * 0.55} ${-r * 0.2}Q${-r * 0.4} ${-r * 0.56} ${-r * 0.02} ${-r * 0.6}`, '#fff', 5, 'opacity=".75"') +
    drops.join('')
  )
}
const RAG = 'M-38-10Q-40-22-28-21L-8-24 12-20 30-23Q40-22 38-9L41 6Q42 17 31 16L12 19-9 15-29 18Q-41 17-39 5Z'
const rag =
  `<ellipse cx="3" cy="8" rx="43" ry="19" fill="#22302e" opacity=".25"/>` +
  halo(RAG, 7) +
  inked(RAG, PAPER) +
  `<clipPath id="rfm-rag"><path d="${RAG}"/></clipPath><g clip-path="url(#rfm-rag)" stroke="${RED}" stroke-width="7" opacity=".75"><path d="M-28-30V30M-6-30V30M16-30V30M36-30V30"/><path d="M-50-14H50M-50 6H50" opacity=".7"/></g>` +
  inked(RAG, 'none')
const shine = (size: number) => flat(`M0 ${-size}Q${size * 0.16} ${-size * 0.16} ${size} 0Q${size * 0.16} ${size * 0.16} 0 ${size}Q${-size * 0.16} ${size * 0.16} ${-size} 0Q${-size * 0.16} ${-size * 0.16} 0 ${-size}Z`, '#fff')

/** Coup de torchon : le pion surfe sur son torchon, chaque tache part à force de frotter. */
export const torchon: MiniScene<'torchon'> = {
  demo: 'rub',
  pad: 'none',
  align: 'middle',
  view: [70, 440],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = at(26, 8, `<g transform="scale(.86)">${coaster}</g>`) + at(318, 16, `<g transform="scale(.92)">${glassFromAbove}</g>`)
    scene.innerHTML = '<g class="stains"></g><g class="cloth"></g>'
    const stains = plan.stains.map((stain, i) => {
      const node = group(pick(scene, '.stains'), spilled(stain, i))
      place(node, stain.x, stain.y)
      return { ...stain, node, rubbed: 0 }
    })
    const cloth = pick(scene, '.cloth')
    cloth.innerHTML = rag
    const pawn = arena.mine({ height: 88, ...START, shadow: false })
    // Le torchon n'attend pas le pion : il apparaît avec lui.
    cloth.setAttribute('class', 'cloth mine')
    place(cloth, START.x, START.y)

    return async () => {
      const round = arena.countdown(plan.durationMs)
      let ms: number | null = null
      let finger: { x: number; y: number } | null = null
      let goal = { ...START }
      let squeakAt = -1e9
      let way = 0

      const rub = (x: number, y: number, by: number, t: number) => {
        const stain = stains.find((one) => one.rubbed < 1 && Math.hypot(x - one.x, y - one.y) <= one.r + REACH)
        if (!stain || ms !== null || t > plan.durationMs) return
        stain.rubbed = Math.min(1, stain.rubbed + by / stainRub(stain))
        if (stain.rubbed < 1) {
          place(stain.node, stain.x, stain.y, `scale(${(1 - 0.22 * stain.rubbed).toFixed(3)})`)
          stain.node.setAttribute('opacity', (1 - 0.8 * stain.rubbed).toFixed(2))
          return
        }
        stain.node.remove()
        const done = stains.filter((one) => one.rubbed >= 1).length
        arena.sing(CHORD[done - 1])
        arena.buzz(18)
        const star = group(scene, shine(30), cloth)
        void arena
          .tween(420, (_, k) => place(star, stain.x, stain.y, `rotate(${40 * k}) scale(${Math.sin(Math.PI * k).toFixed(2)})`), linear)
          .then(() => star.remove())
        if (done < stains.length) return
        ms = clamp(Math.round(t), TORCHON_FASTEST_MS, plan.durationMs)
        round.finish()
      }
      const squeak = (dx: number, t: number) => {
        if (Math.sign(dx) === way || Math.abs(dx) < 2) return
        way = Math.sign(dx)
        if (t - squeakAt < SQUEAK_MS) return
        squeakAt = t
        arena.sound('swish')
        arena.puff(goal.x, goal.y + 8, 2, '#ffffff', 0.5)
      }
      let stroke = 1
      arena.listen({
        down: ({ x, y }) => {
          finger = { x, y }
          goal = { x, y }
        },
        move: ({ x, y }, t) => {
          if (!finger) return
          const dx = x - finger.x
          const dy = y - finger.y
          rub((x + finger.x) / 2, (y + finger.y) / 2, Math.hypot(dx, dy), t)
          squeak(Math.abs(dx) > Math.abs(dy) ? dx : dy, t)
          finger = { x, y }
          goal = { x, y }
        },
        up: () => {
          finger = null
        },
        key: (key, down, t) => {
          if (!down) return
          const [next] = stains.filter((one) => one.rubbed < 1).sort((a, b) => Math.hypot(a.x - goal.x, a.y - goal.y) - Math.hypot(b.x - goal.x, b.y - goal.y))
          if (!next) return
          stroke = -stroke
          goal = { x: next.x + (stroke * STROKE) / 3, y: next.y }
          rub(next.x, next.y, STROKE, t)
          squeak(stroke * STROKE, t)
        },
      })
      arena.loop((_, dt) => {
        const k = 1 - Math.exp(-dt / 24)
        const dx = (goal.x - pawn.x) * k
        pawn.tilt = clamp(pawn.tilt * 0.8 + dx * 0.9, -20, 20)
        pawn.moveTo(pawn.x + dx, pawn.y + (goal.y - pawn.y) * k)
        place(cloth, pawn.x, pawn.y, `rotate(${(pawn.tilt * 0.5).toFixed(1)})`)
      })
      await round.over

      const rubbed = stains.map((one) => Math.floor(100 * Math.min(1, one.rubbed)))
      const clean = ms as number | null
      return {
        measure: { id: 'torchon', rubbed, ms: clean },
        async reveal() {
          pawn.tilt = 0
          pawn.draw()
          if (clean === null) return
          const sweep = group(scene, `<path d="M-40-900H60L-160 1300H-300Z" fill="#fff" opacity=".6"/><path d="M84-900H104L-116 1300H-136Z" fill="#fff" opacity=".6"/>`, cloth)
          arena.sound('bell')
          arena.sparks(pawn.x, pawn.y - 60, [GOLD, '#ffffff'], 20, 0.6)
          void arena.tween(620, (e) => place(sweep, -260 + 860 * e, 0), easeOut).then(() => sweep.remove())
          await arena.tween(
            420,
            (_, k) => {
              pawn.lift = 34 * Math.sin(Math.PI * k)
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
