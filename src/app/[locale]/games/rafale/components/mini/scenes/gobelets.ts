import { CUPS_COVER_MS, CUPS_GAP_MS, CUPS_HUSH_MS, CUPS_SHOW_MS, cupsShuffleMs } from '@/lib/rafale/mini/gobelets'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import { cup } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, PAPER, easeBoth, easeIn, group, inked, line, linear, pick, place, show } from '../svg'

const SPOTS = [68, 180, 292] as const
const TABLE_Y = 340
const RAISED_Y = 176
const PAWN_Y = 334

const table =
  `<path d="M150 6H210L372 318A222 98 0 0 1-12 318Z" fill="#ffe9a8" opacity=".12"/>${line('M180-900V-30', INK, 4)}` +
  `<g transform="translate(180 0)">${inked('M-44 8C-42-26-20-34 0-34S42-26 44 8Z', '#c8323c', 3.2)}</g>` +
  `<ellipse cx="180" cy="8" rx="44" ry="7" fill="#fff2c4" stroke="${INK}" stroke-width="3"/>` +
  `<ellipse cx="180" cy="338" rx="222" ry="98" fill="#04130e" opacity=".45"/><ellipse cx="180" cy="326" rx="222" ry="98" fill="#1a6049" stroke="${INK}" stroke-width="3.4"/>` +
  `<ellipse cx="180" cy="326" rx="205" ry="87" fill="none" stroke="${GOLD}" stroke-width="3" opacity=".75"/>`

/** Trois gobelets : le pion se cache sous l'un d'eux, on le suit des yeux. */
export const gobelets: MiniScene<'gobelets'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [120, 360],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = table
    scene.innerHTML = '<g class="cursor" style="display:none"></g>'
    const cursor = pick(scene, '.cursor')
    const pawn = arena.mine({ height: 88, x: SPOTS[plan.start], y: PAWN_Y })
    const cups = SPOTS.map((x: number, i) => {
      const node = group(scene, `<ellipse class="under" cx="2" cy="1" rx="44" ry="9" fill="#120804" opacity="0"/><g class="shell">${cup}</g>`)
      return { node, shell: pick(node, '.shell'), under: pick(node, '.under'), x, y: RAISED_Y, tilt: [-13, 8, 14][i] }
    })
    type Cup = (typeof cups)[number]
    const draw = ({ node, shell, x, y, tilt }: Cup) => {
      place(node, x, y)
      shell.setAttribute('transform', `rotate(${tilt.toFixed(1)} 0 -50)`)
    }
    cups.forEach(draw)

    return async () => {
      /** Le gobelet qui se trouve à chaque place. */
      const order = [0, 1, 2]
      await arena.until(CUPS_SHOW_MS)
      await Promise.all(
        cups.map((one, i) => {
          const { tilt } = one
          return arena.tween(
            CUPS_COVER_MS - 45 * (cups.length - 1 - i),
            (e) => {
              one.y = mix(RAISED_Y, TABLE_Y, e)
              one.tilt = tilt * (1 - e)
              draw(one)
            },
            easeIn
          )
        })
      )
      arena.ambient('thud')
      arena.shake(4)
      show(pawn.node, false)
      cups.forEach(({ under }) => under.setAttribute('opacity', '.35'))

      let from = CUPS_SHOW_MS + CUPS_COVER_MS + CUPS_HUSH_MS
      for (const [step, [a, b]] of plan.swaps.entries()) {
        await arena.until(from)
        const front = cups[order[a]]
        const behind = cups[order[b]]
        // Celui qui part de gauche passe devant, l'autre derrière.
        scene.append(front.node)
        arena.ambient('swish')
        await arena.tween(
          plan.stepsMs[step],
          (e, k) => {
            const swing = Math.sin(Math.PI * k)
            front.x = mix(SPOTS[a], SPOTS[b], e)
            behind.x = mix(SPOTS[b], SPOTS[a], e)
            front.y = TABLE_Y + 22 * (b - a) * swing
            behind.y = TABLE_Y - 18 * (b - a) * swing
            front.tilt = 7 * swing
            behind.tilt = -7 * swing
            draw(front)
            draw(behind)
          },
          easeBoth
        )
        ;[order[a], order[b]] = [order[b], order[a]]
        from += plan.stepsMs[step] + CUPS_GAP_MS
      }
      await arena.until(cupsShuffleMs(plan))
      arena.restart(cupsShuffleMs(plan))
      arena.say('where', true)

      const round = arena.countdown(plan.answerMs)
      let chosen: number | null = null
      let ms = 0
      let pointed: number | null = null
      const choose = (spot: number, t: number) => {
        if (chosen !== null) return
        chosen = spot
        ms = Math.min(plan.answerMs, Math.round(t))
        arena.note()
        round.finish()
      }
      arena.listen({
        down: ({ x, y }, t) => {
          if (y < 170 || y > 420) return
          const spot = SPOTS.findIndex((at) => Math.abs(x - at) <= 56)
          if (spot >= 0) choose(spot, t)
        },
        key: (key, down, t) => {
          if (!down) return
          if (key === '1' || key === '2' || key === '3') return choose(Number(key) - 1, t)
          if (key === ' ') {
            if (pointed !== null) choose(pointed, t)
            return
          }
          if (key !== 'ArrowLeft' && key !== 'ArrowRight') return
          pointed = pointed === null ? 1 : clamp(pointed + (key === 'ArrowLeft' ? -1 : 1), 0, 2)
          show(cursor, true)
          cursor.innerHTML = `<ellipse cx="${SPOTS[pointed]}" cy="342" rx="56" ry="18" fill="none" stroke="${PAPER}" stroke-width="5"/>`
        },
      })
      await round.over

      const picked = chosen as number | null
      return {
        measure: { id: 'gobelets', cup: picked, ms },
        async reveal() {
          show(cursor, false)
          pawn.moveTo(SPOTS[plan.end], PAWN_Y)
          const lift = (spot: number) => {
            const one = cups[order[spot]]
            one.under.setAttribute('opacity', '0')
            if (spot === plan.end) show(pawn.node, true)
            return arena.tween(210, (e) => {
              one.y = mix(TABLE_Y, 190, e)
              one.tilt = (spot === 0 ? -14 : 14) * e
              draw(one)
            })
          }
          if (picked !== null) {
            await lift(picked)
            if (picked === plan.end) {
              arena.sound('bell')
              arena.sparks(SPOTS[picked], 290, [GOLD, '#fff2cf'], 18, 0.6)
              return arena.tween(
                360,
                (_, k) => {
                  pawn.lift = 30 * Math.sin(Math.PI * k)
                  pawn.draw()
                },
                linear
              )
            }
            arena.float(SPOTS[picked], 310, arena.text('empty'))
            arena.sound('fall')
            await arena.wait(320)
          }
          await lift(plan.end)
        },
      }
    }
  },
}
