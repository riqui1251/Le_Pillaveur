import { POUR_LAST_MS, POUR_SHORTEST_MS, POUR_TAIL_MS, pourLevel } from '@/lib/rafale/mini/pression'
import { PINT_TALL, beerTap, pintBack, pintFilled, pintFront, pintHalfWidth, tapLever } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, PAPER, at, inked, pick, pickAll } from '../svg'

const BASE_Y = 448
const SPOUT_Y = 252
const LEVER = 'translate(180 186)'
const MARK = '#ff5a4e'
/** Le glouglou. */
const GULP_MS = 90

/** Au trait : tenir pour servir, lâcher quand la bière arrive au trait. */
export const pression: MiniScene<'pression'> = {
  demo: 'hold',
  pad: 'one',
  align: 'middle',
  view: [84, 462],
  mount(arena, plan) {
    const { scene } = arena
    const markY = BASE_Y - plan.mark * PINT_TALL
    const half = pintHalfWidth(plan.mark)
    const across = `M${180 - half - 5} ${markY}H${180 + half + 5}`
    arena.back.innerHTML =
      `<rect x="-600" y="452" width="1560" height="700" fill="#8a4a26"/><rect x="-600" y="446" width="1560" height="14" fill="#dfe6e4" stroke="${INK}" stroke-width="3"/>` +
      `<path d="M-600 451H960" stroke="#fff" stroke-width="3" opacity=".85"/>${at(180, BASE_Y, beerTap)}`
    scene.innerHTML =
      `<g class="lever" transform="${LEVER}">${tapLever}</g>${at(180, BASE_Y, pintBack)}` +
      `<rect class="jet" x="173" y="${SPOUT_Y}" width="14" height="0" rx="6" fill="#f0a52c"/><rect class="jet" x="176" y="${SPOUT_Y}" width="4.5" height="0" rx="2" fill="#ffd98a"/>` +
      `<g class="beer" transform="translate(180 ${BASE_Y})"></g>${at(180, BASE_Y, pintFront)}<g class="spill"></g>` +
      `<path d="${across}" stroke="${INK}" stroke-width="7.5"/><path d="${across}" stroke="${MARK}" stroke-width="4"/>` +
      at(180 + half + 6, markY, inked('M0 0L16-11V11Z', MARK, 2.8)) +
      at(180 - half - 6, markY, inked('M0 0L-16-11V11Z', MARK, 2.8))
    const lever = pick(scene, '.lever')
    const jets = pickAll(scene, '.jet')
    const beer = pick(scene, '.beer')
    const pawn = arena.mine({ height: 118, y: -23, shadow: false }, lever)
    const fill = (level: number, foam: number) => {
      beer.innerHTML = pintFilled(Math.min(level, 1.02), foam)
    }

    return async () => {
      const round = arena.countdown(plan.durationMs)
      let from: number | null = null
      let ms: number | null = null
      let pulled = 0
      let gulpAt = 0
      const stop = (t: number, held: number) => {
        ms = Math.min(plan.durationMs, Math.max(POUR_SHORTEST_MS, Math.round(held)))
        arena.pour(null)
        return t
      }
      let stoppedAt = 0
      arena.press({
        down: (t) => {
          if (ms !== null || from !== null) return
          from = t
          arena.pour(0)
          arena.buzz(12)
        },
        up: (t) => {
          if (from === null || ms !== null) return
          if (t - from < POUR_SHORTEST_MS) {
            from = null
            return arena.pour(null)
          }
          stoppedAt = stop(t, t - from)
          arena.at(t + POUR_LAST_MS, round.finish)
        },
      })
      arena.loop((t, dt) => {
        const open = from !== null && ms === null
        pulled += ((open ? 1 : 0) - pulled) * (1 - Math.exp(-dt / 45))
        lever.setAttribute('transform', `${LEVER} rotate(${(-24 * pulled).toFixed(1)})`)
        pawn.tilt = 10 * pulled + (open ? Math.sin(t / 45) * 1.6 : 0)
        pawn.draw()
        // Ce qui est encore en l'air n'est compté qu'à son arrivée dans le verre.
        const poured = from === null ? 0 : ms === null ? t - from : Math.min(ms + POUR_TAIL_MS, t - from)
        const level = from === null ? 0 : Math.max(0, pourLevel(plan, Math.max(-POUR_TAIL_MS, poured - POUR_TAIL_MS)))
        const running = open || (ms !== null && t - stoppedAt < 100)
        const surface = BASE_Y - Math.min(1, level) * PINT_TALL
        jets.forEach((jet) => {
          jet.setAttribute('height', String(running ? Math.max(0, surface - SPOUT_Y) : 0))
          jet.setAttribute('transform', `translate(${running ? (Math.sin(t / 22) * 0.8).toFixed(1) : 0} 0)`)
        })
        fill(level, level <= 0 ? 0 : 8 + 9 * pulled)
        if (!open || from === null) return
        if (t - gulpAt > GULP_MS) {
          gulpAt = t
          arena.pour(Math.min(1, level))
        }
        if (level > 1.02) {
          stoppedAt = stop(t, t - from)
          round.finish()
        }
      })
      await round.over

      // Encore tenu au gong : le robinet se ferme tout seul.
      if (from !== null && ms === null) stop(plan.durationMs, plan.durationMs - from)
      const held = ms as number | null
      return {
        measure: { id: 'pression', ms: held },
        async reveal(points) {
          lever.setAttribute('transform', LEVER)
          pawn.tilt = 0
          pawn.draw()
          jets.forEach((jet) => jet.setAttribute('height', '0'))
          if (held === null) return
          const level = pourLevel(plan, held)
          if (level > 1) {
            arena.sound('splash')
            arena.buzz([30, 30, 30])
            const spill = pick(scene, '.spill')
            return arena.tween(520, (e) => {
              fill(1.02, 6)
              const left = 322 + 50 * e
              const right = 322 + 78 * e
              spill.innerHTML = inked(
                `M126 300C117 287 126 273 139 276C143 257 167 254 177 266C187 250 213 254 215 272C231 269 242 287 234 300V${right}A8 8 0 0 1 218 ${right}V316Q210 304 200 312Q188 322 176 312Q164 304 156 313Q150 318 142 314V${left}A8 8 0 0 1 126 ${left}Z`,
                PAPER
              )
            })
          }
          fill(level, 9)
          if (points < 90) return
          arena.sound('bell')
          arena.sparks(180, BASE_Y - level * PINT_TALL, [GOLD, '#fff2cf'], 22, 0.6)
        },
      }
    }
  },
}
