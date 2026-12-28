import { clamp, mix } from '@/lib/rafale/mini/kit'
import { RASBORD_ENDS, RASBORD_GLASSES, RASBORD_STEP_MS, RASBORD_STILL, RASBORD_TAKE_MS, RASBORD_THERE, carry, fullGlass } from '@/lib/rafale/mini/rasbord'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, PAPER, RED, at, easeBoth, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

const FLOOR = 452
const TALL = 92
/** Le plateau, porté au-dessus de la tête. */
const TRAY = FLOOR - TALL - 5
/** Au clavier, un pas régulier. */
const PACE = 0.2
/** Le doigt posé loin de lui : il le rejoint sans arracher le verre. */
const JOIN_MS = 520
/** Un doigt de vide sous le bord, puis ce que perd chaque pour cent renversé. */
const [BRIM, EMPTY] = [12, 0.42]

const GLASS = 'M-31-68-24-5Q-23 0-18 0H18Q23 0 24-5L31-68Z'
/** Un grand verre vu de côté, son pied en (0, 0). `tilt` : 1, le sirop affleure au bord. */
function drink(level: number, tilt = 0): string {
  const rest = -66 + BRIM + (100 - level) * EMPTY
  const [left, right] = [rest + BRIM * tilt, rest - BRIM * tilt].map((y) => clamp(y, -66, -5))
  const wide = (y: number) => 22.5 + (7 * -y) / 68
  const surface = `M${-wide(left)} ${left}Q0 ${(left + right) / 2 + 2.4} ${wide(right)} ${right}`
  return (
    halo(GLASS, 7) +
    flat(GLASS, '#dff3f1') +
    flat(`${surface}L22-4H-22Z`, '#ef4b5c') +
    flat(`M${wide(right) - 9} ${right + 1}L${wide(right)} ${right}L22-4H13Z`, '#b9273b', 'opacity=".65"') +
    line(surface, '#ffb3b8', 4) +
    inked(GLASS, 'none', 3.2) +
    line('M-23-52-19-20', '#fff', 4, 'opacity=".9"')
  )
}

/** Sur chaque table, du bord vers le fond : là où l'on pose, et là où attendent ceux à emporter. */
const PUT = [{ y: 432, size: 0.8 }, { y: 214, size: 0.56 }]
const TAKE = [{ y: 356, size: 0.72 }, { y: 282, size: 0.64 }]
const slotX = (table: number, y: number) => (table === 0 ? 11 + y * 0.036 : 349 - y * 0.036)
const coaster = `<ellipse rx="32" ry="11" fill="#7d2434" ${ring(2.8)}/><ellipse class="aim" rx="24" ry="7" fill="none" stroke="${GOLD}" stroke-width="3" stroke-dasharray="6 5"/>`

const table = (way: 1 | -1) =>
  `<g transform="translate(180 0) scale(${way} 1) translate(-180 0)"><path d="M-600 470H56V900H-600Z" fill="#5c1c2b" ${ring(3)}/>${inked('M-600 180H34L56 470H-600Z', '#b8425a', 3.4)}` +
  `${[-40, -110, -190, -280, -380, -500].map((x) => line(`M${x} 182 ${x - 28} 468`, '#a33349', 9)).join('')}${line('M22 184 43 466', '#d97b8e', 4)}</g>`
const terrace =
  // La mer au fond, puis les lattes de la terrasse.
  `<rect x="-600" y="96" width="1560" height="92" fill="#1d97ab" ${ring(3)}/>` +
  line('M-560 122H-470M-380 150H-280M-160 120H-90M-40 152H40M96 124H170M210 156H290M330 126H410M470 150H560M640 122H740', '#7fdbe0', 4) +
  at(262, 96, `${inked('M-22-6H24L16 6H-14Z', CREAM, 2.8)}${inked('M0-8V-48L24-10Z', RED, 2.8)}${inked('M-4-8V-40L-18-10Z', PAPER, 2.8)}`) +
  `<rect x="-600" y="186" width="1560" height="900" fill="#e8b874" ${ring(3.4)}/>` +
  line(Array.from({ length: 27 }, (_, i) => `M${180 + (i - 13) * 34} 188 ${180 + (i - 13) * 92} 900`).join(''), '#c98f49', 3.4)
const arrow = inked('M-34-11H6V-28L38 0 6 28V11H-34Z', GOLD, 3.4)

/** À ras bord : le pion porte un verre sur son plateau, le doigt le promène d'une table à l'autre. */
export const rasbord: MiniScene<'rasbord'> = {
  demo: 'sweep',
  pad: 'none',
  align: 'middle',
  view: [70, 466],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = terrace
    scene.innerHTML = `${table(1)}${table(-1)}<g class="set"></g><g class="arrow">${arrow}</g><g class="player"></g><g class="load mine"></g><g class="drops"></g>`
    const set = pick(scene, '.set')
    const pointer = pick(scene, '.arrow')
    const load = pick(scene, '.load')
    const coasters = [0, 1].map((side) =>
      PUT.map(({ y, size }) => {
        const node = group(set, coaster)
        place(node, slotX(side, y), y, `scale(${size})`)
        return pick(node, '.aim')
      })
    )
    /** Le `n`-ième verre part de cette table-là, et va sur l'autre. */
    const leaves = (n: number) => (n % 2 ? 1 - plan.from : plan.from)
    const waiting = Array.from({ length: RASBORD_GLASSES }, (_, n) => {
      const { y, size } = TAKE[Math.floor(n / 2)]
      const node = group(set, drink(100))
      place(node, slotX(leaves(n), y), y, `scale(${size})`)
      return { node, x: slotX(leaves(n), y), y, size }
    })
    show(waiting[0].node, false)
    let glass = fullGlass(RASBORD_ENDS[plan.from])
    const pawn = arena.mine({ height: TALL, x: glass.x, y: FLOOR }, pick(scene, '.player'))
    const draw = () => {
      pawn.lift = 4 * Math.abs(Math.sin(glass.x / 9))
      pawn.tilt = clamp(glass.speed / 60, -7, 7)
      pawn.moveTo(glass.x, FLOOR)
      place(load, glass.x, TRAY - pawn.lift)
    }
    const fill = (body: string) => {
      load.innerHTML = `<ellipse cy="3" rx="43" ry="9" fill="${GOLD}" ${ring(3.2)}/><ellipse cy="1" rx="34" ry="5" fill="#ffe19a"/>${body}`
    }
    const aim = (n: number, t = 0) => {
      const to = n < RASBORD_GLASSES ? 1 - leaves(n) : -1
      coasters.forEach((side, i) => side.forEach((ringing, k) => ringing.setAttribute('opacity', i === to && k === Math.floor(n / 2) ? '1' : '0')))
      show(pointer, to >= 0)
      const way = to === 1 ? 1 : -1
      place(pointer, 180 + way * (arena.calm ? 0 : 9 * Math.sin(t / 170)), 236, `scale(${way} 1)`)
    }
    fill(drink(100))
    draw()
    aim(0)

    return async () => {
      const served: number[] = []
      const round = arena.countdown(plan.durationMs)
      let ms = 0
      let finger = glass.x
      /** Ce qui sépare encore la main du doigt, et depuis quand elle le rejoint. */
      let gap = { by: 0, at: -1e9 }
      let way = 0
      let freeAt = 0
      let owed = 0
      let splashedAt = -1e9
      let dripAt = -1e9
      let drops: { node: SVGGElement; x: number; y: number; vx: number; vy: number }[] = []

      const goal = (t: number) => clamp(finger + gap.by * (1 - easeBoth(clamp((t - gap.at) / JOIN_MS, 0, 1))), RASBORD_ENDS[0], RASBORD_ENDS[1])
      const follow = (x: number, t: number) => {
        gap = { by: goal(t) - clamp(x, RASBORD_ENDS[0], RASBORD_ENDS[1]), at: t }
        finger = clamp(x, RASBORD_ENDS[0], RASBORD_ENDS[1])
      }
      arena.listen({
        down: ({ x }, t) => follow(x, t),
        move: ({ x }) => {
          finger = clamp(x, RASBORD_ENDS[0], RASBORD_ENDS[1])
        },
        key: (key, down, t) => {
          if (key !== 'ArrowLeft' && key !== 'ArrowRight') return
          const to = key === 'ArrowLeft' ? -1 : 1
          if (down) follow(glass.x, t)
          way = down ? to : way === to ? 0 : way
        },
      })
      const serve = (t: number) => {
        const n = served.push(Math.round(glass.level)) - 1
        const level = served[n]
        const side = 1 - leaves(n)
        const { y, size } = PUT[Math.floor(n / 2)]
        const put = group(set, drink(level))
        const [x0, y0] = [glass.x, TRAY]
        ms = Math.round(t)
        fill('')
        arena.sound('thud')
        arena.buzz(14)
        void arena
          .tween(
            200,
            (e, k) => place(put, mix(x0, slotX(side, y), e), mix(y0, y - 2, e) - 26 * Math.sin(Math.PI * k), `scale(${mix(1, size, e).toFixed(3)})`),
            linear
          )
          .then(() => {
            arena.float(slotX(side, y), y - 62, arena.text('left', { n: level }), level >= 97 ? '#fff2cf' : '#ffd9d2')
            if (level >= 97) arena.note(Math.min(3, served.filter((one) => one >= 97).length - 1))
          })
        aim(n + 1)
        if (served.length === RASBORD_GLASSES) return void arena.wait(220).then(round.finish)
        freeAt = t + RASBORD_TAKE_MS
        const next = waiting[n + 1]
        void arena.tween(RASBORD_TAKE_MS - 20, (e, k) => place(next.node, mix(next.x, x0, e), mix(next.y, y0, e) - 18 * Math.sin(Math.PI * k), `scale(${mix(next.size, 1, e).toFixed(3)})`), easeBoth)
        arena.at(freeAt, () => {
          show(next.node, false)
          glass = fullGlass(x0)
          follow(finger, freeAt)
          gap.by = x0 - finger
          fill(drink(100))
        })
      }
      arena.loop((t, dt) => {
        aim(served.length, t)
        drops = drops.filter((drop) => {
          drop.vy += 0.0016 * dt
          drop.x += drop.vx * dt
          drop.y += drop.vy * dt
          place(drop.node, drop.x, drop.y)
          if (drop.y < FLOOR) return true
          drop.node.remove()
          return false
        })
        if (t < freeAt || served.length === RASBORD_GLASSES) return
        if (way !== 0) finger = clamp(finger + way * PACE * dt, RASBORD_ENDS[0], RASBORD_ENDS[1])
        const before = glass.level
        owed = Math.min(400, owed + dt)
        for (; owed >= RASBORD_STEP_MS; owed -= RASBORD_STEP_MS) glass = carry(glass, goal(t - owed))
        const end = RASBORD_ENDS[1 - leaves(served.length)]
        if (glass.level < before - 0.05) {
          const side = Math.sign(glass.tilt)
          if (t - dripAt > 34 && drops.length < 16) {
            dripAt = t
            const spread = (drops.length * 0.37) % 1
            const drop = { node: group(pick(scene, '.drops'), inked('M0-9C5-1 6 1 6 4A6 6 0 0 1-6 4C-6 1-5-1 0-9Z', '#ef4b5c', 2.4)), x: glass.x + side * 33, y: TRAY - 66, vx: glass.speed / 2_600 + side * (0.03 + 0.1 * spread), vy: -0.12 - 0.16 * spread }
            place(drop.node, drop.x, drop.y)
            drops.push(drop)
          }
          if (t - splashedAt > 260) {
            splashedAt = t
            arena.sound('splash')
            arena.buzz(20)
          }
        }
        fill(drink(glass.level, glass.tilt))
        draw()
        if (Math.abs(glass.x - end) < RASBORD_THERE && Math.abs(glass.speed) < RASBORD_STILL) serve(t)
      })
      await round.over
      drops.forEach(({ node }) => node.remove())

      return {
        measure: { id: 'rasbord', served, ms },
        async reveal(points) {
          show(pointer, false)
          pawn.tilt = 0
          pawn.lift = 0
          pawn.draw()
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(pawn.x, FLOOR - 70, [GOLD, '#fff2cf', RED], 26, 0.8)
          await arena.tween(
            500,
            (_, k) => {
              pawn.lift = 40 * Math.sin(Math.PI * k)
              pawn.draw()
              place(load, pawn.x, TRAY - pawn.lift * 1.3)
            },
            linear
          )
        },
      }
    }
  },
}
