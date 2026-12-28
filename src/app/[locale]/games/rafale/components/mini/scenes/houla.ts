import { HOULA_DROP_MS, HOULA_FASTEST_MS, houlaDrops } from '@/lib/rafale/mini/houla'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import type { MiniKey, MiniScene, MiniTouch } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, easeIn, flat, inked, line, linear, pick, place, ring } from '../svg'

const X = 180
const FLOOR = 418
const TALL = 176
/** Le cerceau tourne à sa taille, et finit à ses pieds. */
const WAIST = FLOOR - TALL * 0.4
const FEET = FLOOR - 8
const HOOP = { rx: 92, ry: 25 }
/** Le compte des tours, au milieu du papier peint. */
const PILL = 182
/** Le temps de poser le doigt : le cerceau ne tombe pas tout de suite. */
const FIRST_MS = 1_900
/** Un tremblement du doigt n'est pas un virage ; un demi-tour sec non plus. */
const STEP = 4
const SHARP = 2.2
const TRAIL_MS = 380

const lamp = (x: number, color: string, shade: string) =>
  `${line(`M${x} -900V44`, INK, 5)}${at(x, 60, `${inked('M-34 22C-34-6-18-20 0-20S34-6 34 22Z', color)}${flat('M12-17C28-10 34 4 34 22H18C24 8 22-8 12-17Z', shade, 'opacity=".7"')}<ellipse cy="22" rx="34" ry="8" fill="#fff3b8" ${ring(3)}/>`)}`
const flower = (x: number, y: number, size: number, petals: string) =>
  at(x, y, `<g transform="scale(${size})">${Array.from({ length: 6 }, (_, i) => `<ellipse cy="-17" rx="10" ry="15" fill="${petals}" ${ring(2.6)} transform="rotate(${i * 60})"/>`).join('')}${circle(9, GOLD, ring(2.6))}</g>`)
const RINGS = ['#e0713c', '#a94818', '#f6e3b4', '#f2a33c']
/** Les grands ronds des années soixante-dix, du plus large au plus petit. */
const wallpaper = Array.from({ length: 20 }, (_, i) => circle(46 * (20 - i), i === 19 ? '#f2a33c' : RINGS[(18 - i) % 4])).join('')
const lounge =
  at(X, PILL, wallpaper) +
  lamp(62, '#e0713c', '#a94818') +
  lamp(298, '#2f9aa0', '#17676c') +
  flower(-90, 200, 1.5, '#f6e3b4') +
  flower(450, 170, 1.7, '#f6e3b4') +
  flower(-180, 320, 1.2, '#e8788a') +
  flower(540, 330, 1.3, '#e8788a') +
  `<rect x="-600" y="${FLOOR - 26}" width="1560" height="900" fill="#7a3b2a" ${ring(3.4)}/>` +
  line(`M-600 ${FLOOR + 40}H960M-600 ${FLOOR + 82}H960`, '#63291c', 4) +
  `<ellipse cx="${X}" cy="${FLOOR + 4}" rx="150" ry="30" fill="#f4c04a" ${ring(3)}/><ellipse cx="${X}" cy="${FLOOR + 4}" rx="116" ry="21" fill="#e0713c"/><ellipse cx="${X}" cy="${FLOOR + 4}" rx="78" ry="12.5" fill="#f6e3b4"/>`

const arc = (front: boolean) => `M${-HOOP.rx} 0A${HOOP.rx} ${HOOP.ry} 0 0 ${front ? 0 : 1} ${HOOP.rx} 0`
const half = (front: boolean) => line(arc(front), CREAM, 19) + line(arc(front), INK, 14) + line(arc(front), RED, 8.5) + line(arc(front), PAPER, 8.5, 'class="stripe" stroke-dasharray="17 23" stroke-linecap="butt"')

/** Houla-hoop : chaque rond du doigt relance le cerceau autour du pion. */
export const houla: MiniScene<'houla'> = {
  demo: 'circle',
  pad: 'none',
  align: 'middle',
  view: [60, 452],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = lounge
    scene.innerHTML =
      `<g class="count"><rect x="-66" y="-29" width="132" height="58" rx="29" fill="${PAPER}" ${ring(3)}/><text class="rfm-caption" text-anchor="middle" y="12" fill="${INK}">0</text></g>` +
      `<g class="hoop">${half(false)}</g><g class="player"></g><g class="hoop">${half(true)}</g><g class="trail" opacity=".85">${line('', INK, 11)}${line('', GOLD, 6)}</g>`
    const count = pick(scene, '.rfm-caption')
    place(pick(scene, '.count'), X, PILL)
    const hoops = Array.from(scene.querySelectorAll<SVGElement>('.hoop'))
    const stripes = Array.from(scene.querySelectorAll<SVGElement>('.stripe'))
    const trail = Array.from(pick(scene, '.trail').children)
    const pawn = arena.mine({ height: TALL, x: X, y: FLOOR }, pick(scene, '.player'))
    /** `turned` : le chemin du doigt, en radians ; `sunk` : 0 à la taille, 1 par terre. */
    const spin = (turned: number, sunk: number) => {
      const sway = 1 - sunk
      const [dx, dy] = [15 * sway * Math.cos(turned), 5 * sway * Math.sin(turned)]
      hoops.forEach((node) => place(node, X + dx, mix(WAIST, FEET, sunk) + dy, `rotate(${(9 * sway * Math.sin(turned)).toFixed(1)})`))
      stripes.forEach((node, i) => node.setAttribute('stroke-dashoffset', ((i ? 1 : -1) * turned * 26).toFixed(1)))
      pawn.tilt = -6 * sway * Math.cos(turned)
      pawn.moveTo(X - 8 * sway * Math.cos(turned), FLOOR)
    }
    const tell = (laps: number) => {
      count.textContent = `${laps} / ${plan.goal}`
    }
    spin(0, 0)
    tell(0)

    return async () => {
      const laps: number[] = []
      const round = arena.countdown(plan.durationMs)
      let points: { x: number; y: number; t: number }[] = []
      let last: { x: number; y: number } | null = null
      let heading: number | null = null
      let turned = 0
      let since = 0
      let shown = 0
      let dropped = 0
      let sunk = 0
      let key: MiniKey | null = null

      const turn = (by: number, t: number) => {
        if (laps.length === plan.goal || t > plan.durationMs) return
        turned += by
        since += by
        const now = Math.round(t)
        if (Math.abs(since) < 2 * Math.PI || now - (laps[laps.length - 1] ?? 0) < HOULA_FASTEST_MS) return
        since -= Math.sign(since) * 2 * Math.PI
        laps.push(now)
        tell(laps.length)
        arena.sound('swish')
        arena.buzz(9)
        if (laps.length % 5 === 0) arena.note(Math.min(3, laps.length / 5 - 1))
        if (laps.length === plan.goal) round.finish()
      }
      const follow = ({ x, y }: MiniTouch, t: number) => {
        points.push({ x, y, t })
        if (!last) return void (last = { x, y })
        const [dx, dy] = [x - last.x, y - last.y]
        if (Math.hypot(dx, dy) < STEP) return
        const now = Math.atan2(dy, dx)
        if (heading !== null) {
          const by = Math.atan2(Math.sin(now - heading), Math.cos(now - heading))
          if (Math.abs(by) < SHARP) turn(by, t)
        }
        heading = now
        last = { x, y }
      }
      arena.listen({
        down: ({ x, y }) => {
          last = { x, y }
          heading = null
          points = []
        },
        move: follow,
        up: () => {
          last = null
          heading = null
        },
        // Au clavier, chaque touche différente fait un demi-tour.
        key: (pressed, down, t) => {
          if (!down || (pressed === key && pressed !== ' ')) return
          key = pressed
          turn(Math.PI, t)
        },
      })
      arena.loop((t, dt) => {
        const from = laps[laps.length - 1] ?? 0
        const patience = laps.length === 0 ? FIRST_MS : HOULA_DROP_MS
        const falling = clamp((t - from) / patience, 0, 1)
        const drops = houlaDrops(plan, laps, Math.min(t, plan.durationMs)).length
        if (drops > dropped) {
          dropped = drops
          arena.sound('fall')
          arena.buzz([30, 30, 50])
          arena.float(X, FLOOR + 62, arena.text('dropped'), '#ffd9d2')
        }
        // Il glisse d'abord doucement, puis d'un coup.
        const goal = falling < 0.45 ? 0 : easeIn((falling - 0.45) / 0.55)
        sunk = goal > sunk ? goal : mix(sunk, goal, 1 - Math.exp(-dt / 55))
        shown += (turned - shown) * (1 - Math.exp(-dt / 40))
        spin(shown, sunk)
        points = points.filter((one) => t - one.t < TRAIL_MS)
        const d = points.length > 2 ? points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') : ''
        trail.forEach((path) => path.setAttribute('d', d))
      })
      await round.over

      return {
        measure: { id: 'houla', laps },
        async reveal() {
          trail.forEach((path) => path.setAttribute('d', ''))
          if (laps.length < plan.goal) {
            const from = sunk
            if (from < 1) arena.sound('fall')
            await arena.tween(260, (e) => spin(shown, from + (1 - from) * e), easeIn)
            return
          }
          arena.sound('bell')
          arena.sparks(X, WAIST - 40, [GOLD, '#fff2cf', RED], 30, 0.9)
          await arena.tween(620, (_, k) => spin(shown + 14 * k, 0), linear)
        },
      }
    }
  },
}
