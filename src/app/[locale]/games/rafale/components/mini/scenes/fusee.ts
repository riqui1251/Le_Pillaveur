import { FUSEE_MAX_HOLDS, FUSEE_TALL, FUSEE_TOP, fuseeCrossMs, fuseeFlight } from '@/lib/rafale/mini/fusee'
import { mix } from '@/lib/rafale/mini/kit'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, flat, group, halo, inked, line, linear, pick, pickAll, place, ring, show } from '../svg'
import { trackHolds } from './holds'

const GROUND = 430
const CEILING = GROUND - FUSEE_TOP - FUSEE_TALL
const PAWN_X = 96
/** L'écart de chaque siphon au milieu du pion. */
const TANK = 24
const TILE = 92
const SPRAY_MS = 420
/** Le glouglou du siphon. */
const GULP_MS = 90

const GLASS = [
  ['#3da564', '#1f7440'],
  ['#e0952a', '#a8610f'],
  ['#4f8fd9', '#2a5fa3'],
]
/** Une bouteille qui monte jusque-là. (0, 0) : le milieu de sa base. */
function bottle(tall: number, [color, shade]: string[]): string {
  const y = (part: number) => (-tall * part).toFixed(1)
  const body = `M-20 6V${y(0.56)}C-20 ${y(0.7)}-8 ${y(0.7)}-8 ${y(0.8)}V${-tall}H8V${y(0.8)}C8 ${y(0.7)} 20 ${y(0.7)} 20 ${y(0.56)}V6Z`
  return (
    halo(body, 8) +
    inked(body, color, 3) +
    flat(`M7 6V${y(0.8)}H7.5C8 ${y(0.7)} 18.5 ${y(0.7)} 18.5 ${y(0.56)}V6Z`, shade, 'opacity=".7"') +
    (tall > 76 ? inked(`M-20 ${y(0.44)}H20V${y(0.16)}H-20Z`, CREAM, 2.6) + at(0, -tall * 0.3, circle(6.5, RED)) : '') +
    line(`M-13 ${y(0.52)}V${y(0.46)}`, '#fff', 4, 'opacity=".85"') +
    inked(`M-10.5 ${-tall}H10.5V${-tall + 10}H-10.5Z`, GOLD, 2.6)
  )
}
/** La lampe pendue. (0, 0) : le milieu de son bord bas. */
const SHADE = 'M-29 0C-27-21-14-31 0-31S27-21 29 0Z'
const lamp =
  line('M0-34V-900', INK, 4) +
  `<ellipse cy="0" rx="14" ry="9" fill="#ffe99a" ${ring(2.6)}/>` +
  halo(SHADE, 8) +
  inked(SHADE, RED, 3) +
  flat('M10-29C22-26 26-14 27.5-1.5H13C16-12 15-22 10-29Z', '#841a2a', 'opacity=".7"') +
  line('M-19-9C-17-17-13-22-8-24', '#ff9d96', 4) +
  inked('M-6-30V-38H6V-30Z', '#8d97a3', 2.6)
const bonus = circle(18, '#ffffff', 'opacity=".4"') + circle(18, 'none', 'stroke="#fff" stroke-width="4"') + flat('M0-10 3-3 10-3 4.5 1.5 6.5 9 0 4.5-6.5 9-4.5 1.5-10-3-3-3Z', GOLD, ring(2)) + line('M-11-9C-9-12-6-14-3-14.5', '#fff', 3.5)

const tank = halo('M-10-8V-34C-10-43-6-47 0-47S10-43 10-34V-8Z', 6) + inked('M-10-8V-34C-10-43-6-47 0-47S10-43 10-34V-8Z', '#a9dcea', 2.6) + flat('M3-9V-46C8-44 9-40 9-34V-9Z', '#6db3cd', 'opacity=".8"') + inked('M-7-10H7L10 1H-10Z', '#c3cad3', 2.4) + line('M-5-37V-22', '#fff', 3)
const foam = flat('M-8 0C-9 12-4 16 0 26C4 16 9 12 8 0Z', PAPER, 'stroke="#f3a9b8" stroke-width="2"')

const bar = (() => {
  const xs = Array.from({ length: 24 }, (_, i) => -500 + i * TILE)
  const tiles = (y: number) =>
    `<g class="tiles">${xs.map((x, i) => `<rect x="${x + 7}" y="${y}" width="${TILE - 14}" height="46" rx="6" fill="${i % 2 ? '#8f3150' : '#bb4f70'}" stroke="#7a2742" stroke-width="3"/>`).join('')}</g>`
  const beam =
    `<rect x="-600" y="-900" width="1560" height="${900 + CEILING - 6}" fill="#a63f5f" ${ring(3.4)}/>${tiles(CEILING - 82)}<rect x="-600" y="${CEILING - 22}" width="1560" height="16" fill="#fff4d8" ${ring(3)}/>`
  const floor =
    `<rect x="-600" y="${GROUND}" width="1560" height="900" fill="#a63f5f" ${ring(3.4)}/>${tiles(GROUND + 28)}` +
    `<rect x="-600" y="${GROUND}" width="1560" height="15" fill="#fff4d8" ${ring(3)}/>`
  return { beam, floor }
})()
const bubbles = Array.from({ length: 26 }, (_, i) => at(-520 + i * 92, 112 + ((i * 73) % 270), circle(12 + ((i * 7) % 20), 'none', 'stroke="#fff" stroke-width="5" opacity=".34"'))).join('')

/** Fusée à bulles : un siphon dans le dos, le pion monte tant qu'on tient. */
export const fusee: MiniScene<'fusee'> = {
  demo: 'hold',
  pad: 'one',
  align: 'bottom',
  view: [CEILING - 20, GROUND + 14],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = `<g class="far">${bubbles}</g>`
    scene.innerHTML = `<g class="gates"></g>${bar.beam}${bar.floor}<g class="spray"></g><g class="rider"></g>`
    const far = pick(arena.back, '.far')
    const tiles = pickAll(scene, '.tiles')
    const gates = plan.gates.map(({ atMs, low }, i) => {
      const node = group(pick(scene, '.gates'), `<g class="bottle">${bottle(low, GLASS[i % GLASS.length])}</g>${at(0, -low - plan.open, `<g class="lamp">${lamp}</g>`)}${at(0, -low - plan.open / 2, `<g class="bonus">${bonus}</g>`)}`)
      show(node, false)
      return { atMs, middle: GROUND - low - plan.open / 2, node, bottle: pick(node, '.bottle'), lamp: pick(node, '.lamp'), bonus: pick(node, '.bonus'), bumpedAt: null as number | null, cleared: false }
    })
    const rider = pick(scene, '.rider')
    rider.innerHTML = `<g class="mine">${[-TANK, TANK].map((x) => at(x, -9, `<g class="foam" style="display:none">${foam}</g><g transform="scale(.84)">${tank}</g>`)).join('')}</g>`
    const foams = Array.from(rider.querySelectorAll<SVGElement>('.foam'))
    const pawn = arena.mine({ height: 72, shadow: false }, rider)
    const drops = Array.from({ length: 28 }, () => ({ node: group(pick(scene, '.spray'), circle(5.5, PAPER, 'stroke="#f3a9b8" stroke-width="2"')), born: -1e9, x: 0, y: 0, drift: 0 }))
    drops.forEach(({ node }) => show(node, false))
    const fly = (altitude: number, speed: number) => place(rider, PAWN_X, GROUND - altitude, `rotate(${(-speed * 0.045).toFixed(1)})`)
    fly(fuseeFlight(plan, [], 0).y, 0)

    return async () => {
      arena.countdown(plan.durationMs)
      const over = arena.until(plan.durationMs)
      const { holds, kept } = trackHolds(arena, plan.durationMs, FUSEE_MAX_HOLDS)
      let sprayed = 0
      let gulpAt = -1e9
      let hurtAt = -1e9
      let pouring = false
      let altitude = 0

      arena.loop((t) => {
        const flight = fuseeFlight(plan, holds, Math.min(t, plan.durationMs))
        altitude = flight.y
        const feet = GROUND - flight.y
        const since = t - hurtAt
        fly(flight.y, flight.speed)
        pawn.tilt = since < 360 ? 13 * Math.sin(since / 24) * (1 - since / 360) : 0
        pawn.draw()
        foams.forEach((node) => {
          show(node, flight.held)
          node.setAttribute('transform', `scale(1 ${(0.8 + 0.4 * Math.abs(Math.sin(t / 26))).toFixed(2)})`)
        })
        if (flight.held && t - gulpAt > GULP_MS) {
          gulpAt = t
          pouring = true
          arena.pour(flight.y / FUSEE_TOP)
        } else if (!flight.held && pouring) {
          pouring = false
          arena.pour(null)
        }
        if (flight.held && t >= sprayed) {
          sprayed = t + (arena.calm ? 90 : 32)
          const drop = drops.reduce((a, b) => (b.born < a.born ? b : a))
          const side = Math.round(t / 32) % 2 ? -TANK : TANK
          Object.assign(drop, { born: t, x: PAWN_X + side, y: feet, drift: 14 * Math.sin(t * 1.7) })
        }
        for (const drop of drops) {
          const k = (t - drop.born) / SPRAY_MS
          show(drop.node, k >= 0 && k < 1)
          if (k >= 0 && k < 1) place(drop.node, drop.x + drop.drift * k - 60 * k, Math.min(GROUND - 4, drop.y + 90 * k), `scale(${(1.1 - 0.8 * k).toFixed(2)})`)
        }
        if (!arena.calm) place(far, -((t * plan.pace * 0.25) % 92), 0)
        for (const row of tiles) place(row, -((t * plan.pace) % (2 * TILE)), 0)

        gates.forEach((gate, i) => {
          const x = PAWN_X + (gate.atMs - t) * plan.pace
          show(gate.node, x > -90 && x < 780)
          if (x <= -90 || x >= 780) return
          place(gate.node, x, GROUND)
          const bump = flight.bumps[i]
          if (bump !== null && gate.bumpedAt === null) {
            gate.bumpedAt = t
            hurtAt = t
            show(gate.bonus, false)
            arena.sound('bump')
            arena.buzz([30, 30, 40])
            arena.shake(6)
            arena.float(PAWN_X + 8, feet - 84, arena.text('ouch'), '#ffd9d2')
          } else if (bump === null && !gate.cleared && t > gate.atMs + fuseeCrossMs(plan)) {
            gate.cleared = true
            show(gate.bonus, false)
            arena.sound('pop')
            arena.sparks(x, gate.middle, [GOLD, '#fff2cf', '#ffffff'], 12, 0.6)
          }
          if (gate.bumpedAt === null) return
          const swing = (t - gate.bumpedAt) / 700
          const angle = swing < 1 ? 9 * Math.sin(swing * 16) * (1 - swing) : 0
          gate.lamp.setAttribute('transform', `rotate(${angle.toFixed(1)} 0 -240)`)
          gate.bottle.setAttribute('transform', `rotate(${(angle * 0.8).toFixed(1)})`)
        })
      })
      await over

      return {
        measure: { id: 'fusee', holds: kept() },
        async reveal(points) {
          arena.pour(null)
          foams.forEach((node) => show(node, false))
          drops.forEach(({ node }) => show(node, false))
          pawn.tilt = 0
          pawn.draw()
          const from = altitude
          if (points === 100) {
            arena.sound('bell')
            arena.sparks(PAWN_X, GROUND - from - 40, [GOLD, '#fff2cf'], 26, 0.7)
            await arena.tween(440, (_, k) => place(rider, PAWN_X, GROUND - from - 40 * Math.sin(Math.PI * k), `rotate(${(360 * k).toFixed(0)} 0 -34)`), linear)
          }
          await arena.tween(300, (_, k) => fly(mix(from, 0, k * k), 0), linear)
        },
      }
    }
  },
}
