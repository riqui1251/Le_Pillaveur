import { clamp, mix } from '@/lib/rafale/mini/kit'
import { TARTES_LANES, tartesAim, tartesHits, tartesLane, type TartesMove } from '@/lib/rafale/mini/tartes'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, PAPER, RED, at, circle, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

const LANES = [72, 180, 288]
const FLOOR = 434
/** Le muret derrière lequel les autres préparent leurs tartes. */
const WALL = 186
const TALL = 92
const STEP_MS = 95

const CREAMY = 'M-30 3C-37-5-28-15-20-13C-19-24-4-27 2-20C10-27 23-21 22-12C32-13 37-2 29 4C24 9-24 9-30 3Z'
/** Une tarte à la crème, le milieu en (0, 0). */
const pie =
  `${halo('M-34 2H34L27 18H-27Z', 9)}${halo(CREAMY, 9)}${inked('M-34 2H34L27 18H-27Z', '#d99a4a')}${line('M-22 6-19 14M-8 6-7 14M7 6 6 14M21 6 18 14', '#a5613a', 3)}` +
  `${inked(CREAMY, PAPER)}${flat('M8-19C16-22 22-17 21-11C30-11 34-3 28 3C24 6 12 6 6 5C18 1 18-11 8-19Z', '#e8dcc2')}${at(0, -23, `${circle(7, RED, ring(2.6))}${line('M-3-2C-2-4-1-4 0-4', '#fff', 2.4)}`)}`
const SPLAT = 'M-6-30C6-38 22-30 20-18C32-22 42-8 32 0C42 8 32 22 20 17C18 30 0 34-8 24C-20 32-36 22-31 9C-42 4-40-12-28-13C-30-26-16-34-6-30Z'
const splat = `${inked(SPLAT, PAPER)}${flat('M12-16C24-8 26 10 10 18C20 18 30 12 27 4C32-4 26-14 12-16Z', '#e0d2b4')}${circle(7, RED, `${ring(2.6)} cx="-8" cy="-6"`)}`

const target = (color: string) => `<ellipse rx="46" ry="15" fill="${color}" ${ring(3)}/><ellipse rx="33" ry="9.5" fill="none" stroke="#fff" stroke-width="3" opacity=".55"/>`
const stage =
  // Le fronton, puis la piste.
  Array.from({ length: 26 }, (_, i) => `<path d="M${-600 + i * 60}-900H${-540 + i * 60}V52A30 24 0 0 1 ${-600 + i * 60} 52Z" fill="${i % 2 ? '#fff6e2' : '#e0454a'}" ${ring(3)}/>`).join('') +
  `<rect x="-600" y="${WALL + 26}" width="1560" height="900" fill="#f0c36a" ${ring(3.4)}/>` +
  line(`M-600 ${WALL + 66}H960M-600 ${WALL + 122}H960M-600 ${WALL + 196}H960M-600 ${FLOOR + 40}H960`, '#d9a344', 4) +
  LANES.map((x) => at(x, FLOOR, target('#3a8fbd'))).join('')
const wall =
  `<rect x="-600" y="${WALL}" width="1560" height="42" fill="#c23a49" ${ring(3.4)}/><rect x="-600" y="${WALL - 8}" width="1560" height="15" rx="4" fill="${GOLD}" ${ring(3)}/>` +
  Array.from({ length: 39 }, (_, i) => at(-590 + i * 40, WALL + 25, flat('M0-9 2.6-3 9-2.6 4 1.6 5.7 8 0 4.4-5.7 8-4 1.6-9-2.6-2.6-3Z', '#fff6e2'))).join('')

/** Tarte à la crème : elle vise toujours là où il est, à lui de n'y être plus. */
export const tartes: MiniScene<'tartes'> = {
  demo: 'sides',
  pad: 'two',
  align: 'bottom',
  view: [84, 456],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = stage
    scene.innerHTML = `<g class="throwers"></g>${wall}<g class="aims">${LANES.map((x) => `<g style="display:none" transform="translate(${x} ${FLOOR})">${target(RED)}</g>`).join('')}</g><g class="floor"></g><g class="player"></g><g class="flying"></g>`
    const throwers = arena.companions.map((look, i) => arena.pawn(look, { height: 82, x: LANES[i], y: WALL + 6, shadow: false }, pick(scene, '.throwers')))
    const ready = throwers.map(({ node }) => {
      const held = group(node, pie)
      place(held, 0, -92, 'scale(.62)')
      return held
    })
    const aims = Array.from(pick(scene, '.aims').children) as SVGElement[]
    const pawn = arena.mine({ height: TALL, x: LANES[1], y: FLOOR + 6 }, pick(scene, '.player'))
    const mess = group(pawn.node, splat)
    show(mess, false)

    return async () => {
      const moves: TartesMove[] = []
      arena.countdown(plan.durationMs)
      const over = arena.until(plan.durationMs)
      const volleys = plan.volleys.map(({ atMs }, i) => ({ i, atMs, pies: [] as { lane: number; node: SVGGElement }[], thrown: false, landed: false }))
      let step = { at: -1e9, from: pawn.x }
      let hurtAt = -1e9
      let dodged = 0

      const side = (way: 1 | -1, t: number) => {
        const now = Math.round(t)
        const lane = tartesLane(moves, now)
        if (now > plan.durationMs || moves.length >= 80 || lane + way < 0 || lane + way >= TARTES_LANES) return
        moves.push([Math.max(now, moves[moves.length - 1]?.[0] ?? 0), way])
        step = { at: t, from: pawn.x }
        arena.sound('hop')
        arena.buzz(8)
      }
      arena.listen({
        down: ({ right }, t) => {
          arena.pressSide(right ? 'right' : 'left')
          side(right ? 1 : -1, t)
        },
        key: (key, down, t) => {
          if (!down || (key !== 'ArrowLeft' && key !== 'ArrowRight')) return
          arena.pressSide(key === 'ArrowLeft' ? 'left' : 'right')
          side(key === 'ArrowLeft' ? -1 : 1, t)
        },
      })
      arena.loop((t) => {
        for (const volley of volleys) {
          const from = volley.atMs - plan.flyMs
          if (!volley.thrown && t >= from) {
            volley.thrown = true
            arena.ambient('whoosh')
            volley.pies = tartesAim(plan, moves, volley.i).map((lane) => {
              const node = group(pick(scene, '.flying'), pie)
              show(ready[lane], false)
              show(aims[lane], true)
              return { lane, node }
            })
          }
          if (!volley.thrown || volley.landed) continue
          const k = clamp((t - from) / plan.flyMs, 0, 1)
          for (const { lane, node } of volley.pies) {
            // De plus en plus grosse : elle arrive droit sur lui.
            place(node, LANES[lane], mix(WALL - 74, FLOOR - 44, k ** 1.25) - 62 * Math.sin(Math.PI * k), `rotate(${(arena.calm ? 0 : 360 * k * (lane === 0 ? -1 : 1)).toFixed(0)}) scale(${mix(0.62, 1.16, k).toFixed(3)})`)
            const pulse = arena.calm ? 1 : 0.8 + 0.26 * Math.abs(Math.sin(t / 90))
            aims[lane].setAttribute('transform', `translate(${LANES[lane]} ${FLOOR}) scale(${pulse.toFixed(3)})`)
          }
          if (t < volley.atMs) continue
          volley.landed = true
          const hit = tartesHits(plan, moves, volley.i)
          const mine = tartesLane(moves, volley.atMs)
          for (const { lane, node } of volley.pies) {
            node.remove()
            show(aims[lane], false)
            arena.at(volley.atMs + 180, () => show(ready[lane], true))
            if (lane === mine) continue
            const stain = group(pick(scene, '.floor'), splat)
            place(stain, LANES[lane], FLOOR - 2, 'scale(1.15 .5)')
            void arena.tween(900, (_, m) => stain.setAttribute('opacity', Math.min(1, 2.4 * (1 - m)).toFixed(2)), linear).then(() => stain.remove())
          }
          arena.sparks(LANES[volley.pies[0].lane], FLOOR - 30, [PAPER, CREAM, RED], 12, 0.7)
          if (hit) {
            hurtAt = t
            dodged = 0
            arena.sound('splash')
            arena.buzz([40, 30, 60])
            arena.shake(7)
            arena.float(pawn.x, FLOOR - 104, arena.text('splat'), '#ffd9d2')
          } else {
            dodged += 1
            arena.ambient('thud')
            arena.note(Math.min(3, dodged - 1))
          }
        }
        throwers.forEach((one, lane) => {
          const volley = volleys.find(({ atMs }) => t < atMs + 60)
          const throwing = volley && volley.thrown && volley.pies.some((p) => p.lane === lane) ? clamp((t - volley.atMs + plan.flyMs) / 240, 0, 1) : 0
          one.lift = throwing > 0 && throwing < 1 ? 18 * Math.sin(Math.PI * throwing) : arena.calm ? 0 : 3 * Math.abs(Math.sin(t / 170 + lane))
          one.draw()
          place(ready[lane], 0, -92 - one.lift, 'scale(.62)')
        })
        const k = clamp((t - step.at) / STEP_MS, 0, 1)
        const to = LANES[tartesLane(moves, t)]
        const hurt = t - hurtAt
        show(mess, hurt < 620)
        place(mess, 0, -TALL * 0.7, `scale(${hurt < 120 ? 0.6 + 0.3 * (hurt / 120) : 0.9})`)
        mess.setAttribute('opacity', clamp((620 - hurt) / 200, 0, 1).toFixed(2))
        pawn.lift = k < 1 ? 20 * Math.sin(Math.PI * k) : arena.calm ? 0 : 3 * Math.abs(Math.sin(t / 130))
        pawn.tilt = k < 1 ? Math.sign(to - step.from) * 12 * Math.sin(Math.PI * k) : hurt < 420 ? 9 * Math.sin(hurt / 27) * (1 - hurt / 420) : 0
        pawn.moveTo(mix(step.from, to, k), FLOOR + 6)
      })
      await over

      return {
        measure: { id: 'tartes', moves },
        async reveal(points) {
          show(mess, false)
          pick(scene, '.flying').innerHTML = ''
          aims.forEach((node) => show(node, false))
          pawn.tilt = 0
          pawn.lift = 0
          pawn.moveTo(LANES[tartesLane(moves, plan.durationMs)], FLOOR + 6)
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(pawn.x, FLOOR - 70, [GOLD, '#fff2cf', RED], 28, 0.9)
          await arena.tween(
            560,
            (_, k) => {
              pawn.lift = 38 * Math.abs(Math.sin(2 * Math.PI * k))
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
