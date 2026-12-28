import { clamp, mix } from '@/lib/rafale/mini/kit'
import { TRAVERSE_GOAL, TRAVERSE_HOP_MS, TRAVERSE_STUN_MS, traverseRun } from '@/lib/rafale/mini/traverse'
import { extrasFor } from '../cast'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, PAPER, RED, at, easeIn, flat, group, halo, inked, line, linear, place, ring } from '../svg'

const X = 180
const ROW = 57
const DOOR = 438
/** Le pied du pion sur chaque rangée : la porte en bas, le bar en haut. */
const rowY = (row: number) => DOOR - ROW * row
const TALL = 68
/** De quoi se toucher : la largeur d'un serveur, plateau compris, et celle du pion. */
const CLASH = 84
/** Le plateau est tendu devant lui : le milieu de l'ensemble n'est pas le sien. */
const REACH = 12
/** Assez de serveurs dans chaque allée pour un écran large. */
const COPIES = [-2, -1, 0, 1, 2]
const MAX_STEPS = 60

const tray =
  `<ellipse cy="2" rx="23" ry="5.5" fill="${CREAM}" stroke="${CREAM}" stroke-width="7"/><ellipse cy="2" rx="23" ry="5.5" fill="#c9d3dc" ${ring(2.6)}/>` +
  [[-9, '#ffc93c', '#c98114'], [9, '#ef4b5c', '#a3223a']].map(([x, color, shade]) => at(x as number, 0, `${halo('M-7-19H7L5.5 0H-5.5Z', 6)}${flat('M-6.4-13H6.4L5.5 0H-5.5Z', color as string)}${flat('M1.6-13H6.4L5.5 0H1Z', shade as string, 'opacity=".6"')}${inked('M-7-19H7L5.5 0H-5.5Z', 'none', 2.4)}`)).join('')

const checks = (row: number) => {
  const y = rowY(row) - ROW + 14
  return `<rect x="-600" y="${y}" width="1560" height="${ROW}" fill="#f4e6c8"/><path d="${Array.from({ length: 28 }, (_, i) => `M${-600 + i * 57 - (row % 2 ? 0 : 28.5)} ${y}h28.5v28.5h28.5v28.5h-28.5v-28.5h-28.5Z`).join('')}" fill="#d9b483"/>`
}
const bottle = (x: number, color: string, tall: number) => at(x, 0, `${inked(`M-9 0V${-tall}Q-9 ${-tall - 9}-4 ${-tall - 12}V${-tall - 28}H4V${-tall - 12}Q9 ${-tall - 9} 9 ${-tall}V0Z`, color, 2.6)}<rect x="-8" y="${-tall + 6}" width="16" height="14" fill="${CREAM}"/>`)
const dining = (() => {
  const top = rowY(TRAVERSE_GOAL)
  const rug = rowY(3) - ROW + 14
  return (
    // Le bar et ses bouteilles, tout au fond.
    `<rect x="-600" y="-900" width="1560" height="${900 + top - 26}" fill="#214a43"/><rect x="-600" y="${top - 78}" width="1560" height="12" fill="#8a5527" ${ring(3)}/>` +
    at(0, top - 78, Array.from({ length: 31 }, (_, i) => bottle(-590 + i * 51 + (i % 3) * 5, ['#4fa07a', '#d9a13a', '#c8504a', '#5d8fc4'][i % 4], 24 + (i % 3) * 8)).join('')) +
    `<rect x="-600" y="${top - 30}" width="1560" height="42" fill="#c98d49" ${ring(3.4)}/>${line(`M-600 ${top - 14}H960`, '#a86f31', 4)}` +
    [1, 2, 4, 5].map(checks).join('') +
    // Le tapis où l'on souffle, et le paillasson.
    `<rect x="-600" y="${rug}" width="1560" height="${ROW}" fill="#2c7f8c" ${ring(3)}/>${line(`M-600 ${rug + 11}H960M-600 ${rug + ROW - 11}H960`, GOLD, 4, 'stroke-dasharray="2 13"')}` +
    `<rect x="-600" y="${rowY(0) - ROW + 14}" width="1560" height="900" fill="#8c4a3a" ${ring(3.4)}/>${line(`M-600 ${rowY(0) + 44}H960`, '#6f3527', 4)}` +
    `<rect x="${X - 62}" y="${rowY(0) - 26}" width="124" height="44" rx="7" fill="#5d7f4a" ${ring(3)}/>${line(`M${X - 48} ${rowY(0) - 14}H${X + 48}M${X - 48} ${rowY(0) + 6}H${X + 48}`, '#86a96c', 4, 'stroke-dasharray="3 8"')}` +
    // Sa chope l'attend.
    at(X + 40, top - 12, `${halo('M-11-32H11V0H-11Z', 7)}<path d="M11-25H18Q23-25 23-19V-13Q23-7 18-7H11" fill="none" ${ring(8)}/><path d="M11-25H18Q23-25 23-19V-13Q23-7 18-7H11" fill="none" stroke="#dfeef0" stroke-width="3"/>${inked('M-11-30H11V0H-11Z', '#ffc93c', 2.8)}${inked('M-14-30C-16-39-6-42-3-38C2-44 14-41 14-31C14-27-13-26-14-30Z', PAPER, 2.6)}`)
  )
})()

/** Traverse la salle : un pas par toucher, entre des serveurs qui ne regardent pas. */
export const traverse: MiniScene<'traverse'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [32, 456],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = dining
    scene.innerHTML = Array.from({ length: TRAVERSE_GOAL + 1 }, (_, i) => `<g class="row" data-row="${TRAVERSE_GOAL - i}"></g>`).join('')
    const rows = Array.from(scene.querySelectorAll<SVGElement>('.row')).reverse()
    const crew = [...arena.companions, ...extrasFor([arena.look, ...arena.companions], 1)]
    const lanes = plan.lanes.map((lane, i) => {
      const pace = CLASH / lane.busyMs
      const waiters = COPIES.map((copy) => {
        const pawn = arena.pawn(crew[i % crew.length], { height: TALL - 4, y: rowY(lane.row), mirrored: lane.way < 0 }, rows[lane.row])
        const load = group(pawn.node, tray)
        return { copy, pawn, load }
      })
      return { ...lane, pace, waiters }
    })
    const pawn = arena.mine({ height: TALL, x: X, y: DOOR }, rows[0])
    const serve = (t: number) => {
      for (const { way, everyMs, busyMs, shiftMs, pace, waiters, row } of lanes) {
        const phase = (t + shiftMs) % everyMs
        for (const { copy, pawn: waiter, load } of waiters) {
          const x = X + way * pace * (phase - busyMs / 2 + copy * everyMs)
          waiter.lift = arena.calm ? 0 : 4 * Math.abs(Math.sin(t / 95 + copy + row))
          waiter.tilt = arena.calm ? 0 : 3 * Math.sin(t / 95 + copy)
          waiter.moveTo(x - way * REACH, rowY(row))
          place(load, way * 31, -25 - waiter.lift * 0.6)
        }
      }
    }
    serve(0)

    return async () => {
      const steps: number[] = []
      const round = arena.countdown(plan.durationMs)
      let hits = 0
      let best = 0
      let queued = false
      let layer = 0

      const step = (t: number) => {
        const now = Math.round(t)
        const run = traverseRun(plan, steps, now)
        if (run.arrivedAt !== null || steps.length >= MAX_STEPS || now > plan.durationMs) return
        if (now < run.freeAt) {
          // Tapé un peu tôt, en plein saut : le pas suivant part dès qu'il se pose.
          if (queued || run.steppedAt + TRAVERSE_HOP_MS !== run.freeAt) return
          queued = true
          arena.at(run.freeAt, () => {
            queued = false
            step(run.freeAt)
          })
          return
        }
        if (now - (steps[steps.length - 1] ?? -1e9) < TRAVERSE_HOP_MS) return
        steps.push(now)
        arena.sound('hop')
        arena.buzz(9)
      }
      arena.press({ down: step })
      arena.loop((t) => {
        serve(t)
        const now = Math.min(t, plan.durationMs)
        const run = traverseRun(plan, steps, now)
        const last = run.hits[run.hits.length - 1]
        if (run.hits.length > hits) {
          hits = run.hits.length
          arena.sound('crunch')
          arena.buzz([40, 30, 60])
          arena.shake(7)
          arena.sparks(X, rowY(last.row) - 40, ['#ffc93c', '#ef4b5c', '#ffffff'], 16, 0.8)
          arena.float(X, rowY(last.row) - 76, arena.text('sorry'), '#ffd9d2')
        }
        if (run.best > best) {
          best = run.best
          arena.note(Math.min(3, Math.floor(best / 2)))
        }
        const stunned = last && now < last.at + TRAVERSE_STUN_MS && run.row === 0 ? clamp((now - last.at) / TRAVERSE_STUN_MS, 0, 1) : 1
        const k = clamp((now - run.steppedAt) / TRAVERSE_HOP_MS, 0, 1)
        if (stunned < 1) {
          // Bousculé, il roule jusqu'à la porte.
          const rolled = easeIn(Math.min(1, stunned * 1.35))
          pawn.lift = 46 * Math.sin(Math.PI * Math.min(1, stunned * 1.35))
          pawn.tilt = 720 * rolled
          pawn.moveTo(X, mix(rowY(last.row), DOOR, rolled))
        } else {
          pawn.lift = run.row > 0 && k < 1 ? 22 * Math.sin(Math.PI * k) : 0
          pawn.tilt = 0
          pawn.moveTo(X, run.row > 0 ? mix(rowY(run.row - 1), rowY(run.row), k) : DOOR)
        }
        // Devant ceux du fond, derrière ceux qui passent devant lui.
        if (run.row !== layer) {
          layer = run.row
          rows[layer].append(pawn.node)
        }
        if (run.arrivedAt !== null) round.finish()
      })
      await round.over

      const { arrivedAt } = traverseRun(plan, steps)
      return {
        measure: { id: 'traverse', steps },
        async reveal() {
          pawn.tilt = 0
          pawn.lift = 0
          pawn.draw()
          if (arrivedAt === null) return
          arena.sound('bell')
          arena.sparks(X, rowY(TRAVERSE_GOAL) - 40, [GOLD, '#fff2cf', RED], 26, 0.8)
          await arena.tween(
            560,
            (_, k) => {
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
