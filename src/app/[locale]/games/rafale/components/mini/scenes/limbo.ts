import { clamp } from '@/lib/rafale/mini/kit'
import { LIMBO_BACK_MS, LIMBO_LIMIT_MS, LIMBO_MAX_HOLDS, limboRun } from '@/lib/rafale/mini/limbo'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, RED, at, easeBoth, group, inked, line, linear, pick, place, ring, show } from '../svg'
import { trackHolds } from './holds'

/** Le pion danse sur place, les barres viennent de la droite. */
const X = 112
const SAND = 400
const TALL = 104
const LOOP = 330
/** Une barre fine garde de quoi se voir de loin. */
const THIN = 34

const palm = (x: number, size: number, way: 1 | -1) =>
  at(
    x,
    SAND - 62,
    `<g transform="scale(${size * way} ${size})">${line('M0 66C-6 20 4-30 22-74', INK, 17)}${line('M0 66C-6 20 4-30 22-74', '#8a4b3c', 10)}${line('M-6 46 5 44M-5 22 6 20M0-4 11-6M6-30 17-32', INK, 3)}` +
      `${['M22-76C-4-104-40-92-52-66C-30-76-4-74 22-70Z', 'M22-76C6-116 46-132 74-116C50-112 34-98 26-72Z', 'M22-76C50-104 88-88 96-60C74-74 48-76 24-70Z', 'M22-74C0-80-24-60-26-34C-12-52 4-62 24-70Z', 'M22-74C44-78 66-56 66-30C54-48 40-60 22-68Z'].map((leaf) => inked(leaf, '#1f7a5f', 2.8)).join('')}</g>`
  )
const beach =
  `<circle cx="252" cy="250" r="72" fill="#ffe27a" ${ring(3)}/>` +
  `<rect x="-600" y="292" width="1560" height="80" fill="#3a5fae" ${ring(3)}/>` +
  line('M206 306H298M186 322H318M214 338H290M-420 312H-330M-250 336H-160M-90 314H-20M20 340H90M390 312H470M540 338H640M700 316H800', '#ffb36b', 4) +
  palm(-70, 1.2, -1) +
  palm(20, 0.8, 1) +
  palm(420, 1.1, -1) +
  palm(560, 1.3, 1) +
  `<path d="M-600 ${SAND - 38}C-500 ${SAND - 52}-420 ${SAND - 26}-300 ${SAND - 38}S-60 ${SAND - 50} 60 ${SAND - 38} 280 ${SAND - 26} 400 ${SAND - 38} 640 ${SAND - 50} 760 ${SAND - 38} 900 ${SAND - 28} 960 ${SAND - 38}V1400H-600Z" fill="#f2cf8d" ${ring(3.4)}/>`
const shells = [0, 1, 2, 3, 4, 5].flatMap((i) => [[30, 34, 0], [120, 62, 1], [214, 26, 2], [282, 74, 0]].map(([x, y, kind]) => at(x + (i - 2) * LOOP, SAND + y - 14, [line('M-9 0Q0-7 9 0', '#d2a65c', 4), `${inked('M-10 6C-12-6 12-6 10 6Z', '#ffd9d2', 2.4)}${line('M-4 4-3-2M4 4 3-2', '#d98a7a', 2)}`, line('M-6 0H6', '#d2a65c', 4)][kind]))).join('')

/** Un obstacle suspendu, son dessous à la hauteur `edge` ; (0, 0) : le sable, sous son milieu. */
function hurdle(wide: number, edge: number): string {
  const w = Math.max(THIN, wide)
  const [left, right] = [-w / 2, w / 2]
  const ropes = (w > 60 ? [left + 10, right - 10] : [0]).map((x) => line(`M${x} ${-edge - 34}V-900`, INK, 7) + line(`M${x} ${-edge - 34}V-900`, '#e0b565', 3)).join('')
  if (w <= 60) {
    // Un bambou vu par le bout.
    return (
      ropes +
      `<circle cy="${-edge - 17}" r="21" fill="${CREAM}"/><circle cy="${-edge - 17}" r="17" fill="#d8a24a" ${ring(3.2)}/><circle cy="${-edge - 17}" r="8" fill="#8a5527" ${ring(2.4)}/>` +
      line(`M-9 ${-edge - 27}A14 14 0 0 1 0 ${-edge - 31}`, '#fff', 3)
    )
  }
  const straws = Math.round(w / 12)
  const fringe = Array.from({ length: straws }, (_, i) => `L${(left + ((i + 0.5) * w) / straws).toFixed(1)} ${-edge}L${(left + ((i + 1) * w) / straws).toFixed(1)} ${-edge - 13}`).join('')
  return (
    ropes +
    `<rect x="${left}" y="${-edge - 38}" width="${w}" height="27" fill="${CREAM}" stroke="${CREAM}" stroke-width="9" stroke-linejoin="round"/>` +
    inked(`M${left} ${-edge - 18}${fringe}V${-edge - 30}H${left}Z`, '#e9bf5e', 2.8) +
    inked(`M${left - 4} ${-edge - 40}H${right + 4}V${-edge - 22}H${left - 4}Z`, '#a5613a', 3) +
    line(`M${left + 4} ${-edge - 34}H${right - 8}`, '#d29463', 3.4)
  )
}

/** Limbo : tenir le penche en arrière ; penché trop longtemps, il tombe. */
export const limbo: MiniScene<'limbo'> = {
  demo: 'hold',
  pad: 'one',
  align: 'bottom',
  view: [196, 452],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = `${beach}<g class="shells">${shells}</g>`
    scene.innerHTML = `<g class="behind"></g><g class="dancer"></g><g class="bars"></g><g class="sweat">${`<g opacity="0">${inked('M0-7C4-1 5 1 5 3A5 5 0 0 1-5 3C-5 1-4-1 0-7Z', '#8fd8f2', 2.2)}</g>`.repeat(3)}</g>`
    const ground = pick(arena.back, '.shells')
    const sweat = Array.from(pick(scene, '.sweat').children)
    const bars = plan.bars.map(({ atMs, wideMs, need }) => {
      const node = group(pick(scene, '.bars'), `<g class="swing">${hurdle(wideMs * plan.pace, TALL * (1.03 - 0.5 * (need - 0.07)))}</g>`)
      show(node, false)
      return { atMs, node, swing: pick(node, '.swing'), hitAt: -1, sung: false }
    })
    const pawn = arena.mine({ height: TALL, x: X, y: SAND + 12 }, pick(scene, '.dancer'))
    const scroll = (t: number) => {
      ground.setAttribute('transform', `translate(${(-((t * plan.pace) % LOOP)).toFixed(1)} 0)`)
      for (const { atMs, node, swing, hitAt } of bars) {
        const x = X + (atMs - t) * plan.pace
        const near = x > -420 && x < 900
        show(node, near)
        if (!near) continue
        place(node, x, SAND + 12)
        const since = t - hitAt
        swing.setAttribute('transform', hitAt >= 0 && since < 700 ? `rotate(${(9 * Math.sin(since / 55) * (1 - since / 700)).toFixed(1)} 0 -420)` : '')
      }
    }
    scroll(0)

    return async () => {
      const { holds, kept } = trackHolds(arena, plan.durationMs, LIMBO_MAX_HOLDS)
      arena.countdown(plan.durationMs)
      const over = arena.until(plan.durationMs)
      let falls = 0
      let hurtAt = -1e9
      let clean = 0

      arena.loop((t) => {
        const now = Math.min(t, plan.durationMs)
        const run = limboRun(plan, holds, now)
        scroll(t)
        run.bumps.forEach((bump, i) => {
          const bar = bars[i]
          if (bump !== null && bar.hitAt < 0) {
            bar.hitAt = t
            hurtAt = t
            arena.sound('bump')
            arena.buzz([40, 30, 50])
            arena.shake(6)
            arena.float(X + 20, SAND - 116, arena.text('ouch'), '#ffd9d2')
          } else if (bump === null && !bar.sung && t > bar.atMs + plan.bars[i].wideMs / 2 + 90) {
            bar.sung = true
            clean += 1
            arena.note(Math.min(3, clean - 1))
            arena.sparks(X, SAND - 40, [GOLD, '#fff2cf'], 8, 0.5)
          }
        })
        if (run.falls.length > falls) {
          falls = run.falls.length
          arena.sound('fall')
          arena.buzz([30, 30, 60])
          arena.puff(X - 30, SAND + 6, 10, '#f7e2b4', 0.9)
          arena.float(X + 30, SAND - 96, arena.text('fell'), '#ffd9d2')
        }
        // Sur le dos, puis il se relève.
        const down = run.downUntil > now ? clamp((run.downUntil - now) / LIMBO_BACK_MS, 0, 1) : 0
        const strain = run.bend > 0.4 ? clamp((run.heldMs / LIMBO_LIMIT_MS - 0.45) / 0.55, 0, 1) : 0
        const wobble = arena.calm ? 0 : strain * 3.4 * Math.sin(t / 21)
        const hurt = t - hurtAt
        const groove = arena.calm ? 0 : Math.sin(t / 120)
        if (down > 0) {
          const lying = down > 0.25 ? 1 : easeBoth(down / 0.25)
          pawn.tall = 1
          pawn.tilt = -88 * lying
          pawn.lift = 14 * lying
          pawn.moveTo(X + 26 * lying, SAND + 12)
        } else {
          pawn.tall = 1 - 0.42 * run.bend
          pawn.tilt = -30 * run.bend + wobble + (hurt < 420 ? 12 * Math.sin(hurt / 26) * (1 - hurt / 420) : 0) + 4 * groove * (1 - run.bend)
          pawn.lift = 6 * Math.abs(groove) * (1 - run.bend)
          pawn.moveTo(X + 12 * run.bend, SAND + 12)
        }
        sweat.forEach((node, i) => {
          const k = (t / 420 + i / 3) % 1
          place(node, X - 26 - 22 * k + i * 9, SAND - 34 - 30 * Math.sin(Math.PI * k) + 24 * k, 'scale(.9)')
          node.setAttribute('opacity', strain > 0 && down === 0 ? (strain * Math.sin(Math.PI * k)).toFixed(2) : '0')
        })
      })
      await over

      return {
        measure: { id: 'limbo', holds: kept() },
        async reveal(points) {
          sweat.forEach((node) => node.setAttribute('opacity', '0'))
          const { tilt, tall } = pawn
          await arena.tween(180, (e) => {
            pawn.tilt = tilt * (1 - e)
            pawn.tall = tall + (1 - tall) * e
            pawn.lift = 0
            pawn.moveTo(X, SAND + 12)
          })
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(X, SAND - 60, [GOLD, '#fff2cf', RED], 28, 0.9)
          await arena.tween(
            620,
            (_, k) => {
              pawn.lift = 34 * Math.abs(Math.sin(2 * Math.PI * k))
              pawn.tilt = 12 * Math.sin(4 * Math.PI * k)
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
