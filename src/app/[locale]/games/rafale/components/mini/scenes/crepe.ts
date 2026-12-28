import { CREPE_NEXT_MS, CREPE_RAW_MS, crepeCoalMs, crepeGold } from '@/lib/rafale/mini/crepe'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import { pips } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, easeBoth, easeOut, flat, group, inked, line, linear, pick, place, ring } from '../svg'

const PAN = { x: 146, y: 318 }
const PLATE = { x: 300, y: 330 }
const WIDE = 84
const TOSS_MS = 320
const GOOD = 0.7
/** De la pâte au charbon ; 1 : dorée. */
const COOKED: readonly (readonly [number, number, number, number])[] = [
  [0, 253, 243, 214],
  [0.5, 249, 226, 160],
  [0.8, 240, 189, 92],
  [1, 226, 152, 50],
  [1.2, 172, 98, 36],
  [1.35, 104, 56, 26],
  [1.5, 46, 28, 20],
]
function shade(ratio: number): string {
  const i = Math.max(1, COOKED.findIndex(([at]) => at >= Math.min(ratio, 1.5)))
  const [a, b] = [COOKED[i - 1], COOKED[i]]
  const k = clamp((ratio - a[0]) / (b[0] - a[0]), 0, 1)
  return `rgb(${[1, 2, 3].map((c) => Math.round(mix(a[c], b[c], k))).join(' ')})`
}

const ROUND = 'M-84 1C-86-13-52-25-6-25C42-26 84-14 84 0C85 13 50 25 4 25C-46 26-82 14-84 1Z'
const SPOTS = [[-52, -4, 11], [-22, 9, 8], [-8, -11, 10], [22, 3, 12], [50, -7, 8], [44, 11, 9], [-34, -14, 6], [8, 16, 7], [-60, 8, 6], [2, 0, 5]]
/** Une crêpe cuite à ce point-là. (0, 0) : son milieu. */
const cooked = (ratio: number) =>
  inked(ROUND, shade(ratio), 2.8) +
  `<g opacity="${clamp((ratio - 0.55) / 0.35, 0, 1).toFixed(2)}">${SPOTS.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${(r * 0.42).toFixed(1)}" fill="${ratio > 1.2 ? '#1d110b' : '#b56d22'}" opacity=".62"/>`).join('')}</g>` +
  line('M-70-7C-58-15-34-19-12-20', '#fff', 3.4, `opacity="${clamp(0.9 - ratio * 0.5, 0.15, 0.9).toFixed(2)}"`)

const STEAM = 'M0 0C-9-9 9-16 0-26S9-42 0-52'
const pan =
  `<ellipse cx="${PAN.x + 4}" cy="${PAN.y + 34}" rx="104" ry="24" fill="#2b1206" opacity=".35"/>` +
  inked(`M${PAN.x - 86} ${PAN.y + 14}L8 ${PAN.y + 42}Q-6 ${PAN.y + 48}-14 ${PAN.y + 38}T2 ${PAN.y + 20}L${PAN.x - 92} ${PAN.y - 6}Z`, '#a5613a', 3.2) +
  line(`M${PAN.x - 92} ${PAN.y + 6}L10 ${PAN.y + 31}`, '#cf8d5c', 4) +
  inked(`M${PAN.x - 106} ${PAN.y}C${PAN.x - 104} ${PAN.y + 24} ${PAN.x - 60} ${PAN.y + 44} ${PAN.x} ${PAN.y + 44}S${PAN.x + 104} ${PAN.y + 24} ${PAN.x + 106} ${PAN.y}Z`, '#1c1618', 3.4) +
  `<ellipse cx="${PAN.x}" cy="${PAN.y}" rx="106" ry="34" fill="#4c4247" ${ring(3.4)}/><ellipse cx="${PAN.x}" cy="${PAN.y + 1}" rx="96" ry="29" fill="#2a2225"/>`
const FLAMES = [-78, -47, -16, 16, 47, 78]
const flame = (x: number) => at(PAN.x + x, PAN.y + 52, `<g class="flame">${flat('M-9 0C-13-12-3-15 0-27C3-15 13-12 9 0Z', '#ff9a2b', ring(2.4))}${flat('M-4.5 0C-7-7-1-9 0-15C1-9 7-7 4.5 0Z', '#ffe071')}</g>`)

const kitchen = (() => {
  const top = PAN.y + 62
  const knob = (x: number) => at(x, top + 44, `<circle r="15" fill="${CREAM}" ${ring(3)}/>${line('M0-9V0', INK, 4)}`)
  return (
    // Le modèle, encadré au mur : c'est cette couleur-là qu'on veut.
    at(
      66,
      146,
      `<rect x="-52" y="-46" width="104" height="92" rx="6" fill="${GOLD}" ${ring(3.2)}/><rect x="-42" y="-36" width="84" height="72" rx="3" fill="${PAPER}" ${ring(2.4)}/>${at(0, 2, `<g transform="scale(.42 .56)">${cooked(1)}</g>`)}` +
        at(26, 22, `<g transform="scale(.6)">${`<circle r="13" fill="#2f9e5b" ${ring(2.8)}/>`}${line('M-6 0-1.5 5 6.5-5', '#fff', 4)}</g>`)
    ) +
    `<rect x="-600" y="${top}" width="1560" height="900" fill="#c8323c" ${ring(3.4)}/>` +
    `<rect x="-600" y="${top - 12}" width="1560" height="18" fill="#e9dfc9" ${ring(3)}/>` +
    [-218, -98, 22, 102, 182, 262, 342, 462, 582].map(knob).join('')
  )
})()

/** La crêpe : elle dore sous les yeux du pion, un toucher la fait sauter jusque dans l'assiette. */
export const crepe: MiniScene<'crepe'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [84, 400],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = kitchen
    scene.innerHTML =
      `<g class="cook"></g>${FLAMES.map(flame).join('')}<g class="pan">${pan}<g class="batter"></g></g>` +
      at(PLATE.x, PLATE.y, `<ellipse cx="3" cy="25" rx="52" ry="11" fill="#2b1206" opacity=".3"/>${inked('M-54 8C-54 18-30 25 0 25S54 18 54 8Z', '#d9cbb2')}<ellipse cy="8" rx="54" ry="15" fill="${PAPER}" ${ring(3)}/><ellipse cy="7" rx="38" ry="9.5" fill="#e8dcc2"/>`) +
      `<g class="stack"></g><g class="steam">${Array.from({ length: 5 }, () => `<g>${line(STEAM, INK, 8)}${line(STEAM, '#fff', 4.5, 'class="wisp"')}</g>`).join('')}</g>`
    const batter = pick(scene, '.batter')
    const griddle = pick(scene, '.pan')
    const wisps = Array.from(pick(scene, '.steam').children) as SVGGElement[]
    const flames = Array.from(scene.querySelectorAll<SVGGElement>('.flame'))
    const mark = pips(scene, plan.goldens.length, 262, 112)
    const above = group(scene)
    const pawn = arena.mine({ height: 128, x: PAN.x, y: PAN.y - 14, shadow: false }, pick(scene, '.cook'))
    /** `spread` : la louche qui s'étale. */
    const draw = (ratio: number, spread = 1) => {
      batter.innerHTML = spread > 0 ? cooked(ratio) : ''
      place(batter, PAN.x, PAN.y, `scale(${(WIDE / 84) * spread} ${spread})`)
    }
    const smoke = (t: number, ratio: number) =>
      wisps.forEach((wisp, i) => {
        const k = arena.calm ? 0.45 : (t / 900 + i * 0.41) % 1
        const thick = clamp((ratio - 0.35) * 1.5, 0, 1) * (i < 3 ? 1 : clamp((ratio - 1.1) * 5, 0, 1))
        place(wisp, PAN.x + [-34, 8, 46, -62, 70][i], PAN.y - 12 - 44 * k, `scale(${(0.7 + 0.5 * k).toFixed(2)})`)
        wisp.setAttribute('opacity', (thick * Math.sin(Math.PI * k) * 0.95).toFixed(2))
        wisp.lastElementChild?.setAttribute('stroke', ratio > 1.32 ? '#4a4044' : ratio > 1.12 ? '#b9afa6' : '#ffffff')
      })
    draw(0)
    smoke(0, 0)

    return async () => {
      const flips: (number | null)[] = []
      let from = 0
      let ratio = 0
      let busy = false
      let jerkAt = -1e9
      let coughAt = -1e9
      let finish = () => {}
      const over = new Promise<void>((resolve) => {
        finish = resolve
      })

      const serve = (ms: number | null, t: number) => {
        const i = flips.push(ms) - 1
        const golden = plan.goldens[i]
        const done = (ms ?? crepeCoalMs(golden)) / golden
        const good = ms !== null && crepeGold(golden, ms) >= GOOD
        const next = from + (ms ?? crepeCoalMs(golden)) + CREPE_NEXT_MS
        busy = true
        jerkAt = t
        draw(0, 0)
        ratio = 0
        arena.sound('whoosh')
        arena.buzz(12)
        const flying = group(above, cooked(done))
        const to = PLATE.y + 6 - 8 * i
        void arena
          .tween(
            TOSS_MS,
            (_, k) => {
              const flip = Math.cos(3 * Math.PI * k)
              place(flying, mix(PAN.x, PLATE.x, k), mix(PAN.y, to, k) - 232 * Math.sin(Math.PI * k) * (1 - 0.25 * k), `scale(${mix(1, 0.48, k).toFixed(3)} ${(mix(1, 0.5, k) * (0.25 + 0.75 * Math.abs(flip))).toFixed(3)})`)
            },
            linear
          )
          .then(() => {
            pick(scene, '.stack').append(flying)
            mark(i, good)
            arena.sound('thud')
            if (good) {
              arena.note(Math.min(3, flips.filter((one, n) => one !== null && crepeGold(plan.goldens[n], one) >= GOOD).length - 1))
              arena.sparks(PLATE.x, to - 8, [GOLD, '#fff2cf'], 10, 0.5)
            } else arena.float(PLATE.x - 6, to - 40, done < 1 ? arena.text('pale') : arena.text('burnt'), done < 1 ? '#fff6dc' : '#ffb38a')
          })
        if (ms === null) {
          coughAt = t
          arena.sound('skip')
          arena.shake(5)
          arena.puff(PAN.x, PAN.y - 30, 12, '#4a4044', 1.1)
        }
        if (flips.length === plan.goldens.length) return void arena.until(next).then(finish)
        void arena.until(next - 130).then(() => arena.tween(118, (e) => draw(0, e), easeOut))
        arena.at(next, () => {
          from = next
          busy = false
        })
      }
      arena.press({
        down: (t) => {
          const ms = Math.round(t - from)
          if (busy || ms < CREPE_RAW_MS || flips.length === plan.goldens.length) return
          const golden = plan.goldens[flips.length]
          serve(ms <= crepeCoalMs(golden) ? ms : null, t)
        },
      })
      let shown = 0
      arena.loop((t) => {
        const golden = plan.goldens[flips.length]
        if (!busy && golden) {
          const ms = t - from
          if (ms >= crepeCoalMs(golden)) serve(null, t)
          else {
            ratio = Math.max(0, ms / golden)
            // Une image sur deux suffit à une couleur qui change lentement.
            if (Math.abs(ratio - shown) > 0.012) draw((shown = ratio))
          }
        }
        smoke(t, busy ? 0 : ratio)
        const jerk = t - jerkAt
        place(griddle, 0, jerk < 200 ? -13 * Math.sin((Math.PI * jerk) / 200) : 0)
        flames.forEach((node, i) => node.setAttribute('transform', arena.calm ? '' : `scale(1 ${(1 + 0.22 * Math.sin(t / 60 + i * 2)).toFixed(2)})`))
        const cough = t - coughAt
        // Il lève la tête quand la crêpe vole, il tousse quand elle a brûlé.
        pawn.lift = jerk < 260 ? 13 * Math.sin((Math.PI * jerk) / 260) : 0
        pawn.tilt = cough < 520 ? 7 * Math.sin(cough / 32) * (1 - cough / 520) : arena.calm ? 0 : 2 * Math.sin(t / 260)
        pawn.tall = 1 + (arena.calm ? 0 : 0.012 * Math.sin(t / 130))
        pawn.draw()
      })
      await over

      return {
        measure: { id: 'crepe', flips },
        async reveal(points) {
          smoke(0, 0)
          pawn.tilt = 0
          pawn.tall = 1
          pawn.draw()
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(PAN.x, PAN.y - 90, [GOLD, '#fff2cf', RED], 26, 0.8)
          await arena.tween(
            440,
            (e) => {
              pawn.lift = 44 * Math.sin(Math.PI * e)
              pawn.draw()
            },
            easeBoth
          )
        },
      }
    }
  },
}
