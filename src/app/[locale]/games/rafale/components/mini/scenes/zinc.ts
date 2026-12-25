import { clamp, mix } from '@/lib/rafale/mini/kit'
import { zincRun, type ZincHold } from '@/lib/rafale/mini/zinc'
import { barmanBack, barmanFace, bubble, counterBell, shelf } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, at, easeOut, linear, pick, pickAll, place, show } from '../svg'

/** Le milieu de chaque couloir, au départ puis au comptoir. */
const LANES = [[52, 90], [137, 150], [223, 210], [308, 270]] as const
const MINE = 1
const START_Y = 462
const WALK_Y = 226
const COUNTER = { left: -600, width: 1_760 }

const checkered = (() => {
  const vanishing = -150
  const rows = [226, 240, 258, 281, 311, 350, 400, 465, 550, 660, 800, 1_000]
  const point = (column: number, y: number) => `${(180 + ((column - 7) * 62 * (y - vanishing)) / (480 - vanishing)).toFixed(1)} ${y}`
  let tiles = `<rect x="-600" y="226" width="1560" height="900" fill="#7b3b2a"/>`
  rows.slice(1).forEach((bottom, r) => {
    const top = rows[r]
    for (let c = -6 + (r % 2); c < 20; c += 2)
      tiles += `<path d="M${point(c, top)}L${point(c + 1, top)}L${point(c + 1, bottom)}L${point(c, bottom)}Z" fill="#93503a"/>`
  })
  return tiles
})()

const counter =
  `<rect x="${COUNTER.left}" y="176" width="${COUNTER.width}" height="52" fill="#8a4a26" stroke="${INK}" stroke-width="3"/>` +
  Array.from({ length: 29 }, (_, i) => `<path d="M${-550 + i * 60} 184V222" stroke="#6b3417" stroke-width="3"/>`).join('') +
  `<rect x="${COUNTER.left}" y="166" width="${COUNTER.width}" height="13" fill="#dfe6e4" stroke="${INK}" stroke-width="3"/>` +
  `<path d="M-598 170H1158" stroke="#fff" stroke-width="2.6" opacity=".8"/>`

type Mood = 'back' | 'alert' | 'face'

/** 1, 2, 3, zinc ! : avancer dans le dos du barman, se figer dès qu'il se retourne. */
export const zinc: MiniScene<'zinc'> = {
  demo: 'hold',
  pad: 'one',
  align: 'bottom',
  view: [88, 474],
  mount(arena, plan) {
    const { scene } = arena
    const [from, to] = LANES[MINE]
    arena.back.innerHTML =
      at(0, -14, shelf(15)) +
      at(0, 66, shelf(4)) +
      at(0, 146, shelf(9)) +
      checkered +
      `<path d="M${from - 72} 800L${to - 24} 230H${to + 24}L${from + 39} 800Z" fill="${arena.color}" opacity=".3"/>`
    scene.innerHTML =
      at(180, 174, `<g class="back">${barmanBack}</g><g class="face" style="display:none">${barmanFace}</g>`) +
      `<g class="speech" transform="translate(232 82)"></g>` +
      counter +
      at(318, 165, counterBell, 'class="ding"')
    const back = pick(scene, '.back')
    const face = pick(scene, '.face')
    const head = pick(back, '.head')
    const arm = pick(back, '.arm')
    const pupils = pickAll(face, '.pupil')
    const speech = pick(scene, '.speech')
    const [left, ...right] = arena.companions
    const pawns = [left, arena.look, ...right].map((look, i) => {
      const options = { height: 98, x: LANES[i][0], y: START_Y }
      return i === MINE ? arena.mine(options) : arena.pawn(look, options)
    })

    const talk = (words: string, width = 0, color?: string) => {
      speech.innerHTML = words && bubble(words, width, { color, aside: true })
    }
    let mood: Mood | null = null
    const turn = (next: Mood) => {
      if (next === mood) return
      mood = next
      show(back, next !== 'face')
      show(face, next === 'face')
      talk('')
      if (next === 'alert') {
        talk(arena.text('hm'), 64)
        arena.ambient('tick')
      } else if (next === 'face') {
        arena.ambient('thud')
        if (!arena.calm) void arena.tween(150, (e) => face.setAttribute('transform', `scale(${1.12 - 0.12 * e})`))
      }
    }

    return async () => {
      const holds: [from: number, to: number | null][] = []
      const runs: (readonly (readonly [number, number | null])[])[] = [plan.friends[0], holds, plan.friends[1], plan.friends[2]]
      const seen = [0, 0, 0, 0]
      const shown = [0, 0, 0, 0]
      const thrown: ({ at: number; from: number } | null)[] = [null, null, null, null]
      const round = arena.countdown(plan.durationMs)
      const release = (t: number) => {
        const last = holds[holds.length - 1]
        if (last && last[1] === null) last[1] = Math.max(last[0] + 1, Math.round(t))
      }
      arena.press({
        carry: true,
        down: (t) => {
          release(t)
          const last = holds[holds.length - 1]
          holds.push([Math.max(last?.[1] ?? 0, Math.round(t)), null])
        },
        up: release,
      })

      arena.loop((t, dt) => {
        const look = plan.looks.find((l) => t >= l.alertMs && t < l.toMs)
        const feint = plan.feints.some((f) => t >= f.alertMs && t < f.toMs)
        turn(look ? (t >= look.fromMs ? 'face' : 'alert') : feint ? 'alert' : 'back')
        head.setAttribute('transform', mood === 'alert' ? 'translate(5 -5) rotate(9 0 -84)' : '')
        arm.setAttribute('transform', mood === 'alert' ? '' : `rotate(${(5 * Math.sin(t / 90)).toFixed(1)} 46 -50)`)
        pawns.forEach((pawn, i) => {
          const run = zincRun(plan, runs[i], Math.floor(t))
          if (run.seen > seen[i]) {
            seen[i] = run.seen
            thrown[i] = { at: t, from: shown[i] }
            pupils.forEach((pupil) => pupil.setAttribute('cx', String((i - 1.5) * 1.6)))
            if (i === MINE) {
              talk(arena.text('you'), 104, '#ffd9d2')
              arena.sound('skip')
              arena.buzz([30, 30, 30])
              arena.shake(5)
            }
          }
          let { pos } = run
          const back = thrown[i]
          if (back) {
            const k = clamp((t - back.at) / 330, 0, 1)
            pos = Math.max(pos, back.from * (1 - easeOut(k)))
            pawn.lift = 46 * Math.sin(Math.PI * k)
            pawn.tilt = -360 * easeOut(k)
            if (k >= 1) thrown[i] = null
          } else {
            pawn.lift = run.walking ? Math.abs(Math.sin(t / 75 + i)) * 7 : 0
            pawn.tilt = run.walking ? Math.sin(t / 75 + i) * 7 : pawn.tilt * Math.exp(-dt / 47)
          }
          shown[i] = pos
          pawn.size = 1 - 0.2 * pos
          pawn.moveTo(mix(LANES[i][0], LANES[i][1], pos), START_Y - WALK_Y * pos)
          if (i === MINE && run.arrivedAt !== null) round.finish()
        })
      })
      await round.over

      release(Math.min(plan.durationMs, arena.time()))
      const kept = holds.map(([a, b]): ZincHold => [a, Math.min(b ?? plan.durationMs, plan.durationMs)]).filter(([a, b]) => a < b)
      return {
        measure: { id: 'zinc', holds: kept },
        async reveal() {
          const mine = pawns[MINE]
          talk('')
          for (const pawn of pawns) {
            pawn.lift = 0
            pawn.tilt = 0
            pawn.draw()
          }
          arena.view = [88, Math.max(330, mine.y + 16)]
          if (zincRun(plan, kept).arrivedAt === null) return
          arena.sound('bell')
          arena.sparks(318, 150, [GOLD, '#fff2cf'], 14, 0.5)
          const ding = pick(scene, '.ding')
          void arena.tween(420, (_, k) => place(ding, 318, 165, `rotate(${(12 * Math.sin(k * 30) * (1 - k)).toFixed(1)})`))
          await arena.tween(
            420,
            (_, k) => {
              mine.lift = 34 * Math.sin(Math.PI * k)
              mine.draw()
            },
            linear
          )
        },
      }
    }
  },
}
