import { ARTIFICE_FUSE_MS, ARTIFICE_GROUND, ARTIFICE_LIFE, rocketAt, rocketBloom } from '@/lib/rafale/mini/artifice'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import type { MiniScene } from '../mini-arena'
import { CREAM, INK, RED, at, circle, easeOut, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

const REACH = 64
/** Un peu avant son départ, elle pointe déjà le nez hors de son tube. */
const READY_MS = 460
const ROOF = 470
/** L'anneau se referme sur la fusée à l'instant où elle est tout en haut. */
const WIDE = 62

const PAINTS = [
  ['#ff6f7d', '#ffd1a8'],
  ['#ffd24a', '#fff6cf'],
  ['#62d6c8', '#d9fff4'],
  ['#c493ff', '#ffe0ff'],
  ['#ff9a3c', '#ffe27a'],
]
/** Une fusée debout, le milieu en (0, 0). */
const rocket = (color: string) =>
  `${line('M7 10V46', INK, 6)}${line('M7 10V46', '#d9a05c', 2.8)}${halo('M-9-12C-9-20-4-28 0-33C4-28 9-20 9-12V20H-9Z', 7)}` +
  `${inked('M-9-12H9V20H-9Z', color, 2.8)}${flat('M-9-3H9V5H-9Z', CREAM)}${inked('M-11-12C-9-20-4-28 0-33C4-28 9-20 11-12Z', RED, 2.8)}<g class="flame">${flat('M-6 21C-9 30-3 34 0 44C3 34 9 30 6 21Z', '#ffb52e')}</g>`
const flower = ([color, pale]: readonly string[]) =>
  `<circle r="70" fill="${color}" opacity=".16"/>` +
  Array.from({ length: 16 }, (_, i) => {
    const long = i % 2 ? 1 : 0.68
    return `<g transform="rotate(${i * 22.5})">${line(`M0 ${-24 * long}V${-66 * long}`, i % 2 ? color : pale, 6)}<circle cy="${-84 * long}" r="${i % 2 ? 6 : 4.4}" fill="${i % 2 ? pale : color}"/></g>`
  }).join('') +
  circle(9, '#fff')

const house = (x: number, wide: number, tall: number, roof: number) =>
  `<path d="M${x} 480V${ARTIFICE_GROUND - tall}L${x + wide / 2} ${ARTIFICE_GROUND - tall - roof}L${x + wide} ${ARTIFICE_GROUND - tall}V480Z" fill="#141d42"/>` +
  [0.28, 0.62].map((k, i) => ((x + i) % 3 ? `<rect x="${x + wide * k - 5}" y="${ARTIFICE_GROUND - tall + 14}" width="10" height="13" rx="2" fill="#ffd36b"/>` : '')).join('')
const night =
  Array.from({ length: 70 }, (_, i) => `<circle cx="${((i * 211) % 1500) - 580}" cy="${((i * 97) % 760) - 380}" r="${1.4 + (i % 3) * 0.7}" fill="#fff" opacity="${0.35 + (i % 4) * 0.15}"/>`).join('') +
  at(302, 74, flat('M9-26A27 27 0 1 0 26 9A22 22 0 1 1 9-26Z', '#fff0bd')) +
  [[-580, 90, 70, 30], [-470, 70, 110, 0], [-380, 120, 60, 40], [-240, 80, 96, 26], [-150, 90, 54, 34], [-50, 66, 84, 0], [22, 84, 46, 34], [112, 58, 74, 0], [176, 92, 40, 38], [274, 62, 82, 0], [342, 96, 52, 36], [450, 74, 100, 0], [530, 110, 60, 40], [650, 80, 92, 28], [740, 120, 56, 36], [870, 100, 84, 0]]
    .map(([x, wide, tall, roof]) => house(x, wide, tall, roof))
    .join('')
/** La rampe des tubes, au bord du toit. */
const ramp =
  Array.from({ length: 53 }, (_, i) => `<rect x="${-598 + i * 30}" y="${ARTIFICE_GROUND - 8}" width="20" height="34" rx="4" fill="${i % 2 ? '#c8504a' : '#e0a52c'}" ${ring(2.8)}/>`).join('') +
  `<rect x="-600" y="${ARTIFICE_GROUND + 14}" width="1560" height="13" rx="2" fill="#a5613a" ${ring(3)}/>` +
  `<rect x="-600" y="${ARTIFICE_GROUND + 27}" width="1560" height="900" fill="#3b2a4f" ${ring(3)}/>` +
  line(`M-600 ${ARTIFICE_GROUND + 66}H960M-600 ${ARTIFICE_GROUND + 100}H960`, '#523c6b', 4)

/** Feu d'artifice : le pion allume les mèches, le doigt fait éclater chaque fusée tout en haut. */
export const artifice: MiniScene<'artifice'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [56, 472],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = night
    scene.innerHTML = `<g class="flowers"></g><g class="rockets"></g>${ramp}<g class="player"></g>`
    const rockets = plan.rockets.map((one, i) => {
      const node = group(pick(scene, '.rockets'), `<circle class="ring" fill="none" stroke="#fff3b8" stroke-width="4" stroke-dasharray="9 7"/><g class="body">${rocket(PAINTS[i % PAINTS.length][0])}</g>`)
      show(node, false)
      return { one, node, body: pick(node, '.body'), ring: pick(node, '.ring'), flame: pick(node, '.flame'), gone: false, flown: false }
    })
    const beside = (x: number) => x + (x < 180 ? 30 : -30)
    const pawn = arena.mine({ height: 84, x: beside(plan.rockets[0].x), y: ROOF }, pick(scene, '.player'))
    const match = group(pick(scene, '.player'), `${line('M0 0 10-20', INK, 7)}${line('M0 0 10-20', '#e9c48a', 3.4)}<g class="fire">${flat('M4-20C0-30 9-36 11-46C16-36 21-30 16-20Z', '#ffb52e', ring(2.4))}</g>`)
    match.setAttribute('class', 'mine')
    const carry = () => place(match, pawn.x + (pawn.x < 180 ? -28 : 28), pawn.y - 34 - pawn.lift, `scale(${pawn.x < 180 ? -1 : 1} 1)`)
    carry()

    return async () => {
      const lit: (number | null)[] = plan.rockets.map(() => null)
      const over = arena.until(plan.durationMs)
      arena.countdown(plan.durationMs)

      const pop = (i: number, t: number) => {
        const { one, node } = rockets[i]
        const ms = Math.round(t - one.atMs)
        const bloom = rocketBloom(plan, ms)
        const { x, y } = rocketAt(plan, one, t)
        lit[i] = ms
        show(node, false)
        arena.sound(bloom > 0.6 ? 'boom' : 'pop')
        arena.buzz(bloom > 0.6 ? 26 : 10)
        if (bloom >= 0.8) arena.note(i % 4)
        const paint = PAINTS[i % PAINTS.length]
        arena.sparks(x, y, paint, Math.round(26 * bloom), bloom)
        const bright = group(pick(scene, '.flowers'), flower(paint))
        const size = mix(0.3, 1.12, (bloom - 0.3) / 0.7)
        void arena
          .tween(
            1_050,
            (_, k) => {
              place(bright, x, y + 26 * k * k, `rotate(${(8 * k).toFixed(1)}) scale(${(size * easeOut(clamp(k * 2.6, 0, 1))).toFixed(3)})`)
              bright.setAttribute('opacity', clamp(2 * (1 - k), 0, 1).toFixed(2))
            },
            linear
          )
          .then(() => bright.remove())
      }
      const flying = (t: number) =>
        rockets.flatMap(({ one }, i) => {
          const ms = Math.round(t - one.atMs)
          return lit[i] === null && ms >= ARTIFICE_FUSE_MS && ms < Math.floor(plan.riseMs * ARTIFICE_LIFE) ? [{ i, ...rocketAt(plan, one, t) }] : []
        })
      arena.listen({
        down: ({ x, y }, t) => {
          const [near] = flying(t)
            .map((one) => ({ ...one, far: Math.hypot(one.x - x, one.y - y) }))
            .filter(({ far }) => far <= REACH)
            .sort((a, b) => a.far - b.far)
          if (near) pop(near.i, t)
        },
        key: (key, down, t) => {
          if (!down) return
          // Au clavier, celle qui est le plus près de son sommet.
          const [near] = flying(t).sort((a, b) => Math.abs(1 - a.k) - Math.abs(1 - b.k))
          if (near) pop(near.i, t)
        },
      })
      arena.loop((t, dt) => {
        rockets.forEach((one, i) => {
          if (one.gone || lit[i] !== null) return
          const { x, y, k } = rocketAt(plan, one.one, Math.max(t, one.one.atMs))
          if (t < one.one.atMs - READY_MS) return
          show(one.node, true)
          if (k >= ARTIFICE_LIFE) {
            one.gone = true
            arena.puff(x, y, 6, '#8d93b8', 0.6)
            show(one.node, false)
            return
          }
          if (t >= one.one.atMs && !one.flown) {
            one.flown = true
            arena.ambient('whoosh')
          }
          const waiting = t < one.one.atMs
          place(one.node, x, y + (waiting ? 10 : 0))
          // Passé le sommet, elle pique du nez.
          one.body.setAttribute('transform', `rotate(${(k <= 1 ? 0 : 170 * easeOut(clamp((k - 1) * 3, 0, 1))).toFixed(0)}) scale(${k > 0.9 && k < 1.09 ? 1.14 : 1})`)
          show(one.flame, !waiting && k < 1)
          one.flame.setAttribute('transform', arena.calm ? '' : `translate(0 ${(21 - 21 * (1 + 0.25 * Math.sin(t / 24))).toFixed(1)}) scale(1 ${(1 + 0.25 * Math.sin(t / 24)).toFixed(2)})`)
          show(one.ring, !waiting && k > 0.28 && k < 1.1)
          one.ring.setAttribute('r', (36 + WIDE * Math.max(0, 1 - k)).toFixed(1))
          one.ring.setAttribute('opacity', clamp((k - 0.28) * 3, 0, 1).toFixed(2))
          one.ring.setAttribute('stroke', k > 0.9 ? '#8ff0a0' : '#fff3b8')
        })
        // Il court d'une mèche à l'autre.
        const next = plan.rockets.find(({ atMs }) => atMs > t) ?? plan.rockets[plan.rockets.length - 1]
        const gap = beside(next.x) - pawn.x
        const step = clamp(gap, -0.42 * dt, 0.42 * dt)
        const running = Math.abs(gap) > 2
        pawn.lift = running ? 9 * Math.abs(Math.sin(t / 48)) : 0
        pawn.tilt = running ? Math.sign(gap) * 7 : 0
        pawn.moveTo(pawn.x + step, ROOF)
        carry()
      })
      await over

      return {
        measure: { id: 'artifice', lit },
        async reveal(points) {
          rockets.forEach(({ node }) => show(node, false))
          pawn.tilt = 0
          pawn.lift = 0
          pawn.draw()
          carry()
          if (points < 90) return
          // Le bouquet final.
          arena.sound('bell')
          const last = [[84, 150], [180, 108], [278, 158]].map(([x, y], i) => {
            const node = group(pick(scene, '.flowers'), flower(PAINTS[i]))
            place(node, x, y, 'scale(0)')
            arena.sparks(x, y, PAINTS[i], 16, 0.8)
            return { node, x, y }
          })
          await arena.tween(700, (e) => {
            last.forEach(({ node, x, y }, i) => place(node, x, y, `scale(${(0.95 * easeOut(clamp(e * 1.6 - i * 0.25, 0, 1))).toFixed(3)})`))
            pawn.lift = 34 * Math.abs(Math.sin(2 * Math.PI * e))
            pawn.draw()
            carry()
          }, linear)
        },
      }
    }
  },
}
