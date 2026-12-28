import { JACKPOT_FACES, JACKPOT_GAP_MS, JACKPOT_REELS, reelAt, reelFace } from '@/lib/rafale/mini/jackpot'
import { mix } from '@/lib/rafale/mini/kit'
import { cross, tick } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, easeOut, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

const COLUMNS = [82, 180, 278]
/** La hauteur d'une case, et la ligne où elles s'arrêtent. */
const CELL = 84
const LINE_Y = 246
const TOP = 122
const SNAP_MS = 150

/** Les six images qu'on ne veut pas, le milieu en (0, 0). */
const FACES = [
  // Deux cerises.
  `${line('M-13 10C-12-8-4-20 8-27C10-16 14-6 15 6', INK, 7)}${line('M-13 10C-12-8-4-20 8-27C10-16 14-6 15 6', '#4d8a2c', 3)}${inked('M8-27C16-35 27-33 30-26C22-21 14-21 8-27Z', '#5aa73d', 2.6)}` +
    [[-13, 15], [15, 13]].map(([x, y]) => at(x, y, `${circle(13, '#e0363c', ring(3))}${line('M-6-3C-5-6-3-7-1-7', '#fff', 3)}`)).join(''),
  // Un citron.
  `<g transform="rotate(-18)">${inked('M-31 0C-24-6-22-20 0-20S24-6 31 0C24 6 22 20 0 20S-24 6-31 0Z', '#fbd934')}${flat('M6-19C22-14 24-4 29 0C23 6 22 19 0 19C14 12 16-8 6-19Z', '#dda812', 'opacity=".7"')}${line('M-16-6C-13-11-9-13-4-14', '#fff', 4)}</g>`,
  // Une cloche.
  `${inked('M-26 16C-18 8-21-24 0-24S18 8 26 16Z', GOLD)}${flat('M6-23C20-20 17 6 24 15H8C14 4 12-14 6-23Z', '#b9741a', 'opacity=".65"')}${circle(5, GOLD, `${ring(2.6)} cy="-27"`)}${circle(6, '#8a4a26', `${ring(2.8)} cy="20"`)}${line('M-11-6C-10-12-7-15-3-16', '#fff', 4)}`,
  // Un trèfle.
  `${line('M0 4C2 16 7 22 13 26', INK, 9)}${line('M0 4C2 16 7 22 13 26', '#3c7d2b', 4)}${[0, 90, 180, 270].map((turn) => `<g transform="rotate(${turn + 45})">${inked('M0 0C-16-6-15-26-5-26C-1-26 0-23 0-21C0-23 1-26 5-26C15-26 16-6 0 0Z', '#4fae4e', 2.8)}</g>`).join('')}`,
  // Une étoile.
  `${inked('M0-28 8.2-9.6 28-8.6 12.8 4.6 17.8 24 0 13.4-17.8 24-12.8 4.6-28-8.6-8.2-9.6Z', '#ff9a2b')}${line('M-15-3-6-4-2-13', '#fff', 3.4)}`,
  // Un diamant.
  `${inked('M-18-20H18L29-5 0 26-29-5Z', '#6fd0e8')}${flat('M0 26 12-5H29ZM18-20 12-5H29Z', '#2f94b8', 'opacity=".7"')}${line('M-29-5H29M-12-5 0 26 12-5 4-20M-12-5-4-20', INK, 2.2)}`,
]

const BODY = 'M18 160Q18 124 54 124H306Q342 124 342 160V410Q342 424 328 424H32Q18 424 18 410Z'
const bulbs = Array.from({ length: 13 }, (_, i) => at(44 + i * 22.67, 142, `<g class="bulb" data-odd="${i % 2}">${circle(5.6, '#fff3b8', ring(2.2))}</g>`)).join('')
const machine =
  `<ellipse cx="184" cy="424" rx="178" ry="12" fill="#02141b" opacity=".5"/>${halo(BODY, 10)}${inked(BODY, '#d23a3f', 3.6)}` +
  flat('M322 128Q340 134 340 160V410Q340 422 328 422H308C324 400 326 180 322 128Z', '#8d1a2c', 'opacity=".7"') +
  `<rect x="25" y="156" width="310" height="180" rx="14" fill="${GOLD}" ${ring(3.2)}/><rect x="33" y="164" width="294" height="164" rx="8" fill="${INK}"/>` +
  bulbs +
  // Le bac aux pièces.
  `<rect x="96" y="394" width="168" height="22" rx="9" fill="#4d1019" ${ring(3)}/>`

/** Jackpot : trois rouleaux défilent, un toucher arrête chacun, de gauche à droite. */
export const jackpot: MiniScene<'jackpot'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [36, 420],
  mount(arena, plan) {
    const { scene } = arena
    scene.innerHTML =
      `<linearGradient id="rfm-drum" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a100b" stop-opacity=".62"/><stop offset=".26" stop-color="#1a100b" stop-opacity="0"/><stop offset=".74" stop-color="#1a100b" stop-opacity="0"/><stop offset="1" stop-color="#1a100b" stop-opacity=".62"/></linearGradient>` +
      `<clipPath id="rfm-slots"><rect x="33" y="164" width="294" height="164" rx="8"/></clipPath><g class="player"></g>${machine}` +
      `<g clip-path="url(#rfm-slots)">${COLUMNS.map((x) => `<g class="reel" transform="translate(${x} ${LINE_Y})"><rect x="-46" y="-84" width="92" height="168" fill="${PAPER}"/><rect class="won" x="-46" y="-42" width="92" height="84" fill="#bfe8b4" style="display:none"/><g class="cells"></g><rect x="-46" y="-84" width="92" height="168" fill="url(#rfm-drum)"/></g>`).join('')}</g>` +
      // La ligne qui paie.
      line(`M34 ${LINE_Y - 42}H326M34 ${LINE_Y + 42}H326`, RED, 3, 'opacity=".8"') +
      [[20, 1], [340, -1]].map(([x, way]) => at(x, LINE_Y, `<g transform="scale(${way} 1)">${inked('M-4-15 20 0-4 15Z', RED)}</g>`)).join('') +
      `<rect class="turn" x="-47" y="-81" width="94" height="162" rx="9" fill="none" stroke="#fff3b8" stroke-width="6"/>` +
      COLUMNS.map((x) => at(x, 362, `${circle(16, '#4d1019', ring(3))}<g class="light"></g>`)).join('')
    const reels = Array.from(scene.querySelectorAll<SVGElement>('.reel')).map((node) => {
      const cells = Array.from({ length: JACKPOT_FACES }, (_, face) => group(pick(node, '.cells'), face === 0 ? '' : FACES[face - 1]))
      arena.pawn(arena.look, { height: 76, y: 37, shadow: false }, cells[0])
      return { cells, won: pick(node, '.won') }
    })
    const lights = Array.from(scene.querySelectorAll<SVGElement>('.light'))
    const lamps = Array.from(scene.querySelectorAll<SVGElement>('.bulb'))
    const frame = pick(scene, '.turn')
    const pawn = arena.mine({ height: 84, x: 180, y: TOP + 4 }, pick(scene, '.player'))
    /** `at` : combien de cases ont défilé devant la ligne. */
    const roll = (i: number, passed: number) =>
      reels[i].cells.forEach((cell, face) => {
        const off = ((((passed - face + JACKPOT_FACES / 2) % JACKPOT_FACES) + JACKPOT_FACES) % JACKPOT_FACES) - JACKPOT_FACES / 2
        const seen = Math.abs(off) < 1.7
        show(cell, seen)
        if (seen) place(cell, 0, off * CELL)
      })
    const aim = (i: number) => {
      show(frame, i < JACKPOT_REELS)
      if (i < JACKPOT_REELS) place(frame, COLUMNS[i], LINE_Y)
    }
    plan.reels.forEach((reel, i) => roll(i, reelAt(reel, 0)))
    aim(0)

    return async () => {
      const stops: number[] = []
      const round = arena.countdown(plan.durationMs)
      let cheerAt = -1e9
      let missedAt = -1e9
      let passed = 0

      arena.press({
        down: (t) => {
          const now = Math.round(t)
          if (stops.length === JACKPOT_REELS || now > plan.durationMs || (stops.length > 0 && now - stops[stops.length - 1] < JACKPOT_GAP_MS)) return
          const i = stops.push(now) - 1
          const reel = plan.reels[i]
          const from = reelAt(reel, now)
          const face = reelFace(reel, now)
          void arena.tween(SNAP_MS, (e, k) => roll(i, mix(from, Math.round(from), e) + 0.05 * Math.sin(Math.PI * k) * (1 - k)), easeOut)
          lights[i].innerHTML = face === 0 ? tick : cross
          show(reels[i].won, face === 0)
          aim(stops.length)
          arena.sound('thud')
          arena.buzz(16)
          if (face === 0) {
            cheerAt = t
            arena.note(i + 1)
            arena.sparks(COLUMNS[i], LINE_Y, [GOLD, '#fff2cf'], 14, 0.7)
          } else {
            missedAt = t
            if (face === 1 || face === JACKPOT_FACES - 1) arena.float(COLUMNS[i], LINE_Y - 54, arena.text('near'), '#fff2cf')
          }
          if (stops.length === JACKPOT_REELS) round.finish()
        },
      })
      arena.loop((t) => {
        plan.reels.forEach((reel, i) => {
          if (i >= stops.length) roll(i, reelAt(reel, t))
        })
        // Le rouleau à arrêter fait son bruit de cliquet.
        const now = stops.length < JACKPOT_REELS ? Math.floor(reelAt(plan.reels[stops.length], t) + 0.5) : passed
        if (now !== passed) {
          passed = now
          arena.ambient('tick')
        }
        const lit = Math.floor(t / 220) % 2
        if (!arena.calm) lamps.forEach((lamp) => lamp.setAttribute('opacity', Number(lamp.dataset.odd) === lit ? '1' : '.4'))
        const cheer = t - cheerAt
        const missed = t - missedAt
        pawn.lift = cheer < 380 ? 34 * Math.sin((Math.PI * cheer) / 380) : arena.calm ? 0 : 3 * Math.abs(Math.sin(t / 150))
        pawn.tilt = missed < 420 ? 8 * Math.sin(missed / 30) * (1 - missed / 420) : 0
        pawn.draw()
      })
      await round.over

      return {
        measure: { id: 'jackpot', stops },
        async reveal() {
          aim(JACKPOT_REELS)
          lamps.forEach((lamp) => lamp.setAttribute('opacity', '1'))
          pawn.tilt = 0
          await arena.wait(SNAP_MS)
          if (stops.length < JACKPOT_REELS || stops.some((at, i) => reelFace(plan.reels[i], at) !== 0)) return
          arena.sound('bell')
          arena.buzz([30, 30, 30, 30, 60])
          arena.shake(5)
          arena.sparks(180, 392, [GOLD, '#fff3b8', '#e79a2c'], 44, 1.2)
          const coins = Array.from({ length: arena.calm ? 0 : 16 }, (_, i) => ({ node: group(scene, circle(10, GOLD, ring(2.6)) + circle(5.5, '#fbe7a0') + line('M0-3V3', CREAM, 2)), side: Math.sin(i * 2.4), high: 60 + ((i * 37) % 90), late: (i % 6) * 0.07 }))
          await arena.tween(
            900,
            (_, k) => {
              pawn.lift = 60 * Math.sin(Math.PI * Math.min(1, k * 1.6))
              pawn.tilt = 360 * Math.min(1, k * 1.6)
              pawn.draw()
              coins.forEach(({ node, side, high, late }) => {
                const flown = Math.max(0, k - late) / (1 - late)
                place(node, 180 + side * 170 * flown, 398 - high * 4 * flown * (1 - flown) + 90 * flown * flown, `scale(${Math.abs(Math.cos(flown * 9)).toFixed(2)} 1)`)
                node.setAttribute('opacity', flown === 0 ? '0' : Math.min(1, 4 * (1 - flown)).toFixed(2))
              })
            },
            linear
          )
          coins.forEach(({ node }) => node.remove())
        },
      }
    }
  },
}
