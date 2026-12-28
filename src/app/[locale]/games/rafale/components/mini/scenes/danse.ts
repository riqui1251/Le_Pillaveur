import { DANSE_GAP_MS, DANSE_SIDE, DANSE_START, DANSE_WAYS, danseRun, type DanseMove } from '@/lib/rafale/mini/danse'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import type { MiniKey, MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, RED, at, circle, group, inked, line, linear, pick, place, ring, show } from '../svg'

const SIZE = 100
const TOP = 152
const TALL = 82
const HOP_MS = 120
/** Un glissé, même court ; le même doigt peut enchaîner en tournant. */
const SWIPE = 22
const PAUSE_MS = 90
const TAP = 12
const NEON = ['#ff5fa2', '#3fd0ff', '#ffd24a', '#9c7bff', '#52e08a', '#ff8f4a', '#3fd0ff', '#ffd24a', '#ff5fa2']
/** Ce que chantent les pas justes. */
const TUNE = [0, 4, 7, 4, 5, 9, 7, 4, 0, 4, 7, 11, 9, 12]

const center = (column: number, row: number) => ({ x: 180 + (column - 1) * SIZE, y: TOP + row * SIZE })
const tile = (color: string) =>
  `<rect x="-46" y="-42" width="92" height="92" rx="13" fill="${INK}"/><rect x="-46" y="-46" width="92" height="92" rx="13" fill="#1b1440" ${ring(3)}/><rect x="-38" y="-38" width="76" height="76" rx="8" fill="${color}" opacity=".3"/>` +
  `<g class="lit" style="display:none"><rect x="-54" y="-54" width="108" height="108" rx="19" fill="${color}" opacity=".45"/><rect x="-46" y="-46" width="92" height="92" rx="13" fill="${color}" ${ring(3)}/><rect x="-37" y="-37" width="74" height="74" rx="8" fill="none" stroke="#fff" stroke-width="6"/></g>`
const arrow = inked('M-20-9H2V-23L25 0 2 23V9H-20Z', '#fff', 3.4)

const beam = (x: number, tilt: number, color: string) => `<path d="M${x - 8}-900H${x + 8}L${x + tilt + 110} 900H${x + tilt - 110}Z" fill="${color}" opacity=".13"/>`
const ball =
  line('M180-900V22', INK, 6) +
  at(180, 52, `${circle(35, CREAM)}${circle(31, '#b9c7e6', ring(3))}${line('M-30-9H30M-31 6H31M-22 20H22M-21-22H21M0-31V31M-13-28C-20-10-20 12-13 28M13-28C20-10 20 12 13 28', '#6f7fae', 2.4)}${line('M-19-13C-17-18-13-22-9-24', '#fff', 5)}`)
const club = beam(-40, 300, '#ff5fa2') + beam(400, -320, '#3fd0ff') + beam(180, 0, '#ffd24a') + ball + `<rect x="18" y="${TOP - 62}" width="324" height="${3 * SIZE + 28}" rx="24" fill="#2b2160" ${ring(3.4)}/>`

/** Pas de danse : une dalle s'allume à côté du pion, le doigt glisse vers elle. */
export const danse: MiniScene<'danse'> = {
  demo: 'swipe',
  pad: 'none',
  align: 'middle',
  view: [20, 436],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = club
    scene.innerHTML = '<g class="tiles"></g><g class="way"></g><g class="player"></g>'
    const tiles = Array.from({ length: DANSE_SIDE ** 2 }, (_, i) => {
      const node = group(pick(scene, '.tiles'), tile(NEON[i]))
      const { x, y } = center(i % DANSE_SIDE, Math.floor(i / DANSE_SIDE))
      place(node, x, y)
      return pick(node, '.lit')
    })
    const pointer = group(pick(scene, '.way'), arrow)
    // Son chemin sur la piste, pas après pas.
    const spots = plan.steps.reduce<(readonly [number, number])[]>((all, way) => {
      const [column, row] = all[all.length - 1]
      return [...all, [column + DANSE_WAYS[way][0], row + DANSE_WAYS[way][1]]]
    }, [DANSE_START])
    const foot = (step: number) => {
      const { x, y } = center(...spots[step])
      return { x, y: y + 27 }
    }
    const pawn = arena.mine({ height: TALL, ...foot(0) }, pick(scene, '.player'))
    const light = (done: number) => {
      tiles.forEach((lit, i) => show(lit, done < plan.steps.length && spots[done + 1][0] + DANSE_SIDE * spots[done + 1][1] === i))
      show(pointer, done < plan.steps.length)
      if (done === plan.steps.length) return
      const { x, y } = center(...spots[done + 1])
      place(pointer, x, y, `rotate(${[-90, 0, 90, 180][plan.steps[done]]})`)
    }
    light(0)

    return async () => {
      const moves: DanseMove[] = []
      const round = arena.countdown(plan.durationMs)
      let done = 0
      let hop = { at: -1e9, from: 0 }
      let slip = { at: -1e9, way: 0 }
      let from: { x: number; y: number } | null = null
      let locked = -1
      let movedAt = 0
      let swiped = false

      const step = (way: number, t: number) => {
        const now = Math.round(t)
        if (done === plan.steps.length || now > plan.durationMs || moves.length >= 60 || now - (moves[moves.length - 1]?.[0] ?? -1e9) < DANSE_GAP_MS) return
        moves.push([now, way])
        const right = danseRun(plan, moves).done > done
        if (!right) {
          slip = { at: t, way }
          arena.sound('skip')
          arena.buzz([30, 30, 40])
          return
        }
        arena.sing(TUNE[done % TUNE.length])
        arena.buzz(12)
        hop = { at: t, from: done }
        done += 1
        light(done)
        const { x, y } = foot(done)
        arena.sparks(x, y - 20, [NEON[spots[done][0] + DANSE_SIDE * spots[done][1]], '#ffffff'], 8, 0.5)
        if (done === plan.steps.length) round.finish()
      }
      const heading = (dx: number, dy: number) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0)
      const WAYS: Partial<Record<MiniKey, number>> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }
      arena.listen({
        down: ({ x, y }, t) => {
          from = { x, y }
          locked = -1
          swiped = false
          movedAt = t
        },
        move: ({ x, y }, t) => {
          if (!from) return
          if (t - movedAt > PAUSE_MS) locked = -1
          movedAt = t
          const [dx, dy] = [x - from.x, y - from.y]
          const way = heading(dx, dy)
          // Le doigt file encore dans le même sens : c'est toujours le même pas.
          if (way === locked) return void (Math.hypot(dx, dy) > 3 && (from = { x, y }))
          if (Math.hypot(dx, dy) < SWIPE) return
          from = { x, y }
          locked = way
          swiped = true
          step(way, t)
        },
        up: ({ x, y }, t) => {
          // Toucher la dalle allumée marche aussi.
          if (from && !swiped && Math.hypot(x - from.x, y - from.y) < TAP) {
            const here = center(...spots[done])
            const [dx, dy] = [x - here.x, y - here.y]
            const [far, near] = [Math.max(Math.abs(dx), Math.abs(dy)), Math.min(Math.abs(dx), Math.abs(dy))]
            if (far > SIZE / 2 && far < SIZE * 1.5 && near < SIZE / 2) step(heading(dx, dy), t)
          }
          from = null
        },
        key: (key, down, t) => {
          const way = WAYS[key]
          if (down && way !== undefined) step(way, t)
        },
      })
      arena.loop((t) => {
        const k = clamp((t - hop.at) / HOP_MS, 0, 1)
        const [a, b] = [foot(hop.from), foot(done)]
        const slid = clamp((t - slip.at) / 260, 0, 1)
        const nudge = slid < 1 ? 20 * Math.sin(Math.PI * slid) : 0
        const [dx, dy] = DANSE_WAYS[slip.way]
        const groove = arena.calm ? 0 : Math.sin(t / 105)
        pawn.lift = k < 1 ? 26 * Math.sin(Math.PI * k) : 3 * Math.abs(groove)
        pawn.tilt = slid < 1 ? 11 * Math.sin(slid * 14) * (1 - slid) : k < 1 ? (b.x - a.x) * 0.1 * Math.sin(Math.PI * k) : 4 * groove
        pawn.moveTo(mix(a.x, b.x, k) + dx * nudge, mix(a.y, b.y, k) + dy * nudge)
        pointer.setAttribute('opacity', arena.calm ? '1' : (0.78 + 0.22 * Math.sin(t / 90)).toFixed(2))
      })
      await round.over

      return {
        measure: { id: 'danse', moves },
        async reveal() {
          const { x, y } = foot(done)
          pawn.moveTo(x, y)
          pawn.tilt = 0
          pawn.lift = 0
          pawn.draw()
          if (done < plan.steps.length) return
          // Toute la piste s'allume.
          tiles.forEach((lit) => show(lit, true))
          arena.sound('bell')
          arena.sparks(x, y - 50, [GOLD, '#ffffff', RED, '#3fd0ff'], 30, 0.9)
          await arena.tween(
            620,
            (_, k) => {
              pawn.lift = 36 * Math.abs(Math.sin(2 * Math.PI * k))
              pawn.tilt = 14 * Math.sin(4 * Math.PI * k)
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
