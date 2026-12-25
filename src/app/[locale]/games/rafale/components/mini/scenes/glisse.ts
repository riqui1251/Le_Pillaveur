import {
  SLIDE_BAR,
  SLIDE_BULLSEYE,
  SLIDE_PULL_MAX,
  SLIDE_PULL_MIN,
  SLIDE_START,
  SLIDE_TRIES,
  slideCm,
  slideFlightMs,
  slideTo,
} from '@/lib/rafale/mini/glisse'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import { coaster, peg } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, RED, at, group, linear, pick, pickAll } from '../svg'

const PEGS = [[110, 352], [250, 352]] as const
const [X, Y] = SLIDE_START
const { left, right, top } = SLIDE_BAR
/** Il glisse vite, puis longuement. */
const GLIDE = 2.6
/** Au gong, un pion à peine tiré ne part pas tout seul. */
const READY = 12
/** Au clavier, la force monte puis redescend tant qu'on tient. */
const CHARGE_MS = 1_500

const grain = Array.from({ length: 13 }, (_, i) => {
  const x = left + 16 + i * 21
  return `<path d="M${x} ${top + 4}C${x + 7} 220 ${x - 8} 420 ${x + 3} 1100" stroke="#8a4a22" stroke-width="${i % 3 ? 2 : 3.6}" opacity=".6" fill="none"/>`
}).join('')

/** Glissade : tirer le pion en arrière, le lâcher, l'arrêter sur le sous-bock. */
export const glisse: MiniScene<'glisse'> = {
  demo: 'pull',
  pad: 'none',
  align: 'middle',
  view: [66, 300],
  mount(arena, plan) {
    const { scene } = arena
    const [targetX, targetY] = plan.target
    arena.back.innerHTML =
      `<rect x="${left - 2}" y="${top + 10}" width="${right - left + 16}" height="1100" rx="20" fill="#04130e" opacity=".5"/>` +
      `<rect x="${left - 12}" y="${top - 12}" width="${right - left + 24}" height="1100" rx="18" fill="${GOLD}" stroke="${INK}" stroke-width="3.4"/>` +
      `<rect x="${left}" y="${top}" width="${right - left}" height="1100" rx="8" fill="#b5692f" stroke="${INK}" stroke-width="3"/>` +
      `${grain}<path d="M${left + 26} ${top + 20}L${left + 100} ${top + 20}L${left + 26} 330Z" fill="#fff" opacity=".1"/>`
    scene.innerHTML =
      `${at(targetX, targetY, coaster)}<g class="marks"></g>${PEGS.map(([x, y]) => at(x, y, peg)).join('')}` +
      `<path class="band" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path class="band" fill="none" stroke="${RED}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`
    const marks = pick(scene, '.marks')
    const bands = pickAll(scene, '.band')
    const pawn = arena.mine({ height: 86, x: X, y: Y })
    const stretch = (dx: number, dy: number) => {
      const x = X + dx
      const y = Y + dy
      const d = `M${PEGS[0]}Q${x - 26} ${y + 2} ${x} ${y + 4}Q${x + 26} ${y + 2} ${PEGS[1]}`
      bands.forEach((band) => band.setAttribute('d', d))
    }
    stretch(0, 0)

    return async () => {
      const pulls: [number, number][] = []
      const round = arena.countdown(plan.durationMs)
      const reach = Math.hypot(X - targetX, Y - targetY)
      let pull: [number, number] = [0, 0]
      let grip: [number, number] | null = null
      let charging: number | null = null
      let flying = false
      let closed = false

      const draw = (dx: number, dy: number) => {
        const back = Math.max(0, dy)
        const length = Math.hypot(dx, back)
        const k = length > SLIDE_PULL_MAX ? SLIDE_PULL_MAX / length : 1
        pull = [dx * k, back * k]
        pawn.tilt = pull[0] * 0.16
        pawn.tall = 1 - 0.0011 * Math.min(length, SLIDE_PULL_MAX)
        pawn.moveTo(X + pull[0], Y + pull[1])
        stretch(...pull)
      }

      const fall = async (fromX: number, fromY: number, toX: number, toY: number) => {
        arena.sound('fall')
        const { x, y } = pawn
        const length = Math.hypot(toX - fromX, toY - fromY)
        scene.insertBefore(pawn.node, scene.firstChild)
        await arena.tween(420, (e, k) => {
          pawn.tilt = 260 * k
          pawn.size = 1 - 0.75 * k
          pawn.node.setAttribute('opacity', String(1 - k * k))
          pawn.moveTo(x + ((toX - fromX) / length) * 60 * e, y + ((toY - fromY) / length) * 60 * e)
        })
        arena.float(clamp(x, 60, 300), clamp(y, 70, 300) + 30, arena.text('floor'))
        arena.buzz([30, 30, 30])
      }
      const land = (x: number, y: number, gap: number) => {
        const cm = slideCm(gap)
        if (cm <= 1) {
          arena.sound('bell')
          arena.sparks(targetX, targetY, [GOLD, '#fff2cf'], 24, 0.7)
          arena.float(targetX, targetY - 78, arena.text('bullseye'), GOLD)
          return
        }
        group(marks, `<path d="M${x} ${y}L${targetX} ${targetY}" stroke="${CREAM}" stroke-width="4" stroke-dasharray="2 8" stroke-linecap="round"/>`)
        arena.sound('thud')
        arena.float(x, y - 92, arena.text('cm', { cm }))
      }

      const launch = async () => {
        if (flying) return
        const shot: [number, number] = [Math.round(pull[0] * 10) / 10 + 0, Math.round(pull[1] * 10) / 10 + 0]
        if (Math.hypot(...shot) < SLIDE_PULL_MIN) return draw(0, 0)
        flying = true
        pulls.push(shot)
        const slide = slideTo(plan, shot)
        arena.sound('slide')
        arena.buzz(16)
        const [dx, dy] = pull
        void arena.tween(
          420,
          (_, k) => {
            const spring = -0.35 * Math.cos(k * 22) * (1 - k) ** 2
            stretch(dx * spring, dy * spring)
          },
          linear
        )
        const fromX = X + shot[0]
        const fromY = Y + shot[1]
        // La part du chemin parcourue avant de quitter le comptoir, et celle du temps.
        const edge = Math.min(
          slide.y < top ? (top - fromY) / (slide.y - fromY) : 1,
          slide.x < left ? (left - fromX) / (slide.x - fromX) : 1,
          slide.x > right ? (right - fromX) / (slide.x - fromX) : 1
        )
        const share = 1 - (1 - edge) ** (1 / GLIDE)
        pawn.tall = 1
        await arena.tween(
          slideFlightMs(slide, shot) * share,
          (_, k) => {
            const e = Math.min(edge, 1 - (1 - k * share) ** GLIDE)
            pawn.tilt = shot[0] * 0.16 * (1 - e)
            pawn.moveTo(mix(fromX, slide.x, e), mix(fromY, slide.y, e))
          },
          linear
        )
        if (slide.fallen) await fall(fromX, fromY, slide.x, slide.y)
        else land(slide.x, slide.y, slide.gap)
        if (pulls.length >= SLIDE_TRIES || (!slide.fallen && slide.gap <= SLIDE_BULLSEYE)) {
          await arena.wait(slide.fallen ? 250 : 420)
          flying = false
          return round.finish()
        }
        await arena.wait(360)
        flying = false
        if (closed) return
        if (!slide.fallen) arena.pawn(arena.look, { height: 86, x: slide.x, y: slide.y, shadow: false }, marks).node.setAttribute('opacity', '.38')
        scene.append(pawn.node)
        pawn.node.setAttribute('opacity', '1')
        pawn.size = 1
        pawn.tilt = 0
        pull = [0, 0]
        grip = null
        stretch(0, 0)
        arena.say('again')
        arena.at(arena.time() + 900, () => arena.hush())
        arena.sound('thud')
        await arena.tween(200, (e) => {
          pawn.lift = 70 * (1 - e)
          pawn.draw()
        })
      }

      arena.listen({
        down: ({ x, y }) => {
          if (!flying && !closed) grip = [x - pull[0], y - pull[1]]
        },
        move: ({ x, y }) => {
          if (grip && !flying) draw(x - grip[0], y - grip[1])
        },
        up: () => {
          if (!grip) return
          grip = null
          void launch()
        },
        // Au clavier, la direction est bonne d'avance : il reste à doser.
        key: (key, down, t) => {
          if (key !== ' ') return
          if (down && !flying) charging = t
          if (down || charging === null) return
          charging = null
          void launch()
        },
      })
      arena.loop((t) => {
        if (charging === null || flying) return
        const p = ((t - charging) / CHARGE_MS) % 2
        const force = SLIDE_PULL_MAX * (p < 1 ? p : 2 - p)
        draw(((X - targetX) / reach) * force, ((Y - targetY) / reach) * force)
      })
      await round.over

      closed = true
      if (!flying && pulls.length < SLIDE_TRIES && (grip || charging !== null) && Math.hypot(...pull) > READY) void launch()
      // Le pion lâché au gong finit sa course.
      while (flying) await arena.wait(40)
      return { measure: { id: 'glisse', pulls } }
    }
  },
}
