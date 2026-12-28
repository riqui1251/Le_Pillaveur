import {
  CORRIDOR_FASTEST_MS,
  CORRIDOR_HOME,
  CORRIDOR_START,
  bumpsInto,
  corridorMess,
  corridorRowY,
  corridorWithin,
  type Clutter,
} from '@/lib/rafale/mini/couloir'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import { bubble, snore } from '../drawings'
import { ARROW_STEPS, type MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, at, circle, easeOut, flat, group, halo, inked, line, linear, pick, place, ring } from '../svg'

/** Un doigt rapide saute par-dessus les objets d'une image à l'autre : on refait le chemin à petits pas. */
const STEP = 5
/** Une rangée est derrière lui quand son socle l'a dépassée. */
const PAST = 16
const KEY_SPEED = 0.19
const FALL_MS = 260

const BOTTLE = 'M-10 0V-22C-10-30-4.5-31-4.5-37V-45H4.5V-37C4.5-31 10-30 10-22V0Z'
const VASE = 'M-9 0C-17-9-16-22-6-27V-32H6V-27C16-22 17-9 9 0Z'
const CACTUS = 'M-8-12V-34C-8-46 8-46 8-34V-12Z'
const DUCK = 'M-15-9C-19-20-10-22-5-17C-9-24-5-36 5-35C14-34 15-23 10-18C17-14 18 0 6 0H-6C-11 0-14-4-15-9Z'
const BOWL = 'M-12-44H12C13-31 8-22 0-21S-13-31-12-44Z'
/** Ce qui traîne la nuit. (0, 0) : le milieu de leur pied. */
const CLUTTER: Readonly<Record<Clutter, string>> = {
  bottle: halo(BOTTLE, 6) + inked(BOTTLE, '#3da564', 2.6) + inked('M-9-20H9V-7H-9Z', CREAM, 2) + line('M-6-26V-22', '#c5f0d3', 2.6),
  vase:
    line('M0-30V-46M0-34 6-41', INK, 5.5) + line('M0-30V-46M0-34 6-41', '#5fae5b', 2.4) +
    at(0, -50, [0, 72, 144, 216, 288].map((a) => `<circle r="4.6" cx="0" cy="-5" fill="#ff8fa3" ${ring(1.8)} transform="rotate(${a})"/>`).join('') + circle(3.4, GOLD, ring(1.6))) +
    halo(VASE, 6) + inked(VASE, '#4f8fd9', 2.6) + line('M-10-13C-3-9 3-9 10-13', CREAM, 3),
  cactus:
    halo(CACTUS, 6) + inked('M-8-20C-18-20-18-30-14-34M8-24C18-24 18-32 15-37', 'none', 8) + line('M-8-20C-18-20-18-30-14-34M8-24C18-24 18-32 15-37', '#4fa04c', 3.6) +
    inked(CACTUS, '#4fa04c', 2.6) + line('M-3-36V-16M3-36V-16', '#8fce7c', 1.8, 'stroke-dasharray="3 4"') +
    halo('M-12-14H12L9 0H-9Z', 5) + inked('M-12-14H12L9 0H-9Z', '#d9703f', 2.6),
  clock:
    line('M-8-3-11 0M8-3 11 0', INK, 4.5) + at(0, -17, circle(17, CREAM) + circle(14, '#e8566a', ring(2.6)) + circle(9.5, PAPER, ring(1.8)) + line('M0-6V0L4 3', INK, 2.2)) +
    [-1, 1].map((side) => at(9 * side, -33, `<ellipse rx="6" ry="5" fill="${GOLD}" ${ring(2.2)} transform="rotate(${side * 32})"/>`)).join(''),
  duck: halo(DUCK, 6) + inked(DUCK, '#ffd23f', 2.6) + inked('M10-27L20-24L10-21Z', '#f58a2c', 2.2) + `<circle cx="5" cy="-28" r="2.3" fill="${INK}"/>` + line('M-8-9C-4-5 2-6 5-10', '#d99a10', 2.4),
  glass: line('M0-22V-4', INK, 5.5) + line('M0-22V-4', '#e9f7f5', 2) + inked('M-9 0C-9-5 9-5 9 0Z', '#e9f7f5', 2.4) + halo(BOWL, 6) + inked(BOWL, '#def3f1', 2.6) + flat('M-11.5-35H11.5C10-26 6-22.5 0-22.5S-10-26-11.5-35Z', '#d8344a') + line('M-7-41V-37', '#fff', 2.4),
}

const bed =
  `<g class="frame">${halo('M78 14Q78 0 92 0H268Q282 0 282 14V60H78Z', 8) + inked('M78 14Q78 0 92 0H268Q282 0 282 14V60H78Z', '#a5613a', 3.2) + line('M94 7H200', '#d8996a', 3)}` +
  [138, 222].map((x) => inked(`M${x - 34} 40Q${x - 40} 10 ${x - 22} 12H${x + 22}Q${x + 40} 10 ${x + 34} 40Z`, PAPER, 2.8)).join('') +
  `</g><g class="sleepers"></g>` +
  `<g class="blanket">${halo('M74 46Q74 36 84 36H276Q286 36 286 46V84Q286 92 278 92H82Q74 92 74 84Z', 7) + inked('M74 46Q74 36 84 36H276Q286 36 286 46V84Q286 92 278 92H82Q74 92 74 84Z', '#c8323c', 3.2)}` +
  inked('M74 46Q74 36 84 36H276Q286 36 286 46V54H74Z', CREAM, 2.8) +
  [106, 144, 182, 220, 258].map((x) => at(x, 73, flat('M0-7 7 0 0 7-7 0Z', '#e9707a'))).join('') +
  `</g>`

const room =
  `<path d="M36 120H324V452H36Z" fill="#7a3f63" ${ring(3)}/><path d="M50 134H310V438H50Z" fill="none" stroke="#d99a5b" stroke-width="3" stroke-dasharray="10 8" opacity=".55"/>` +
  `<path d="M-10 20 230 600H400L90 20Z" fill="#c9d4ff" opacity=".1"/>` +
  [-1, 1]
    .map((side) => {
      const x = side < 0 ? -8 : 368
      const far = side < 0 ? -608 : 368
      return `<rect x="${far}" y="-800" width="600" height="2200" fill="#241d3a"/><rect x="${side < 0 ? x - 9 : x}" y="-800" width="9" height="2200" fill="#51447a"/><path d="M${x} -800V1400M${x + side * 9} -800V1400" stroke="${INK}" stroke-width="3"/>`
    })
    .join('')

/** Sans bruit : le pion traverse le salon dans le noir, le doigt le guide de loin. */
export const couloir: MiniScene<'couloir'> = {
  demo: 'path',
  pad: 'none',
  align: 'middle',
  view: [-4, 210],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = room
    scene.innerHTML = `<g class="bed">${bed}</g>`
    const sleeper = arena.pawn(arena.companions[0], { height: 66, x: 138, y: 74, shadow: false }, pick(scene, '.sleepers'))
    sleeper.sleep(true)
    const zzz = group(scene, snore)
    const snoring = (t: number, asleep: boolean) =>
      Array.from(zzz.children).forEach((z, i) => {
        const k = (t / 1_500 + i / 3) % 1
        place(z, 158 + 26 * k, 14 - 30 * k, `scale(${(0.5 + 0.55 * k).toFixed(2)})`)
        z.setAttribute('opacity', asleep ? (Math.sin(Math.PI * k) * 0.95).toFixed(2) : '0')
      })
    snoring(0, true)
    // Du fond vers la porte : ce qui est plus près cache ce qui est derrière.
    const rows = plan.gaps.map((_, row) => ({ y: corridorRowY(row), node: group(scene) })).reverse()
    const things = corridorMess(plan).map((thing) => {
      const row = rows.find(({ y }) => y === corridorRowY(thing.row)) as (typeof rows)[number]
      const node = group(row.node, `<ellipse cx="1" cy="1" rx="13" ry="4.5" fill="#0c0718" opacity=".4"/><g class="body">${CLUTTER[thing.kind]}</g>`)
      place(node, thing.x, thing.y)
      return { ...thing, body: pick(node, '.body'), down: false }
    })
    const [startX, startY] = CORRIDOR_START
    const pawn = arena.mine({ height: 62, x: startX, y: startY })

    return async () => {
      const round = arena.countdown(plan.durationMs)
      let ms: number | null = null
      let passed = 0
      let knocked = 0
      let grab: { x: number; y: number } | null = null
      let walked = 0
      let awakeUntil = -1e9
      const keys = new Set<string>()

      const topple = (thing: (typeof things)[number], from: number) => {
        thing.down = true
        knocked += 1
        const way = Math.sign(thing.x - from) || 1
        arena.sound(thing.kind === 'clock' ? 'bell' : thing.kind === 'duck' ? 'pop' : 'crunch')
        arena.buzz([30, 20, 40])
        arena.shake(4)
        awakeUntil = arena.time() + 700
        void arena.tween(FALL_MS, (e) => thing.body.setAttribute('transform', `translate(${(way * 5 * e).toFixed(1)} ${(-2 * e).toFixed(1)}) rotate(${(way * 82 * e).toFixed(1)})`), easeOut)
      }
      const order = () => {
        const nearer = rows.find(({ y }) => y > pawn.y)
        scene.insertBefore(pawn.node, nearer?.node ?? zzz)
      }
      const walkTo = (x: number, y: number) => {
        const goal = { x: corridorWithin(x), y: clamp(y, CORRIDOR_HOME, 456) }
        const far = Math.hypot(goal.x - pawn.x, goal.y - pawn.y)
        const steps = Math.max(1, Math.ceil(far / STEP))
        const from = { x: pawn.x, y: pawn.y }
        for (let i = 1; i <= steps && ms === null; i += 1) {
          pawn.x = mix(from.x, goal.x, i / steps)
          pawn.y = mix(from.y, goal.y, i / steps)
          for (const thing of things) if (!thing.down && bumpsInto(thing, pawn.x, pawn.y)) topple(thing, pawn.x)
          passed = Math.max(passed, plan.gaps.filter((_, row) => pawn.y <= corridorRowY(row) - PAST).length)
          if (pawn.y > CORRIDOR_HOME) continue
          ms = clamp(Math.round(arena.time()), CORRIDOR_FASTEST_MS, plan.durationMs)
          round.finish()
        }
        walked += far
        pawn.tilt = clamp((goal.x - from.x) * 1.6 + pawn.tilt * 0.6, -14, 14)
        order()
      }

      arena.listen({
        down: ({ x, y }) => {
          grab = { x: x - pawn.x, y: y - pawn.y }
        },
        move: ({ x, y }) => {
          if (!grab || ms !== null) return
          walkTo(x - grab.x, y - grab.y)
          // Arrêté par un mur, il repart dès que le doigt revient.
          grab = { x: x - pawn.x, y: y - pawn.y }
        },
        up: () => {
          grab = null
        },
        key: (key, down) => {
          if (key === ' ') {
            if (down && ms === null) walkTo(pawn.x, pawn.y - 24)
          } else if (down) keys.add(key)
          else keys.delete(key)
        },
      })
      order()
      arena.loop((t, dt) => {
        if (ms === null && keys.size > 0) {
          const [dx, dy] = [...keys].reduce(([a, b], key) => {
            const [c, d] = ARROW_STEPS[key as keyof typeof ARROW_STEPS] ?? [0, 0]
            return [a + c, b + d]
          }, [0, 0])
          if (dx || dy) walkTo(pawn.x + dx * KEY_SPEED * dt, pawn.y + dy * KEY_SPEED * dt)
        }
        pawn.lift = 4.5 * Math.abs(Math.sin(walked / 15))
        pawn.tilt *= Math.exp(-dt / 90)
        pawn.draw()
        const asleep = t >= awakeUntil
        sleeper.sleep(asleep)
        snoring(t, asleep)
      })
      await round.over

      const home = ms as number | null
      const rowsPassed = home === null ? passed : plan.gaps.length
      return {
        measure: { id: 'couloir', ms: home, rows: rowsPassed, knocked },
        async reveal() {
          pawn.tilt = 0
          if (home === null) {
            zzz.remove()
            sleeper.sleep(false)
            arena.view = [-4, Math.max(210, pawn.y + 16)]
            pawn.lift = 0
            pawn.draw()
            place(group(scene, bubble(arena.text('hush'), 92, { aside: true })), 150, 12)
            return
          }
          const from = { x: pawn.x, y: pawn.y }
          await arena.tween(
            360,
            (_, k) => {
              pawn.lift = 46 * Math.sin(Math.PI * k)
              pawn.moveTo(mix(from.x, 222, k), mix(from.y, 74, k))
              if (k > 0.5 && pawn.node.parentNode === scene) pick(scene, '.sleepers').append(pawn.node)
            },
            linear
          )
          arena.sound('thud')
          pawn.sleep(true)
          if (knocked === 0) arena.sparks(222, 20, [GOLD, '#c9d4ff'], 18, 0.5)
        },
      }
    }
  },
}
