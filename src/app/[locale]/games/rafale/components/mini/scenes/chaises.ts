import { CHAISES_CHAIRS, CHAISES_EARLY_MS, CHAISES_HOP_MS, CHAISES_PAUSE_MS, CHAISES_REFLEX_MS, chaisesClosesMs, chaisesFree } from '@/lib/rafale/mini/chaises'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import type { MiniScene } from '../mini-arena'
import type { StagePawn } from '../stage-pawn'
import { CREAM, GOLD, INK, RED, at, circle, easeBoth, flat, group, halo, inked, line, linear, pick, place, ring, show, stack } from '../svg'

/** La ronde : ils tournent autour des chaises. */
const ROUND = { x: 180, y: 306, rx: 134, ry: 92 }
const LAP_MS = 3_000
/** Où sont les chaises à chaque tour, et le pied de leurs pieds. */
const SPOTS = [[92, 180, 268], [128, 232], [180]]
const FLOOR = 334
const SEAT = 42
const REACH = 52
/** Un autre se met à courir avant de s'asseoir : on voit venir la chaise perdue. */
const RUN_MS = 420
const BEAT_MS = 205
const TUNE = [0, 7, 4, 7, 5, 9, 7, 4]

const chair = (cushion: string, shade: string) => {
  const back = 'M-25-44V-86Q-25-108 0-108T25-86V-44'
  return (
    `<ellipse cx="3" cy="0" rx="36" ry="7" fill="#2b1206" opacity=".3"/>` +
    line(`${back}M-24-38-29-2M24-38 29-2M-13-38-15-8M13-38 15-8`, CREAM, 15) +
    line('M-13-38-15-8M13-38 15-8', INK, 9) +
    line('M-13-38-15-8M13-38 15-8', '#8a5527', 4) +
    line(back, INK, 11) +
    line(back, '#c98d49', 5.5) +
    inked('M-15-50V-84Q-15-97 0-97T15-84V-50Z', cushion, 2.8) +
    flat('M5-95Q13-92 13-84V-52H5Z', shade, 'opacity=".7"') +
    line('M-24-38-29-2M24-38 29-2', INK, 10) +
    line('M-24-38-29-2M24-38 29-2', '#c98d49', 5) +
    halo('M-33-48Q-33-55-25-55H25Q33-55 33-48V-42Q33-36 25-36H-25Q-33-36-33-42Z', 7) +
    inked('M-33-48Q-33-55-25-55H25Q33-55 33-48V-42Q33-36 25-36H-25Q-33-36-33-42Z', cushion) +
    line('M-23-49H6', '#fff', 3.4, 'opacity=".6"')
  )
}
const CHAIRS = [chair('#e0454a', '#a31a2b'), chair('#2f9aa0', '#17676c'), chair('#f0ab2e', '#b9741a')]

const CABINET = 'M-56 0V-76A56 56 0 0 1 56-76V0Z'
const jukebox =
  `<ellipse cx="4" cy="1" rx="66" ry="9" fill="#2b1206" opacity=".35"/>${halo(CABINET, 9)}${inked(CABINET, '#8a3423', 3.4)}` +
  `<g class="lamp">${line('M-45-5V-76A45 45 0 0 1 45-76V-5', GOLD, 9)}${line('M-33-46V-76A33 33 0 0 1 33-76V-46', '#ff8fa3', 7)}</g>` +
  at(0, -74, `<g class="disc">${circle(24, '#23181a', ring(2.6))}${line('M-15-9A18 18 0 0 1-6-17M15 9A18 18 0 0 1 6 17', '#6d5a55', 2.6)}${circle(9, RED)}${circle(2.6, CREAM)}</g>`) +
  `<rect x="-33" y="-42" width="66" height="34" rx="7" fill="#3a2b28" ${ring(2.8)}/>${line('M-23-34H23M-23-25H23M-23-16H23', GOLD, 3)}`
const note = `${line('M4 6V-15L17-19V1', INK, 7)}${line('M4 6V-15L17-19V1', CREAM, 3)}${[[-1, 7], [12, 2]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6.4" ry="4.8" fill="${CREAM}" ${ring(2.4)}/>`).join('')}`

const salon =
  `<rect x="-600" y="206" width="1560" height="1200" fill="#97604f" ${ring(3.4)}/>` +
  line(Array.from({ length: 9 }, (_, i) => `M-600 ${238 + i * i * 5 + i * 22}H960`).join(''), '#7d4a3d', 3) +
  `<rect x="-600" y="190" width="1560" height="18" fill="${CREAM}" ${ring(3)}/>` +
  `<ellipse cx="${ROUND.x}" cy="${ROUND.y + 16}" rx="176" ry="124" fill="#a8283a" ${ring(3.4)}/>` +
  `<ellipse cx="${ROUND.x}" cy="${ROUND.y + 16}" rx="160" ry="110" fill="none" stroke="${GOLD}" stroke-width="5" stroke-dasharray="3 12" stroke-linecap="round"/>` +
  `<ellipse cx="${ROUND.x}" cy="${ROUND.y + 16}" rx="118" ry="76" fill="#c23a49"/>`

type Pose = { x: number; y: number; lift: number; tilt: number; depth: number }

/** Chaises musicales : ils tournent, la musique s'arrête, et il manque une chaise. */
export const chaises: MiniScene<'chaises'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [70, 440],
  mount(arena, plan) {
    const { scene } = arena
    const { rounds } = plan
    arena.back.innerHTML = salon + at(180, 204, jukebox)
    scene.innerHTML = `<g class="notes">${`<g>${note}</g>`.repeat(4)}</g><g class="floor"></g>`
    const lamp = pick(arena.back, '.lamp')
    const disc = pick(arena.back, '.disc')
    const notes = Array.from(pick(scene, '.notes').children)
    const floor = pick(scene, '.floor')
    const chairs = CHAIRS.map((drawing) => group(floor, drawing))
    const rivals = arena.companions.map((look) => arena.pawn(look, { height: 70 }, floor))
    const pawn = arena.mine({ height: 80 }, floor)

    const sits: (readonly [chair: number, ms: number] | null)[] = rounds.map(() => null)
    /** Ceux qui courent à chaque tour, dans l'ordre de leur chaise. */
    const crews: StagePawn[][] = [rivals.slice(0, CHAISES_CHAIRS[0])]
    const crew = (i: number): StagePawn[] => {
      if (!crews[i]) {
        const { takenMs } = rounds[i - 1]
        // Celui dont il a pris la chaise s'en va ; sinon, le dernier assis lui laisse une chance.
        const out = sits[i - 1]?.[0] ?? takenMs.indexOf(Math.max(...takenMs))
        crews[i] = crew(i - 1).filter((_, n) => n !== out)
      }
      return crews[i]
    }

    /** Assis, ou en train d'y sauter : `k` va de 0 à 1. */
    const hopOn = (from: Pose, x: number, k: number): Pose => {
      if (k <= 0) return from
      const near = Math.min(1, k)
      return { x: mix(from.x, x, near), y: mix(from.y, FLOOR - SEAT, near), lift: 34 * Math.sin(Math.PI * near), tilt: 0, depth: FLOOR + 1 }
    }
    /** Où est chacun à cet instant du tour `i` ; `slot` 0 : le joueur, puis les autres dans l'ordre des chaises. */
    const pose = (i: number, slot: number, t: number): Pose => {
      const { fromMs, stopMs, takenMs } = rounds[i]
      const danced = clamp(t, fromMs, stopMs) - fromMs
      const turn = 2 * Math.PI * (slot / (CHAISES_CHAIRS[i] + 1) + danced / LAP_MS) + Math.PI / 2
      const [x, y] = [ROUND.x + ROUND.rx * Math.cos(turn), ROUND.y + ROUND.ry * Math.sin(turn)]
      const step = t > fromMs && t < stopMs && !arena.calm ? Math.sin(danced / 90 + slot * 1.4) : 0
      const here = { x, y, lift: 8 * Math.abs(step), tilt: 7 * step, depth: y }
      const sit = sits[i]
      if (slot === 0) return sit ? hopOn(here, SPOTS[i][sit[0]], (t - stopMs - sit[1]) / CHAISES_HOP_MS) : here
      const seat = SPOTS[i][slot - 1]
      const due = stopMs + takenMs[slot - 1]
      const k = clamp((t - due + RUN_MS) / (RUN_MS - CHAISES_HOP_MS), 0, 1)
      const side = seat < 180 ? -1 : 1
      const ran = { x: mix(x, seat + side * 8, k), y: mix(y, FLOOR + 24, k), tilt: 0, lift: k > 0 && k < 1 ? 7 * Math.abs(Math.sin(k * 9)) : 0 }
      if (sit?.[0] !== slot - 1) return hopOn({ ...ran, depth: ran.y }, seat, (t - due) / CHAISES_HOP_MS + 1)
      // Trop tard, quelqu'un y est déjà : il reste planté à côté.
      const aside = side * 40 * k * clamp((t - stopMs - sit[1]) / 200, 0, 1)
      return { ...ran, x: ran.x + aside, tilt: k === 1 ? 9 * Math.sin(Math.min(Math.PI * 3, (t - due + CHAISES_HOP_MS) / 60)) : 0, depth: ran.y }
    }
    const last = rounds.length - 1
    const roundAt = (t: number) => {
      const i = rounds.findIndex((round) => t < chaisesClosesMs(round) + CHAISES_PAUSE_MS)
      return i < 0 ? last : i
    }
    const draw = (t: number) => {
      const i = roundAt(t)
      const closes = chaisesClosesMs(rounds[i])
      const k = i < last ? easeBoth(clamp((t - closes) / (CHAISES_PAUSE_MS - 60), 0, 1)) : 0
      const [now, next] = [crew(i), k > 0 ? crew(i + 1) : []]
      const settle = (one: StagePawn, slot: number, then: number) => {
        const from = pose(i, slot, k > 0 ? closes : t)
        if (k === 0) Object.assign(one, from)
        else {
          const to = then < 0 ? { x: from.x < 180 ? -70 : 430, y: from.y, depth: from.y } : pose(i + 1, then, rounds[i + 1].fromMs)
          one.lift = 26 * Math.abs(Math.sin(Math.PI * k * (then < 0 ? 3 : 1)))
          one.tilt = 0
          one.x = mix(from.x, to.x, k)
          one.y = mix(from.y, to.y, k)
        }
        one.draw()
        return { node: one.node, depth: k > 0 ? one.y : from.depth }
      }
      const people = [settle(pawn, 0, 0), ...now.map((one, n) => settle(one, n + 1, next.indexOf(one) + 1 || -1))]
      const seats = chairs.map((node, n) => {
        const here = SPOTS[i][n]
        const there = k > 0 ? SPOTS[i + 1][n] : here
        show(node, here !== undefined)
        if (here !== undefined) place(node, there === undefined ? here : mix(here, there, k), FLOOR - (there === undefined ? 210 * k : 0), there === undefined ? `scale(${(1 - k).toFixed(2)})` : '')
        return { node, depth: FLOOR }
      })
      stack(floor, [...people, ...seats])
    }
    const music = (t: number, on: boolean) => {
      lamp.setAttribute('opacity', on ? (arena.calm ? '1' : (0.72 + 0.28 * Math.cos((2 * Math.PI * t) / BEAT_MS)).toFixed(2)) : '.18')
      if (on && !arena.calm) disc.setAttribute('transform', `rotate(${((t / 5) % 360).toFixed(0)})`)
      notes.forEach((node, n) => {
        const k = arena.calm ? 0.5 : (t / 1_150 + n / 4) % 1
        const side = n % 2 ? 1 : -1
        place(node, 180 + side * (62 + 34 * k + (n > 1 ? 26 : 0)) - 6, 176 - 74 * k, `rotate(${(side * 14 * Math.sin(k * 7)).toFixed(0)})`)
        node.setAttribute('opacity', on ? clamp(3.4 * Math.min(k, 1 - k), 0, 1).toFixed(2) : '0')
      })
    }
    draw(0)
    music(0, true)

    return async () => {
      let early = 0
      let fallenAt = -1e9
      let beat = -1
      let called = -1
      let finish = () => {}
      const over = new Promise<void>((resolve) => {
        finish = resolve
      })

      const choose = (chosen: number, t: number) => {
        const i = roundAt(t)
        const { fromMs, stopMs } = rounds[i]
        if (sits[i] || t < fromMs || t < fallenAt + CHAISES_EARLY_MS || t >= chaisesClosesMs(rounds[i]) || SPOTS[i][chosen] === undefined) return
        const ms = Math.round(t - stopMs)
        if (ms < CHAISES_REFLEX_MS) {
          if (early >= 40) return
          early += 1
          fallenAt = t
          arena.sound('skip')
          arena.buzz([30, 30, 40])
          arena.float(pawn.x, pawn.y - 88, arena.text('early'), '#ffd9d2')
          return
        }
        if (!chaisesFree(rounds[i], chosen, ms)) {
          arena.sound('bump')
          arena.buzz(20)
          arena.float(SPOTS[i][chosen], FLOOR - 118, arena.text('taken'), '#ffd9d2')
          return
        }
        sits[i] = [chosen, ms]
        arena.sound('hop')
        arena.buzz(14)
        arena.at(t + CHAISES_HOP_MS, () => {
          arena.note(i + 1)
          arena.sparks(SPOTS[i][chosen], FLOOR - 70, [GOLD, '#fff2cf'], 12, 0.6)
        })
        if (i === last) void arena.until(t + CHAISES_HOP_MS + 60).then(finish)
      }
      /** Au clavier, la première chaise libre. */
      const nearest = (t: number) => {
        const i = roundAt(t)
        const free = SPOTS[i].findIndex((_, n) => chaisesFree(rounds[i], n, Math.round(t - rounds[i].stopMs)))
        return Math.max(0, free)
      }
      arena.listen({
        down: ({ x, y }, t) => {
          const spots = SPOTS[roundAt(t)]
          const chosen = spots.reduce((a, spot, n) => (Math.abs(spot - x) < Math.abs(spots[a] - x) ? n : a), 0)
          if (Math.abs(spots[chosen] - x) <= REACH && y > FLOOR - 130 && y < FLOOR + 40) choose(chosen, t)
        },
        key: (key, down, t) => {
          if (!down) return
          const many = SPOTS[roundAt(t)].length
          if (key === ' ' || key === 'ArrowUp') choose(nearest(t), t)
          else if (key === 'ArrowDown') choose(Math.floor(many / 2), t)
          else choose(key === 'ArrowLeft' ? 0 : key === 'ArrowRight' ? many - 1 : Number(key) - 1, t)
        },
      })
      void arena.until(chaisesClosesMs(rounds[last])).then(finish)
      arena.loop((t) => {
        const i = roundAt(t)
        const { fromMs, stopMs } = rounds[i]
        const playing = t >= fromMs && t < stopMs
        draw(t)
        music(t, playing)
        const beats = Math.floor((t - fromMs) / BEAT_MS)
        if (playing && beats !== beat) arena.hum(TUNE[beats % TUNE.length])
        beat = playing ? beats : -1
        if (!playing && t >= stopMs && called < i) {
          called = i
          arena.say('sit', true)
          arena.ambient('skip')
        }
        if (playing) arena.hush()
        const fallen = t - fallenAt
        if (fallen < CHAISES_EARLY_MS && !sits[i]) {
          pawn.tall = 0.74
          pawn.tilt = 10 * Math.sin(fallen / 34)
          pawn.lift = 0
          pawn.draw()
        } else pawn.tall = 1
      })
      await over

      return {
        measure: { id: 'chaises', sits, early },
        async reveal() {
          pawn.tall = 1
          const end = chaisesClosesMs(rounds[last])
          music(0, false)
          draw(end + CHAISES_HOP_MS)
          if (!sits[last]) return
          arena.sound('bell')
          arena.sparks(SPOTS[last][0], FLOOR - 90, [GOLD, '#fff2cf', RED], 26, 0.8)
          await arena.tween(
            520,
            (_, k) => {
              pawn.lift = 30 * Math.abs(Math.sin(2 * Math.PI * k))
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
