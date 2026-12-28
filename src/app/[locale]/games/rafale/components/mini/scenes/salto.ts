import { clamp } from '@/lib/rafale/mini/kit'
import { SALTO_DIP_MS, saltoAngle, saltoLanding } from '@/lib/rafale/mini/salto'
import { pips } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, RED, at, circle, easeOut, flat, inked, line, linear, pick, place, ring } from '../svg'
import { trackHolds } from './holds'

const X = 180
/** La toile au repos. */
const MAT = 404
const TALL = 104
/** Il tourne autour de son nombril. */
const WAIST = TALL * 0.472
const HIGH = 214
const GOOD = 0.6

const cloud = (x: number, y: number, size: number) =>
  at(x, y, `<g transform="scale(${size})">${inked('M-46 16C-62 16-62-6-46-8C-46-28-20-32-12-20C-4-36 26-32 26-12C44-16 52 10 38 16Z', '#fffdf6', 3)}${flat('M-30 13C-10 16 24 14 40 8C38 13 36 15 32 15H-40Z', '#e3d7ee', 'opacity=".9"')}</g>`)
const bush = (x: number, size: number, color: string) => at(x, 402, `<g transform="scale(${size})">${inked('M-64 30C-78-2-46-24-30-14C-24-40 18-42 26-18C46-30 74-4 60 30Z', color, 3)}${line('M-34 2C-30-6-22-8-16-6M10-10C16-16 24-16 30-10', '#d5ef9d', 4, 'opacity=".8"')}</g>`)
const garden =
  cloud(56, 128, 0.86) +
  cloud(318, 196, 0.7) +
  cloud(-80, 210, 1.1) +
  cloud(450, 120, 1.2) +
  [[-190, 1.4, '#5a9e48'], [-60, 1.1, '#4a8a3d'], [34, 0.8, '#6cb257'], [330, 0.9, '#5a9e48'], [440, 1.3, '#4a8a3d'], [570, 1.2, '#6cb257']].map(([x, size, color]) => bush(x as number, size as number, color as string)).join('') +
  `<rect x="-600" y="424" width="1560" height="900" fill="#8cc152" ${ring(3.4)}/>` +
  line('M-40 452 -34 442-28 452M52 474 58 464 64 474M300 478 306 468 312 478M392 450 398 440 404 450', '#5a8f2f', 4)

const leg = (x: number, way: number) => line(`M${x} ${MAT + 4} ${x + way * 10} ${MAT + 46}`, INK, 12) + line(`M${x} ${MAT + 4} ${x + way * 10} ${MAT + 46}`, '#8d99ab', 6)
const frame = `<ellipse cx="${X}" cy="${MAT + 48}" rx="146" ry="11" fill="#2f4a12" opacity=".4"/>${leg(X - 112, -1)}${leg(X + 112, 1)}${leg(X - 58, -0.5)}${leg(X + 58, 0.5)}`

/** Salto : il rebondit, tenir le fait tourner, et il faut lâcher quand il a les pieds en bas. */
export const salto: MiniScene<'salto'> = {
  demo: 'hold',
  pad: 'one',
  align: 'bottom',
  view: [42, 452],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = garden
    scene.innerHTML = `<g class="dots"></g>${frame}<g class="mat"></g><g class="spinner"></g>`
    const mat = pick(scene, '.mat')
    const mark = pips(pick(scene, '.dots'), plan.leaps.length, X, 66)
    const spinner = pick(scene, '.spinner')
    const pawn = arena.mine({ height: TALL, y: WAIST, shadow: false }, spinner)
    /** La toile creusée de `deep` unités, le pion au-dessus de `lift`. */
    const draw = (lift: number, angle: number, deep = 0) => {
      place(spinner, X, MAT + deep - lift - WAIST, `rotate(${angle.toFixed(1)})`)
      const cloth = `M${X - 128} ${MAT}Q${X} ${MAT + 2 * deep} ${X + 128} ${MAT}`
      mat.innerHTML = line(cloth, INK, 19) + line(cloth, RED, 12.5) + line(`M${X - 88} ${MAT + deep * 0.86}Q${X} ${MAT + 2 * deep * 0.98} ${X + 88} ${MAT + deep * 0.86}`, '#23304a', 9) + [-128, 128].map((dx) => at(X + dx, MAT, circle(10, GOLD, ring(3)))).join('')
    }
    draw(0, 0)

    return async () => {
      const { holds, kept } = trackHolds(arena, plan.durationMs, 60)
      const over = arena.until(plan.durationMs)
      arena.countdown(plan.durationMs)
      const landed = plan.leaps.map(() => false)
      let hurtAt = -1e9
      let turning = false
      let left = 0

      arena.loop((t) => {
        const i = plan.leaps.findIndex(({ atMs, airMs }) => t < atMs + airMs + SALTO_DIP_MS)
        const leap = plan.leaps[i]
        if (!leap) return
        const { atMs, airMs } = leap
        const lands = atMs + airMs
        if (t < atMs) {
          // Il prend son élan.
          const k = clamp(t / atMs, 0, 1)
          const spring = Math.abs(Math.sin(2 * Math.PI * k))
          draw(i === 0 && k < 0.5 ? 26 * spring : 0, 0, i === 0 && k >= 0.5 ? 20 * spring : 0)
          return
        }
        if (t < lands) {
          const k = (t - atMs) / airMs
          const angle = saltoAngle(leap, holds, t)
          const held = holds.some(([from, to]) => from <= t && (to === null || to > t))
          if (held && !turning) arena.ambient('swish')
          turning = held
          pawn.tall = 1 + 0.06 * Math.max(0, 1 - 6 * k)
          pawn.draw()
          draw(HIGH * 4 * k * (1 - k), angle)
          if (left < i + 1) {
            left = i + 1
            arena.ambient('hop')
          }
          return
        }
        const angle = saltoAngle(leap, holds, lands)
        const landing = saltoLanding(angle)
        const dip = (t - lands) / SALTO_DIP_MS
        if (!landed[i]) {
          landed[i] = true
          const good = landing >= GOOD
          mark(i, good)
          arena.sound(good ? 'thud' : 'bump')
          arena.buzz(good ? 18 : [40, 30, 50])
          if (good) {
            arena.note(landed.filter(Boolean).length % 4)
            arena.sparks(X, MAT - 8, [GOLD, '#fff2cf'], landing === 1 ? 16 : 8, 0.7)
            if (landing === 1) arena.float(X, MAT + 58, arena.text('great'), '#fff2cf')
          } else {
            hurtAt = t
            arena.shake(6)
            arena.float(X, MAT + 58, angle < 360 * Math.max(1, Math.round(angle / 360)) ? arena.text('short') : arena.text('over'), '#ffd9d2')
          }
        }
        // Il finit de se redresser dans la toile.
        const off = angle - 360 * Math.round(angle / 360)
        pawn.tall = 1 - 0.14 * Math.sin(Math.PI * dip)
        pawn.draw()
        draw(0, off * (1 - easeOut(dip)) + (t - hurtAt < 300 ? 9 * Math.sin((t - hurtAt) / 22) : 0), 34 * Math.sin(Math.PI * dip))
      })
      await over

      return {
        measure: { id: 'salto', holds: kept() },
        async reveal(points) {
          pawn.tall = 1
          pawn.draw()
          draw(0, 0)
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(X, MAT - 80, [GOLD, '#fff2cf', RED], 28, 0.9)
          await arena.tween(
            620,
            (_, k) => draw(120 * Math.sin(Math.PI * k), 720 * k),
            linear
          )
        },
      }
    }
  },
}
