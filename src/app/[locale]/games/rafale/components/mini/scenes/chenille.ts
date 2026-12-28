import { createRng } from '@/lib/petit-buveur/rng'
import { CHENILLE_CROSS, CHENILLE_FIELD, CHENILLE_GAP, CHENILLE_PACE, CHENILLE_REACH, CHENILLE_START } from '@/lib/rafale/mini/chenille'
import { clamp, farFrom, mix } from '@/lib/rafale/mini/kit'
import { crowdFor } from '../cast'
import { ARROW_STEPS, type MiniKey, type MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, RED, at, circle, easeOut, inked, line, linear, pick, ring, show, stack } from '../svg'

const TALL = 72
const FRIEND = 62
/** Une gamme qui monte, un ami après l'autre. */
const SCALE = [0, 2, 4, 5, 7, 9, 12]
const JOIN_MS = 200
/** Lâché par la file, il reprend ses esprits avant d'y remonter. */
const DIZZY_MS = 900
/** Un doigt rapide traverse la file d'une image à l'autre : on refait le chemin à petits pas. */
const STEP = 5
/** Ceux qui le suivent de près : un demi-tour serré les frôle sans les couper. */
const CLOSE = 3

const FLAGS = [RED, CREAM, GOLD, '#4fa04c', '#e8788a']
const bunting = (y: number, sag: number, shift: number) => {
  const drop = (x: number) => y + sag * Math.sin((Math.PI * (((x % 240) + 240) % 240)) / 240)
  const xs = Array.from({ length: 53 }, (_, i) => -600 + i * 30)
  return (
    line(xs.map((x, i) => `${i ? 'L' : 'M'}${x} ${drop(x).toFixed(1)}`).join(''), INK, 3) +
    xs.slice(1).map((x, i) => at(x - 15, drop(x - 15), inked('M-10 0H10L0 21Z', FLAGS[(i + shift) % FLAGS.length], 2.4))).join('')
  )
}
const speaker = `<rect x="-27" y="-74" width="54" height="78" rx="6" fill="#3a2b28" ${ring(3)}/>${at(0, -52, circle(12, '#6d5a55', ring(2.6)) + circle(4.5, INK))}${at(0, -20, circle(18, '#6d5a55', ring(2.6)) + circle(7, INK))}`
const hall =
  `<rect x="-600" y="-900" width="1560" height="984" fill="#2c8391"/>` +
  Array.from({ length: 26 }, (_, i) => `<rect x="${-600 + i * 60}" y="-900" width="30" height="930" fill="#297886"/>`).join('') +
  `<rect x="-600" y="30" width="1560" height="54" fill="#f1d9a8" ${ring(3)}/>` +
  Array.from({ length: 27 }, (_, i) => `<rect x="${-594 + i * 58}" y="39" width="46" height="34" rx="4" fill="none" stroke="#c9a566" stroke-width="3"/>`).join('') +
  bunting(-22, 26, 0) +
  bunting(-74, 30, 2) +
  at(34, 90, speaker) +
  at(326, 90, speaker) +
  // Des confettis déjà par terre.
  [[24, 210, 0], [338, 250, 1], [60, 436, 2], [300, 440, 3], [150, 130, 4], [230, 330, 0], [110, 300, 1], [330, 380, 2], [20, 330, 3], [250, 200, 4], [180, 250, 2], [90, 180, 3]]
    .map(([x, y, i]) => at(x, y, `<rect x="-5" y="-3" width="10" height="6" rx="1.5" fill="${FLAGS[i]}" stroke="#b36a2c" stroke-width="1.5" transform="rotate(${x * 7})"/>`))
    .join('')

type Dancer = { pawn: ReturnType<Parameters<MiniScene<'chenille'>['mount']>[0]['pawn']>; from: { x: number; y: number }; joinedAt: number; freeAt: number; phase: number }

/** La chenille : le pion mène la danse, chaque ami touché s'accroche au bout du cordon. */
export const chenille: MiniScene<'chenille'> = {
  demo: 'gather',
  pad: 'none',
  align: 'middle',
  view: [62, 456],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = hall
    scene.innerHTML = `<g class="cord mine">${line('', INK, 11)}${line('', GOLD, 5.5)}</g><g class="floor"></g>`
    const cord = Array.from(pick(scene, '.cord').children)
    const floor = pick(scene, '.floor')
    // Les amis d'abord, puis des têtes que personne ne prendra pour une des leurs.
    const seen = new Set(arena.companions.map(({ shape }) => shape))
    const others = crowdFor(arena.look, createRng(plan.friends[0][0] * 1_000 + plan.friends[0][1])).filter(({ shape }) => !seen.has(shape))
    const crowd = [...arena.companions, ...others].slice(0, plan.friends.length)
    const waiting: Dancer[] = plan.friends.map(([x, y], i) => ({
      pawn: arena.pawn(crowd[i], { height: FRIEND, x, y }, floor),
      from: { x, y },
      joinedAt: -1e9,
      freeAt: 0,
      phase: i * 0.8,
    }))
    const [startX, startY] = CHENILLE_START
    const pawn = arena.mine({ height: TALL, x: startX, y: startY }, floor)
    const file: Dancer[] = []
    const sort = () => stack(floor, [pawn, ...waiting.map((one) => one.pawn), ...file.map((one) => one.pawn)].map(({ node, y }) => ({ node, depth: y })))
    sort()

    return async () => {
      const round = arena.countdown(plan.durationMs)
      const { left, right, top, bottom } = CHENILLE_FIELD
      const trail = [{ x: startX, y: startY + 260, d: -260 }, { x: startX, y: startY, d: 0 }]
      const keys = new Set<MiniKey>()
      let goal: { x: number; y: number } | null = null
      let walked = 0
      let cuts = 0
      let ms: number | null = null

      const behind = (gap: number) => {
        const d = walked - gap
        for (let i = trail.length - 1; i > 0; i -= 1) {
          const [a, b] = [trail[i - 1], trail[i]]
          if (a.d <= d) return { x: mix(a.x, b.x, (d - a.d) / (b.d - a.d || 1)), y: mix(a.y, b.y, (d - a.d) / (b.d - a.d || 1)) }
        }
        return trail[0]
      }
      const join = (dancer: Dancer, t: number) => {
        waiting.splice(waiting.indexOf(dancer), 1)
        dancer.from = { x: dancer.pawn.x, y: dancer.pawn.y }
        dancer.joinedAt = t
        file.push(dancer)
        arena.sing(SCALE[file.length - 1])
        arena.buzz(14)
        arena.sparks(dancer.pawn.x, dancer.pawn.y - 34, [GOLD, '#fff2cf'], 8, 0.5)
        if (waiting.length > 0) return
        ms = clamp(Math.round(t), 1_200, plan.durationMs)
        round.finish()
      }
      const cut = (from: number, t: number) => {
        cuts += 1
        arena.sound('skip')
        arena.buzz([30, 30, 40])
        arena.shake(5)
        arena.float(pawn.x, pawn.y - 84, arena.text('cut'), '#ffd9d2')
        for (const dancer of file.splice(from)) {
          dancer.freeAt = t + DIZZY_MS
          dancer.from = { x: clamp(dancer.pawn.x, left + 14, right - 14), y: clamp(dancer.pawn.y, top + 14, bottom - 14) }
          waiting.push(dancer)
        }
      }
      const walk = (dt: number, t: number) => {
        if (keys.size > 0) {
          const [dx, dy] = [...keys].reduce(([a, b], key) => [a + (ARROW_STEPS[key]?.[0] ?? 0), b + (ARROW_STEPS[key]?.[1] ?? 0)], [0, 0])
          goal = { x: pawn.x + dx * 60, y: pawn.y + dy * 60 }
        }
        if (!goal || ms !== null) return
        const target = { x: clamp(goal.x, left, right), y: clamp(goal.y, top, bottom) }
        let rest = CHENILLE_PACE * Math.min(dt, 120)
        while (rest > 0 && ms === null) {
          const far = Math.hypot(target.x - pawn.x, target.y - pawn.y)
          const step = Math.min(STEP, rest, far)
          if (step < 0.4) return
          rest -= step
          walked += step
          pawn.tilt = clamp(pawn.tilt * 0.8 + ((target.x - pawn.x) / far) * 2.4, -12, 12)
          pawn.x += ((target.x - pawn.x) / far) * step
          pawn.y += ((target.y - pawn.y) / far) * step
          trail.push({ x: pawn.x, y: pawn.y, d: walked })
          for (const dancer of [...waiting]) if (t >= dancer.freeAt && Math.hypot(dancer.pawn.x - pawn.x, dancer.pawn.y - pawn.y) < CHENILLE_REACH) join(dancer, t)
          for (let i = CLOSE; i < file.length; i += 1) {
            if (farFrom(pawn.x, pawn.y, behind(CHENILLE_GAP * i), behind(CHENILLE_GAP * (i + 1))) >= CHENILLE_CROSS) continue
            cut(i, t)
            break
          }
        }
        if (trail.length > 400) trail.splice(1, 150)
      }

      arena.listen({
        down: ({ x, y }) => {
          goal = { x, y }
        },
        move: ({ x, y }) => {
          goal = { x, y }
        },
        up: () => {
          goal = null
        },
        key: (key, down) => {
          if (!ARROW_STEPS[key]) return
          if (down) keys.add(key)
          else keys.delete(key)
          if (keys.size === 0) goal = null
        },
      })
      const dance = (t: number) => {
        pawn.lift = 5 * Math.abs(Math.sin(walked / 15))
        pawn.tilt *= 0.9
        pawn.draw()
        file.forEach((dancer, i) => {
          const spot = behind(CHENILLE_GAP * (i + 1))
          const k = easeOut(clamp((t - dancer.joinedAt) / JOIN_MS, 0, 1))
          dancer.pawn.lift = 5 * Math.abs(Math.sin(walked / 15 - (i + 1) * 0.9)) + 26 * Math.sin(Math.PI * k)
          dancer.pawn.tilt = arena.calm ? 0 : 7 * Math.sin(walked / 15 - (i + 1) * 0.9)
          dancer.pawn.moveTo(mix(dancer.from.x, spot.x, k), mix(dancer.from.y, spot.y, k))
        })
        waiting.forEach((dancer) => {
          const dizzy = dancer.freeAt > t
          // Il saute sur place : par ici !
          const hop = dizzy || arena.calm ? 0 : Math.max(0, Math.sin(t / 130 + dancer.phase * 2))
          dancer.pawn.lift = 9 * hop
          dancer.pawn.tilt = dizzy ? 12 * Math.sin(t / 45) : 0
          dancer.pawn.moveTo(dancer.from.x, dancer.from.y)
        })
        const last = file[file.length - 1]
        const long = last ? mix(CHENILLE_GAP * (file.length - 1), CHENILLE_GAP * file.length, clamp((t - last.joinedAt) / JOIN_MS, 0, 1)) : 0
        const points = Array.from({ length: Math.ceil(long / 9) + 1 }, (_, i) => behind(Math.min(long, i * 9)))
        const d = long > 0 ? points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${(y - 15).toFixed(1)}`).join('') : ''
        cord.forEach((path) => path.setAttribute('d', d))
        sort()
      }
      arena.loop((t, dt) => {
        walk(dt, t)
        dance(t)
      })
      await round.over

      const done = ms as number | null
      return {
        measure: { id: 'chenille', ms: done, joined: file.length, cuts },
        async reveal() {
          dance(1e9)
          show(pick(scene, '.cord'), file.length > 0)
          if (done === null) return
          arena.sound('bell')
          arena.sparks(pawn.x, pawn.y - 50, [GOLD, '#fff2cf', RED], 24, 0.8)
          const all = [pawn, ...file.map((one) => one.pawn)]
          await arena.tween(
            620,
            (_, k) =>
              all.forEach((one, i) => {
                one.lift = 34 * Math.max(0, Math.sin(Math.PI * clamp(k * 2.2 - i * 0.16, 0, 1)))
                one.draw()
              }),
            linear
          )
        },
      }
    }
  },
}
