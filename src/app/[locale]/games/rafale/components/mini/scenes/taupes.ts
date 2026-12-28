import { clamp, mix } from '@/lib/rafale/mini/kit'
import { MOLE_HOLES, popAt } from '@/lib/rafale/mini/taupes'
import { RAFALE_GOOD_POINTS } from '@/lib/rafale/solo'
import { ARROW_STEPS, type MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, at, circle, easeOut, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

const COLUMNS = [70, 180, 290]
const ROWS = [212, 328, 444]
const holeSpot = (hole: number) => ({ x: COLUMNS[hole % 3], y: ROWS[Math.floor(hole / 3)] })
/** Le doigt vise la tête, pas le trou. */
const HEAD = 34
const REACH = 74
/** Le pion attend sur la palissade. */
const PERCH = { x: 180, y: 90 }
const DIVE_MS = 70
const SIT_MS = 90
const BACK_MS = 300
const RISE_MS = 110
const SINK_MS = 120
const DEPTH = 82

const garden = (() => {
  const xs = (from: number, step: number, count: number) => Array.from({ length: count }, (_, i) => from + i * step)
  const bushes = xs(-600, 74, 22)
    .map((x, i) => `<circle cx="${x}" cy="${84 - (i % 3) * 9}" r="${40 + (i % 2) * 8}" fill="${i % 2 ? '#3f8f45' : '#4a9d4c'}" ${ring(3)}/>`)
    .join('')
  const slats = xs(-602, 34, 47)
    .map((x) => `<rect x="${x}" y="96" width="26" height="44" fill="#f4e2bd" ${ring(2.6)}/>`)
    .join('')
  return (
    `<rect x="-600" y="-800" width="1560" height="930" fill="#a5dbe8"/>` +
    at(300, 20, circle(26, '#ffd75e', ring(3)) + circle(16, '#ffe99a')) +
    bushes +
    `<rect x="-600" y="112" width="1560" height="22" fill="#3f8f45"/>` +
    slats +
    `<path d="M-600 124H960" stroke="#d8bd8a" stroke-width="7"/><path d="M-600 140H960" stroke="${INK}" stroke-width="3"/>` +
    `<rect x="-600" y="86" width="1560" height="13" fill="#fff4d8" ${ring(3)}/>` +
    [[26, 262], [128, 270], [336, 262], [238, 384], [22, 390], [126, 386], [340, 388]]
      .map(([x, y]) => at(x, y, line('M-7 0-10-9M0 0V-12M7 0 10-9', '#4d8a2c', 3)))
      .join('')
  )
})()

const burrow =
  `<ellipse cx="2" cy="12" rx="53" ry="19" fill="#23400f" opacity=".3"/>` +
  inked('M-50 6C-54-10-32-21 0-21S54-10 50 6C52 20 28 27 0 27S-52 20-50 6Z', '#a5683a') +
  flat('M8 25.5C32 24 51 18 48.5 5C47-2 40-9 32-13C43 1 34 17 8 25.5Z', '#74431f', 'opacity=".7"') +
  `<ellipse rx="35" ry="12" fill="#2a140a" ${ring(2.8)}/>`
const crumbs = [[-25, 16, 4.5], [-13, 21, 3], [21, 18, 4]].map(([x, y, r]) => at(x, y, circle(r, '#c98a55', ring(1.8)))).join('')

const MOLE = 'M-28 24V-34C-28-58-15-69 0-69S28-58 28-34V24Z'
const both = (draw: (side: number) => string) => draw(-1) + draw(1)
const mole =
  halo(MOLE, 7.5) +
  inked(MOLE, '#7b6673') +
  flat('M26.5 24V-34C26.5-52 19-63 9-67C19-46 18-10 12 24Z', '#54424f', 'opacity=".75"') +
  flat('M-15 24V-8C-15-21 13-21 13-8V24Z', '#a08d98', 'opacity=".75"') +
  line('M-17-54C-15-59-11-62-7-63', '#c9b8c1', 4) +
  `<g class="open">${both((side) => at(10.5 * side, -47, `<ellipse rx="6.8" ry="8.4" fill="#fff" ${ring(2.4)}/><circle cx="${-1.4 * side}" cy="1.6" r="3.2" fill="${INK}"/>`))}</g>` +
  `<g class="out" style="display:none">${both((side) => at(10.5 * side, -47, line('M-5-5 5 5M5-5-5 5', INK, 3.6)))}</g>` +
  both((side) => line(`M${side * 14}-32 ${side * 27}-36M${side * 14}-28 ${side * 26}-27`, INK, 1.8)) +
  inked('M-15-31C-15-40 15-40 15-31C15-23 8-19 0-19S-15-23-15-31Z', '#f6d3b3', 2.6) +
  inked('M-5-20.5H5V-11.5Q5-10 3.5-10H-3.5Q-5-10-5-11.5Z', PAPER, 2) +
  line('M0-20V-11', INK, 1.5) +
  `<ellipse cy="-35.5" rx="7.5" ry="5.2" fill="#ee6f86" ${ring(2.4)}/>` +
  line('M-4-37.5-1.5-38.5', '#ffd0d8', 2) +
  both((side) => at(24 * side, -5, inked('M-9 4C-11-9 11-9 9 4C7 9-7 9-9 4Z', '#f3a79f', 2.4) + line('M-3 1V6M3 1V6', INK, 1.7)))

/** Tape-taupes : un trou, une tête ; le pion saute dessus, sauf si c'est un ami. */
export const taupes: MiniScene<'taupes'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [8, 300],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = garden
    // Ce qui sort du trou ne se voit qu'au-dessus de son bord avant.
    scene.innerHTML = `<clipPath id="rfm-burrow"><path d="M-70-160H70V0H35A35 12 0 0 1-35 0H-70Z"/></clipPath>`
    const holes = Array.from({ length: MOLE_HOLES }, (_, hole) => {
      const { x, y } = holeSpot(hole)
      const node = group(scene, `${burrow}<g clip-path="url(#rfm-burrow)" class="inside"></g>${crumbs}`)
      place(node, x, y)
      return pick(node, '.inside')
    })
    const pops = plan.pops.map(([start, hole, who]) => {
      const node = group(holes[hole], who === 0 ? mole : '')
      if (who > 0) arena.pawn(arena.companions[who - 1], { height: 92, y: 4, shadow: false }, node)
      show(node, false)
      return { start, hole, who, node, out: false }
    })
    const cursor = group(scene, `<ellipse rx="44" ry="54" fill="none" ${ring(9)}/><ellipse rx="44" ry="54" fill="none" stroke="${PAPER}" stroke-width="5"/>`)
    show(cursor, false)
    const pawn = arena.mine({ height: 80, ...PERCH, shadow: false })

    return async () => {
      const hits: (number | null)[] = plan.pops.map(() => null)
      const round = arena.countdown(plan.durationMs)
      let leap: { at: number; from: { x: number; y: number }; to: { x: number; y: number } } | null = null
      let pointed: number | null = null

      const strike = (hole: number, t: number) => {
        if (t > plan.durationMs) return
        const { x, y } = holeSpot(hole)
        const i = popAt(plan, hole, t)
        const fresh = i >= 0 && hits[i] === null
        if (fresh) hits[i] = Math.round(t - plan.pops[i][0])
        leap = { at: t, from: { x: pawn.x, y: pawn.y - pawn.lift }, to: { x, y: y - (fresh ? 16 : 2) } }
        arena.sound('hop')
        arena.at(t + DIVE_MS, () => {
          if (!fresh) return arena.puff(x, y, 3, '#c98a55', 0.6)
          if (plan.pops[i][2] === 0) {
            arena.sound('bump')
            arena.buzz(16)
            arena.sparks(x, y - 26, [GOLD, '#fff2cf'], 9, 0.5)
          } else {
            arena.sound('skip')
            arena.buzz([30, 30, 30])
            arena.shake(5)
            arena.float(x, y - 84, arena.text('ouch'), '#ffd9d2')
          }
        })
      }
      arena.listen({
        down: ({ x, y }, t) => {
          const near = holes
            .map((_, hole) => ({ hole, far: Math.hypot(x - holeSpot(hole).x, y + HEAD - holeSpot(hole).y) }))
            .reduce((a, b) => (b.far < a.far ? b : a))
          if (near.far <= REACH) strike(near.hole, t)
        },
        key: (key, down, t) => {
          if (!down) return
          if (key === ' ') {
            if (pointed !== null) strike(pointed, t)
            return
          }
          const way = ARROW_STEPS[key]
          if (!way) return
          pointed = pointed === null ? 4 : clamp((pointed % 3) + way[0], 0, 2) + 3 * clamp(Math.floor(pointed / 3) + way[1], 0, 2)
          show(cursor, true)
          place(cursor, holeSpot(pointed).x, holeSpot(pointed).y - HEAD)
        },
      })

      arena.loop((t) => {
        pops.forEach((pop, i) => {
          const since = t - pop.start
          const hit = hits[i]
          let out: number
          let tall = 1
          if (hit !== null && since > hit + DIVE_MS) {
            // Aplati, puis plus rien.
            out = 1 - clamp((since - hit - DIVE_MS) / SINK_MS, 0, 1) ** 2
            tall = 0.46
            if (!pop.out && pop.who === 0) {
              show(pick(pop.node, '.open'), false)
              show(pick(pop.node, '.out'), true)
            }
            pop.out = true
          } else {
            const leaving = hit === null ? clamp((plan.upMs - since) / SINK_MS, 0, 1) : 1
            out = since <= 0 ? 0 : Math.min(easeOut(clamp(since / RISE_MS, 0, 1)), leaving)
          }
          show(pop.node, out > 0)
          if (out <= 0) return
          const sway = arena.calm || tall < 1 ? 0 : 4 * Math.sin(since / 85 + i)
          pop.node.setAttribute('transform', `translate(0 ${(DEPTH * (1 - out)).toFixed(1)}) rotate(${sway.toFixed(1)}) scale(${(1 + (1 - tall) * 0.4).toFixed(2)} ${tall})`)
        })

        const { x, y } = PERCH
        const since = leap ? t - leap.at : Infinity
        pawn.tall = 1
        pawn.tilt = 0
        if (leap && since < DIVE_MS) {
          const k = since / DIVE_MS
          pawn.lift = 22 * Math.sin(Math.PI * k)
          pawn.moveTo(mix(leap.from.x, leap.to.x, k), mix(leap.from.y, leap.to.y, k))
        } else if (leap && since < DIVE_MS + SIT_MS) {
          pawn.lift = 0
          pawn.tall = 0.84
          pawn.moveTo(leap.to.x, leap.to.y)
        } else if (leap && since < DIVE_MS + SIT_MS + BACK_MS) {
          const k = (since - DIVE_MS - SIT_MS) / BACK_MS
          pawn.lift = 46 * Math.sin(Math.PI * k)
          pawn.tilt = leap.to.x === x ? 0 : Math.sign(x - leap.to.x) * 16 * Math.sin(Math.PI * k)
          pawn.moveTo(mix(leap.to.x, x, k), mix(leap.to.y, y, k))
        } else {
          pawn.lift = arena.calm ? 0 : 3 * Math.abs(Math.sin(t / 150))
          pawn.moveTo(x, y)
        }
      })
      await round.over

      return {
        measure: { id: 'taupes', hits },
        async reveal(points) {
          show(cursor, false)
          pops.forEach(({ node }) => show(node, false))
          pawn.tall = 1
          pawn.tilt = 0
          pawn.lift = 0
          const from = { x: pawn.x, y: pawn.y }
          await arena.tween(200, (e) => pawn.moveTo(mix(from.x, PERCH.x, e), mix(from.y, PERCH.y, e)))
          if (points < RAFALE_GOOD_POINTS) return
          arena.sound('bell')
          arena.sparks(PERCH.x, PERCH.y - 50, [GOLD, CREAM], 18, 0.6)
          await arena.tween(
            420,
            (_, k) => {
              pawn.lift = 52 * Math.sin(Math.PI * k)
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
