import { BULLES_ROWS } from '@/lib/rafale/mini/bulles'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import { ARROW_STEPS, type MiniScene } from '../mini-arena'
import { CREAM, GOLD, RED, at, circle, easeOut, flat, group, inked, line, linear, pick, place, ring, show } from '../svg'

const STEP = { x: 64, y: 58 }
const TOP = 112
/** Petit, pour ne jamais cacher la bulle d'au-dessus. */
const TALL = 52
const REACH = 38

const CELLS = BULLES_ROWS.flatMap((count, row) => Array.from({ length: count }, (_, i) => ({ row, x: 180 + (i - (count - 1) / 2) * STEP.x, y: TOP + row * STEP.y })))

const bubble =
  `<ellipse cx="3" cy="6" rx="27" ry="25" fill="#2f6e8e" opacity=".35"/>${circle(26, '#c4e8f7', ring(2.8))}` +
  flat('M14-20A25 25 0 0 1-14 20A29 29 0 0 0 14-20Z', '#7fc0de', 'opacity=".75"') +
  line('M-15-9C-13-15-9-18-4-19', '#fff', 5.5) +
  circle(2.8, '#fff', 'cx="-17" cy="0"')
const popped =
  circle(26, '#8fbfd4', `stroke="#4f8aa6" stroke-width="2.6"`) +
  line('M-15-8-4-2M12-15 5-5M17 5 6 3M2 17 0 6M-15 11-6 5', '#4f8aa6', 3) +
  inked('M-8-5C-3-9 5-9 9-3C10 4 4 9-2 8C-9 7-11 0-8-5Z', '#6fa7c0', 2.4)

/** Le carton, la feuille de bulles, et le scotch qui la tient. */
const tape = (x: number, y: number, turn: number) => at(x, y, `<g transform="rotate(${turn})">${inked('M-38-12 38-12 42-4 37 3 42 12H-38L-42 4-37-4Z', '#f2dfa4', 2.8)}${line('M-28-4H20', '#fff', 3, 'opacity=".7"')}</g>`)
const box =
  `<path d="M-600 40H960M-600 440H960" stroke="#a97a45" stroke-width="4"/>` +
  at(-120, 180, `<g transform="rotate(-8)">${line('M0 40V-30M-20-8 0-32 20-8M60 40V-30M40-8 60-32 80-8M-24 56H84', '#8f6434', 9)}</g>`) +
  at(440, 300, `${line('M0-34V10M-22-34C-22 8 22 8 22-34ZM-16 32H16M0 10V32', '#8f6434', 8)}`) +
  `<rect x="8" y="${TOP - 50}" width="344" height="${5 * STEP.y + 100}" rx="16" fill="#dff3fb" ${ring(3.4)}/>` +
  line(`M22 ${TOP - 34}V${TOP + 5 * STEP.y + 32}`, '#fff', 5) +
  tape(30, TOP - 46, -38) +
  tape(330, TOP - 46, 38) +
  tape(30, TOP + 5 * STEP.y + 46, 38) +
  tape(330, TOP + 5 * STEP.y + 46, -38)

/** Papier bulle : tous les doigts comptent, et le pion saute sur chaque bulle crevée. */
export const bulles: MiniScene<'bulles'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [58, 456],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = box
    scene.innerHTML = `<g class="sheet"></g><g class="cursor" style="display:none">${circle(31, 'none', `stroke="${RED}" stroke-width="6"`)}</g><g class="player"></g>`
    const full = new Set(plan.full)
    const nodes = CELLS.map(({ x, y }, i) => {
      const node = group(pick(scene, '.sheet'), full.has(i) ? bubble : popped)
      place(node, x, y)
      return node
    })
    // Il attend sur une bulle déjà crevée, la plus basse.
    const start = CELLS.map((_, i) => i).filter((i) => !full.has(i)).pop() ?? CELLS.length - 1
    const pawn = arena.mine({ height: TALL, x: CELLS[start].x, y: CELLS[start].y + 9 }, pick(scene, '.player'))
    const ringing = pick(scene, '.cursor')

    return async () => {
      const round = arena.countdown(plan.durationMs)
      let ms: number | null = null
      let cursor = 13
      let holding = false
      let hop = { at: -1e9, from: { x: pawn.x, y: pawn.y }, to: { x: pawn.x, y: pawn.y } }

      const pop = (i: number, t: number) => {
        if (!full.has(i) || t > plan.durationMs || ms !== null) return
        full.delete(i)
        const { x, y } = CELLS[i]
        nodes[i].innerHTML = popped
        arena.sound('pop')
        arena.buzz(9)
        arena.sparks(x, y, ['#ffffff', '#c4e8f7'], 6, 0.45)
        const burst = group(scene, Array.from({ length: 8 }, (_, n) => `<path d="M0-24V-33" transform="rotate(${n * 45})" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`).join(''), pick(scene, '.player'))
        void arena
          .tween(160, (e) => {
            place(burst, x, y, `scale(${(0.8 + 0.4 * e).toFixed(2)})`)
            burst.setAttribute('opacity', (1 - e).toFixed(2))
          })
          .then(() => burst.remove())
        hop = { at: t, from: { x: pawn.x, y: pawn.y }, to: { x, y: y + 9 } }
        if (full.size > 0) return
        ms = Math.max(700, Math.round(t))
        round.finish()
      }
      const move = (dx: number, dy: number) => {
        const { row, x } = CELLS[cursor]
        const next = dx !== 0 ? cursor + dx : -1
        if (dx !== 0 && CELLS[next]?.row === row) cursor = next
        const line = clamp(row + dy, 0, BULLES_ROWS.length - 1)
        if (dy !== 0 && line !== row) cursor = CELLS.map((cell, i) => ({ i, far: cell.row === line ? Math.abs(cell.x - x) : Infinity })).reduce((a, b) => (b.far < a.far ? b : a)).i
        show(ringing, true)
        place(ringing, CELLS[cursor].x, CELLS[cursor].y)
      }
      arena.listen({
        down: ({ x, y }, t) => {
          const near = CELLS.map((cell, i) => ({ i, far: Math.hypot(cell.x - x, cell.y - y) })).reduce((a, b) => (b.far < a.far ? b : a))
          if (near.far <= REACH) pop(near.i, t)
        },
        // Espace tenu crève tout ce que les flèches traversent.
        key: (key, down, t) => {
          if (key === ' ') {
            holding = down
            if (down) pop(cursor, t)
          } else if (down && ARROW_STEPS[key]) {
            move(...ARROW_STEPS[key])
            if (holding) pop(cursor, t)
          }
        },
      })
      arena.loop((t) => {
        const k = clamp((t - hop.at) / 85, 0, 1)
        pawn.lift = 16 * Math.sin(Math.PI * k)
        pawn.tall = k < 1 ? 1.05 : 1 - 0.12 * Math.max(0, 1 - (t - hop.at - 85) / 90)
        pawn.moveTo(mix(hop.from.x, hop.to.x, k), mix(hop.from.y, hop.to.y, k))
      })
      await round.over

      const done = ms as number | null
      return {
        measure: { id: 'bulles', popped: plan.full.length - full.size, ms: done },
        async reveal() {
          show(ringing, false)
          pawn.lift = 0
          pawn.tall = 1
          pawn.moveTo(hop.to.x, hop.to.y)
          if (done === null) {
            // Celles qui restent se gonflent, moqueuses.
            await arena.tween(420, (_, k) => full.forEach((i) => place(nodes[i], CELLS[i].x, CELLS[i].y, `scale(${(1 + 0.12 * Math.sin(3 * Math.PI * k) ** 2).toFixed(3)})`)), linear)
            return
          }
          arena.sound('bell')
          arena.sparks(180, 250, [GOLD, CREAM, '#c4e8f7'], 34, 1)
          const from = { x: pawn.x, y: pawn.y }
          await arena.tween(
            480,
            (e, k) => {
              pawn.size = 1 + 0.7 * e
              pawn.lift = 40 * Math.sin(Math.PI * k)
              pawn.moveTo(mix(from.x, 180, e), mix(from.y, 280, e))
            },
            easeOut
          )
        },
      }
    }
  },
}
