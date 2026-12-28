import { KARAOKE_MAX_TAPS, karaokeNotes, karaokeSung } from '@/lib/rafale/mini/karaoke'
import { RAFALE_GOOD_POINTS } from '@/lib/rafale/solo'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, at, circle, flat, group, halo, inked, line, linear, pick, place, ring } from '../svg'

const LANE = 142
/** Le rond où chaque note se chante. */
const RING_X = 88
const STAGE = 420
const PAWN_X = 128
/** D'où sort la note, une fois chantée. */
const MOUTH = { x: 178, y: 318 }
const GONE = -60
/** Une note est passée quand elle sort du rond. */
const PAST_MS = 160

const staff =
  `<rect x="-600" y="${LANE - 42}" width="1560" height="84" fill="${PAPER}" ${ring(3.4)}/>` +
  [-24, -12, 0, 12, 24].map((y) => `<path d="M-600 ${LANE + y}H960" stroke="#d3c4a1" stroke-width="2.6"/>`).join('')
const HEAD = `<ellipse rx="13" ry="10.5" transform="rotate(-20)"`
/** (0, 0) : le milieu de la tête. Ronde pour deux temps, pleine pour un, à crochet pour un demi. */
const glyph = (beats: number, color: string) =>
  line('M11-3V-36', INK, 5) +
  (beats < 1 ? inked('M11-37C13-28 25-27 21-13C20-20 15-22 11-23Z', INK, 2) : '') +
  (beats >= 2 ? `${HEAD} fill="${PAPER}" stroke="${INK}" stroke-width="9"/>${HEAD} fill="none" stroke="${color}" stroke-width="4"/>` : `${HEAD} fill="${color}" ${ring(3)}/>`)
const mic =
  line(`M52 ${STAGE + 14}V316L84 296`, INK, 9) + line(`M52 ${STAGE + 14}V316L84 296`, '#b9c2cc', 4) +
  `<ellipse cx="52" cy="${STAGE + 16}" rx="24" ry="7" fill="#b9c2cc" ${ring(3)}/>` +
  at(90, 292, `<g transform="rotate(-28)">${halo('M-12-9H4V9H-12Z', 7)}${circle(15, CREAM)}${inked('M-18-6H-2V6H-18Z', '#3c4450', 2.8)}${at(5, 0, circle(12.5, '#5b6572', ring(3)) + line('M-6-5 6 5M-6 5 6-5M0-9V9M-9 0H9', '#98a3b0', 1.8))}${line('M0-6C2-8 5-8 7-7', '#fff', 2.6)}</g>`)

const theatre =
  flat(`M${PAWN_X - 26}-700H${PAWN_X + 26}L${PAWN_X + 118} ${STAGE + 26}H${PAWN_X - 118}Z`, '#fff2c4', 'opacity=".2"') +
  `<rect x="-600" y="${STAGE - 6}" width="1560" height="900" fill="#5a1640" ${ring(3.4)}/>` +
  Array.from({ length: 20 }, (_, i) => at(-566 + i * 78, STAGE + 60, circle(7, '#ffd98a', ring(2.4)))).join('') +
  `<ellipse cx="${PAWN_X}" cy="${STAGE + 14}" rx="104" ry="16" fill="#fff2c4" opacity=".28"/>`

/** Karaoké : les notes d'un air connu entrent dans le rond, le pion les chante une à une. */
export const karaoke: MiniScene<'karaoke'> = {
  demo: 'rhythm',
  pad: 'one',
  align: 'bottom',
  view: [96, 440],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = theatre
    const score = karaokeNotes(plan)
    scene.innerHTML =
      `<text x="180" y="76" text-anchor="middle" class="rfm-caption" fill="${GOLD}" stroke="${INK}" stroke-width="7" stroke-linejoin="round" style="paint-order:stroke;font-size:28px">${arena.text(`tune${plan.tune + 1}`)}</text>` +
      `${staff}<g class="ring"><circle r="24" fill="#fff" ${ring(9)}/><circle class="hoop" r="24" fill="none" stroke="${GOLD}" stroke-width="5"/></g><g class="notes"></g>`
    const hoop = pick(scene, '.hoop')
    const target = pick(scene, '.ring')
    place(target, RING_X, LANE)
    const notes = score.map((note) => ({ ...note, node: group(pick(scene, '.notes'), glyph(note.beats, arena.color)), sung: false, past: false }))
    const slide = (t: number) =>
      notes.forEach((note) => {
        if (note.sung) return
        const x = RING_X + (note.atMs - t) * plan.pace
        note.node.style.display = x < GONE || x > 980 ? 'none' : ''
        place(note.node, x, LANE)
        if (note.past || t <= note.atMs + PAST_MS) return
        note.past = true
        note.node.setAttribute('opacity', '.32')
      })
    const pawn = arena.mine({ height: 150, x: PAWN_X, y: STAGE + 16 })
    group(scene, mic)
    const crowd = arena.companions.map((look, i) => arena.pawn(look, { height: 92, x: 212 + i * 51, y: 470 }))
    slide(0)

    return async () => {
      const taps: number[] = []
      const round = arena.countdown(plan.durationMs)
      let sungAt = -1e9
      let offAt = -1e9
      const flare = (color: string) => {
        hoop.setAttribute('stroke', color)
        arena.at(arena.time() + 170, () => hoop.setAttribute('stroke', GOLD))
      }
      arena.press({
        down: (t) => {
          const at = Math.round(t)
          if (at > plan.durationMs || taps.length === KARAOKE_MAX_TAPS) return
          taps.push(Math.max(at, taps[taps.length - 1] ?? 0))
          const sung = karaokeSung(plan, taps)
          const note = notes[sung[sung.length - 1]]
          if (!note) {
            offAt = t
            arena.sound('skip')
            arena.buzz([20, 20])
            return flare('#e2483d')
          }
          note.sung = true
          sungAt = t
          arena.sing(note.tone)
          arena.buzz(12)
          flare('#2f9e5b')
          note.node.setAttribute('opacity', '1')
          void arena
            .tween(
              640,
              (_, k) => {
                place(note.node, MOUTH.x + 96 * k, MOUTH.y - 62 * k - 12 * Math.sin(k * 9), `rotate(${(20 * Math.sin(k * 9)).toFixed(0)}) scale(${(0.7 + 0.6 * k).toFixed(2)})`)
                note.node.setAttribute('opacity', String(Math.min(1, 2.4 * (1 - k))))
              },
              linear
            )
            .then(() => note.node.remove())
        },
      })
      arena.loop((t) => {
        slide(t)
        const beat = (t / plan.beatMs) * Math.PI
        const sang = t - sungAt
        const off = t - offAt
        pawn.lift = sang < 240 ? 16 * Math.sin((Math.PI * sang) / 240) : 0
        pawn.tall = sang < 240 ? 1.05 : 1
        pawn.tilt = off < 300 ? 9 * Math.sin(off / 22) : arena.calm ? 0 : 4 * Math.sin(beat / 2)
        pawn.draw()
        place(target, RING_X, LANE, `scale(${(sang < 160 ? 1.18 : 1).toFixed(2)})`)
        crowd.forEach((one, i) => {
          one.tilt = arena.calm ? 0 : 7 * Math.sin(beat / 2 + i * 0.5)
          one.draw()
        })
      })
      await round.over

      return {
        measure: { id: 'karaoke', taps },
        async reveal(points) {
          pawn.tilt = 0
          pawn.tall = 1
          pawn.lift = 0
          pawn.draw()
          crowd.forEach((one) => {
            one.tilt = 0
            one.draw()
          })
          if (points < RAFALE_GOOD_POINTS) return
          arena.sound('bell')
          arena.sparks(PAWN_X, 300, [GOLD, '#ff8fc4', '#fff2cf'], 30, 0.9)
          await arena.tween(
            620,
            (_, k) =>
              [pawn, ...crowd].forEach((one, i) => {
                one.lift = 26 * Math.abs(Math.sin(2 * Math.PI * k + i * 0.7)) * (1 - k)
                one.draw()
              }),
            linear
          )
        },
      }
    }
  },
}
