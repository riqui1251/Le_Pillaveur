import { clamp } from '@/lib/rafale/mini/kit'
import { GLASSES, GLASS_HUSH_MS, glassesListenMs } from '@/lib/rafale/mini/verres'
import { cross } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, PAPER, at, circle, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

const COUNTER = 336
const SPOTS = [55, 138, 222, 305]
const STRIP = 108
const FLOOR = 466
/** Le pion cogne le comptoir de la tête. */
const JUMP = 42
/** Le même verre deux fois dans la foulée : un doigt qui tremble, pas une note. */
const TWICE_MS = 190

type Glass = { color: string; shade: string; tall: number; bowl: string; drink: string; rest: string }
const stem = (from: number, foot: number) => line(`M0 ${from}V-6`, INK, 9) + line(`M0 ${from}V-6`, '#e9f7f5', 4) + inked(`M${-foot} 0C${-foot}-8 ${foot}-8 ${foot} 0Z`, '#e9f7f5', 2.8)
/** Du plus grave au plus aigu. (0, 0) : le milieu de leur pied. */
const ORDER: readonly Glass[] = [
  {
    color: '#d8344a',
    shade: '#96203a',
    tall: 132,
    bowl: 'M-31-132C-38-92-24-58 0-56S38-92 31-132Z',
    drink: 'M-34-104C-34-78-20-59 0-58S34-78 34-104Z',
    rest: stem(-56, 25),
  },
  {
    color: '#f5b021',
    shade: '#c27a0e',
    tall: 146,
    bowl: 'M-17-146C-21-96-15-58 0-54S21-96 17-146Z',
    drink: 'M-19-120C-20-84-13-59 0-56S20-84 19-120Z',
    rest: stem(-54, 22),
  },
  {
    color: '#3cab5e',
    shade: '#1f7440',
    tall: 104,
    bowl: 'M-31-104H31L25-5Q24.5 0 19 0H-19Q-24.5 0-25-5Z',
    drink: 'M-29.5-78H29.5L25-8Q24.5-3 19-3H-19Q-24.5-3-25-8Z',
    rest: '',
  },
  {
    color: '#3f8fe0',
    shade: '#2460a8',
    tall: 122,
    bowl: 'M-39-122H39L0-58Z',
    drink: 'M-29-105H29L0-60Z',
    rest: stem(-60, 24),
  },
]
const drawGlass = ({ color, shade, tall, bowl, drink, rest }: Glass) =>
  rest +
  halo(bowl, 7.5) +
  flat(bowl, '#def3f1') +
  flat(drink, color) +
  `<g clip-path="url(#rfm-drink-${tall})"><rect x="6" y="-150" width="50" height="150" fill="${shade}" opacity=".55"/></g>` +
  inked(bowl, 'none', 3.2) +
  line(`M${bowl.startsWith('M-39') ? -26 : bowl.startsWith('M-17') ? -11 : -22} ${-tall + 12}V${-tall + 34}`, '#fff', 4.5, 'opacity=".9"')

const counter =
  `<rect x="-600" y="${COUNTER + 14}" width="1560" height="100" fill="#1f5a5c" ${ring(3)}/>` +
  Array.from({ length: 19 }, (_, i) => `<rect x="${-592 + i * 84}" y="${COUNTER + 26}" width="68" height="66" rx="6" fill="#27706f" stroke="#164446" stroke-width="3"/>`).join('') +
  `<rect x="-600" y="${COUNTER + 104}" width="1560" height="800" fill="#7b3b2a" ${ring(3)}/>` +
  Array.from({ length: 12 }, (_, i) => `<path d="M${-560 + i * 136} ${COUNTER + 106}V1200" stroke="#5e2a1d" stroke-width="3"/>`).join('') +
  `<rect x="-600" y="${COUNTER}" width="1560" height="16" fill="#fff4d8" ${ring(3)}/>`

/** Verres chantants : les verres jouent un air, le pion le rejoue en cognant dessous. */
export const verres: MiniScene<'verres'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [84, 470],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = counter
    const strip = 34 * plan.notes.length + 18
    scene.innerHTML =
      ORDER.map(({ tall, drink }) => `<clipPath id="rfm-drink-${tall}"><path d="${drink}"/></clipPath>`).join('') +
      `<rect x="${180 - strip / 2}" y="${STRIP - 21}" width="${strip}" height="42" rx="21" fill="${PAPER}" ${ring(3)}/>`
    const dots = plan.notes.map((_, i) => {
      const node = group(scene, circle(11, '#efe3c8', ring(2.6)))
      place(node, 180 + (i - (plan.notes.length - 1) / 2) * 34, STRIP)
      return node
    })
    const glasses = ORDER.map((glass, i) => {
      const node = group(scene, `<g class="glow" opacity="0">${at(0, -glass.tall * 0.55, circle(52, glass.color, 'opacity=".35"') + circle(36, '#fff', 'opacity=".55"'))}</g><g class="glass">${drawGlass(glass)}</g>`)
      place(node, SPOTS[i], COUNTER + 1)
      return { ...glass, glow: pick(node, '.glow'), body: pick(node, '.glass') }
    })
    const cursor = group(scene, `<rect x="-41" y="-154" width="82" height="164" rx="20" fill="none" ${ring(8)}/><rect x="-41" y="-154" width="82" height="164" rx="20" fill="none" stroke="${PAPER}" stroke-width="4"/>`)
    show(cursor, false)
    const pawn = arena.mine({ height: 98, x: 180, y: FLOOR })

    /** Le verre sonne : il s'allume, il tremble, l'onde part. */
    const chime = (glass: number) => {
      const { glow, body, tall, color } = glasses[glass]
      arena.note(glass)
      const wave = group(scene, `<circle r="26" fill="none" stroke="${color}" stroke-width="6"/>`)
      void arena
        .tween(
          380,
          (_, k) => {
            glow.setAttribute('opacity', (1 - k ** 3).toFixed(2))
            body.setAttribute('transform', `rotate(${(arena.calm ? 0 : 7 * Math.sin(k * 26) * (1 - k)).toFixed(2)})`)
            place(wave, SPOTS[glass], COUNTER - tall * 0.62, `scale(${(1 + 1.3 * k).toFixed(2)})`)
            wave.setAttribute('opacity', String(1 - k))
          },
          linear
        )
        .then(() => wave.remove())
    }
    const mark = (i: number, inside: string) => {
      const dot = group(dots[i], inside)
      void arena.tween(150, (e) => dot.setAttribute('transform', `scale(${(1.7 - 0.7 * e).toFixed(2)})`))
    }

    return async () => {
      arena.say('listen')
      for (const [i, glass] of plan.notes.entries()) {
        await arena.until(GLASS_HUSH_MS + i * plan.stepMs)
        // La consigne elle-même : elle s'entend aussi à une table en ligne.
        chime(glass)
        mark(i, circle(5, INK))
      }
      await arena.until(glassesListenMs(plan))
      arena.restart(glassesListenMs(plan))
      arena.say('answer', true)
      dots.forEach((dot) => (dot.lastElementChild as Element).remove())

      const round = arena.countdown(plan.answerMs)
      const taps: [at: number, glass: number][] = []
      let over = false
      let pointed: number | null = null
      const touch = (glass: number, t: number) => {
        const last = taps[taps.length - 1]
        if (over || t > plan.answerMs || (last && last[1] === glass && t - last[0] < TWICE_MS)) return
        taps.push([Math.max(last?.[0] ?? 0, Math.round(t)), glass])
        const i = taps.length - 1
        const right = plan.notes[i] === glass
        arena.hush()
        arena.buzz(right ? 12 : [30, 30, 30])
        const from = pawn.x
        void arena.tween(
          210,
          (_, k) => {
            pawn.lift = JUMP * Math.sin(Math.PI * Math.min(1, 0.32 + k))
            pawn.tilt = 0
            pawn.moveTo(from + (SPOTS[glass] - from) * Math.min(1, k * 3.4), FLOOR)
          },
          linear
        )
        if (right) {
          chime(glass)
          mark(i, circle(11, glasses[glass].color, ring(2.6)))
        } else {
          arena.sound('skip')
          arena.shake(4)
          mark(i, cross)
        }
        if (right && taps.length < plan.notes.length) return
        over = true
        round.finish()
      }
      arena.listen({
        down: ({ x, y }, t) => {
          if (y < 150) return
          const near = SPOTS.map((spot, i) => ({ i, far: Math.abs(x - spot) })).reduce((a, b) => (b.far < a.far ? b : a))
          if (near.far <= 60) touch(near.i, t)
        },
        key: (key, down, t) => {
          if (!down) return
          if (key === ' ') {
            if (pointed !== null) touch(pointed, t)
            return
          }
          const digit = Number(key)
          if (digit >= 1 && digit <= GLASSES) return touch(digit - 1, t)
          if (key !== 'ArrowLeft' && key !== 'ArrowRight') return
          pointed = pointed === null ? 1 : clamp(pointed + (key === 'ArrowLeft' ? -1 : 1), 0, GLASSES - 1)
          show(cursor, true)
          place(cursor, SPOTS[pointed], COUNTER)
        },
      })
      await round.over

      const right = taps.filter(([, glass], i) => glass === plan.notes[i]).length
      return {
        measure: { id: 'verres', taps },
        async reveal() {
          show(cursor, false)
          if (right < plan.notes.length) {
            // Celui qu'il fallait toucher.
            await arena.wait(260)
            return chime(plan.notes[right])
          }
          arena.sparks(180, 200, [GOLD, '#fff2cf', '#3f8fe0', '#d8344a'], 26, 0.8)
          for (const glass of [0, 1, 2, 3]) {
            chime(glass)
            await arena.wait(85)
          }
          await arena.tween(
            360,
            (_, k) => {
              pawn.lift = 34 * Math.sin(Math.PI * k)
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
