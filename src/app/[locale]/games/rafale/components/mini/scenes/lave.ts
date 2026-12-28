import { clamp, mix } from '@/lib/rafale/mini/kit'
import { LAVE_START, LAVE_TILES, LAVE_UNDER_MS, laveBurns, laveTile, type LaveHop } from '@/lib/rafale/mini/lave'
import { ARROW_STEPS, type MiniScene } from '../mini-arena'
import { GOLD, INK, at, circle, easeBoth, easeOut, flat, group, inked, line, linear, pick, place, ring } from '../svg'

const COLUMNS = [66, 180, 294]
const ROWS = [168, 288, 408]
const spot = (tile: number) => ({ x: COLUMNS[tile % 3], y: ROWS[Math.floor(tile / 3)] })
const REACH = 78
const HOP_MS = 130
const SINK_MS = 130
const RISE_MS = 170

const TOP = 'M-49-14L-38-31H33L49-17L51 10L38 30H-35L-51 12Z'
const crack = 'M-34-24-19-8-28 7-10 24M-19-8 2-13 13-30M2-13 18 2 10 25M18 2 40-5'
/** Une dalle posée sur la lave. (0, 0) : le milieu de son dessus. */
const slab =
  `<g transform="translate(0 21)">${flat(TOP, '#ffd75e', 'stroke="#ffd75e" stroke-width="13" stroke-linejoin="round" opacity=".85"')}</g>` +
  `<g transform="translate(0 15)">${inked(TOP, '#4f4a63', 3.4)}</g>` +
  inked(TOP, '#a8a3bd', 3.4) +
  flat('M33-31L49-17L51 10L38 30H16C34 16 38-8 33-31Z', '#8781a3', 'opacity=".7"') +
  line('M-37-22C-33-26-26-27-16-27', '#d9d6e6', 4) +
  line('M-8 18 4 12M-30 4-24 12M20-20 27-13', '#7b7596', 2.6) +
  `<g class="hot" opacity="0">${inked(TOP, '#e8432a', 3.4)}${flat('M33-31L49-17L51 10L38 30H16C34 16 38-8 33-31Z', '#b32317', 'opacity=".7"')}${line(crack, '#5e0f0b', 7)}${line(crack, '#ffe071', 3.4)}</g>`

/** Les remous de la lave, entre les dalles. */
const POOLS = [[123, 226], [238, 230], [124, 348], [236, 346], [20, 236], [340, 340], [66, 108], [300, 104], [180, 470], [-70, 200], [430, 280], [-60, 420], [440, 440]]
const room =
  POOLS.map(([x, y], i) => at(x, y, `<ellipse rx="${34 + (i % 3) * 7}" ry="${11 + (i % 2) * 3}" fill="#ffb52e" opacity=".55"/><ellipse rx="${17 + (i % 3) * 4}" ry="5" fill="#ffe071" opacity=".8"/>`)).join('') +
  // Au fond, le canapé d'où l'on ne devait pas descendre.
  `<path d="M-600-900H960V52H-600Z" fill="#6d2f5c" ${ring(3.4)}/>` +
  Array.from({ length: 135 }, (_, i) => `<circle cx="${-580 + (i % 27) * 58 + (Math.floor(i / 27) % 2) * 29}" cy="${22 - 46 * Math.floor(i / 27)}" r="6" fill="#8a4576"/>`).join('') +
  `<path d="M-600 44H960V60C900 74 860 52 800 62S700 74 640 60 540 54 480 64 380 72 320 60 220 54 160 64 60 74 0 62-100 54-160 64-260 72-320 60-420 56-480 66-560 70-600 62Z" fill="#ffd75e" ${ring(3)}/>`

/** Le sol, c'est de la lave : les dalles rouges s'enfoncent, le pion saute sur une froide. */
export const lave: MiniScene<'lave'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [70, 446],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = room
    scene.innerHTML = '<g class="bubbles"></g><g class="tiles"></g>'
    const tiles = Array.from({ length: LAVE_TILES }, (_, tile) => {
      const node = group(pick(scene, '.tiles'), slab)
      const { x, y } = spot(tile)
      place(node, x, y)
      return { node, hot: pick(node, '.hot'), x, y }
    })
    const bubbles = POOLS.slice(0, 8).map(([x, y], i) => ({ x, y, node: group(pick(scene, '.bubbles'), circle(9, '#ff8a2b', ring(2.6)) + line('M-4-3C-3-5-1-6 1-6', '#ffe9a3', 2.6)), at: i * 0.37 }))
    const start = spot(LAVE_START)
    const pawn = arena.mine({ height: 84, x: start.x, y: start.y + 8 })

    const boil = (t: number) =>
      bubbles.forEach(({ x, y, node, at: shift }) => {
        const k = arena.calm ? 0.5 : (t / 1_700 + shift) % 1
        place(node, x + 9 * Math.sin(shift * 40), y - 5 * k, `scale(${(k < 0.86 ? easeOut(k / 0.86) : 1.35).toFixed(2)})`)
        node.setAttribute('opacity', k < 0.86 ? '1' : String((1 - k) * 4))
      })
    boil(0)

    return async () => {
      const hops: LaveHop[] = []
      arena.countdown(plan.durationMs)
      const over = arena.until(plan.durationMs)
      const burnt = plan.waves.map(() => false)
      let safe = 0
      let leap: { at: number; from: { x: number; y: number }; to: number } | null = null
      let hurtAt = -1e9

      const hop = (tile: number, t: number) => {
        const now = Math.round(t)
        if (now > plan.durationMs || hops.length >= 60 || tile === laveTile(hops, now)) return
        hops.push([now, tile])
        leap = { at: t, from: { x: pawn.x, y: pawn.y }, to: tile }
        arena.sound('hop')
        arena.buzz(8)
      }
      arena.listen({
        down: ({ x, y }, t) => {
          const near = tiles.map((tile, i) => ({ i, far: Math.hypot(x - tile.x, (y - tile.y + 6) * 1.05) })).reduce((a, b) => (b.far < a.far ? b : a))
          if (near.far <= REACH) hop(near.i, t)
        },
        key: (key, down, t) => {
          const way = ARROW_STEPS[key]
          if (!down || !way) return
          const tile = laveTile(hops, t)
          hop(clamp((tile % 3) + way[0], 0, 2) + 3 * clamp(Math.floor(tile / 3) + way[1], 0, 2), t)
        },
      })
      arena.loop((t) => {
        boil(t)
        const wave = plan.waves.findIndex(({ sinkMs }) => t < sinkMs + LAVE_UNDER_MS)
        tiles.forEach(({ node, hot, x, y }, i) => {
          const now = plan.waves[wave]
          const red = now && t >= now.atMs && !now.cool.includes(i)
          if (!red) {
            hot.setAttribute('opacity', '0')
            place(node, x, y)
            node.setAttribute('opacity', '1')
            return
          }
          const heat = (t - now.atMs) / (now.sinkMs - now.atMs)
          hot.setAttribute('opacity', heat < 1 && !arena.calm ? (0.78 + 0.22 * Math.sin(t / (90 - 45 * heat))).toFixed(2) : '1')
          const sunk = easeBoth(clamp((t - now.sinkMs) / SINK_MS, 0, 1)) * (1 - easeBoth(clamp((t - now.sinkMs - LAVE_UNDER_MS + RISE_MS) / RISE_MS, 0, 1)))
          const shiver = heat > 0.55 && heat < 1 && !arena.calm ? 1.7 * Math.sin(t / 13 + i) : 0
          place(node, x + shiver, y + 26 * sunk, `scale(${(1 - 0.16 * sunk).toFixed(3)})`)
          node.setAttribute('opacity', (1 - 0.94 * sunk).toFixed(2))
        })
        laveBurns(plan, hops, Math.min(t, plan.durationMs)).forEach((burn, i) => {
          if (burn === null || burnt[i]) return
          burnt[i] = true
          hurtAt = t
          arena.sound('splash')
          arena.buzz([40, 30, 60])
          arena.shake(7)
          arena.sparks(pawn.x, pawn.y, ['#ff8a2b', '#ffd75e', '#e8432a'], 16, 0.8)
          arena.float(pawn.x, pawn.y - 92, arena.text('hot'), '#ffd9a0')
        })
        const passed = plan.waves.filter(({ sinkMs }, i) => t > sinkMs + 90 && !burnt[i]).length
        if (passed > safe) {
          safe = passed
          arena.note(Math.min(3, passed - 1))
        }

        const flown = leap ? clamp((t - leap.at) / HOP_MS, 0, 1) : 1
        const to = leap ? spot(leap.to) : start
        const from = leap?.from ?? to
        const hurt = clamp((t - hurtAt) / 520, 0, 1)
        // Brûlé, il bondit sur place le temps que la dalle remonte.
        pawn.lift = 34 * Math.sin(Math.PI * flown) * (flown < 1 ? 1 : 0) + (hurt < 1 ? 74 * Math.sin(Math.PI * hurt) : 0)
        pawn.tilt = hurt < 1 ? 360 * hurt : (flown < 1 ? Math.sign(to.x - from.x) * 10 : 0)
        pawn.tall = flown < 1 ? 1.04 : 1
        pawn.moveTo(leap ? mix(from.x, to.x, flown) : pawn.x, leap ? mix(from.y, to.y + 8, flown) : pawn.y)
      })
      await over

      return {
        measure: { id: 'lave', hops },
        async reveal(points) {
          tiles.forEach(({ node, hot, x, y }) => {
            hot.setAttribute('opacity', '0')
            place(node, x, y)
            node.setAttribute('opacity', '1')
          })
          pawn.lift = 0
          pawn.tilt = 0
          pawn.tall = 1
          pawn.draw()
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(pawn.x, pawn.y - 50, [GOLD, '#fff2cf', INK], 24, 0.7)
          await arena.tween(
            460,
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
