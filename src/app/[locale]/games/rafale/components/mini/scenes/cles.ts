import { createRng } from '@/lib/petit-buveur/rng'
import { CLES_BEAM, CLES_JUNK, CLES_LOOK_MS, CLES_REACH, CLES_START, CLES_THINGS } from '@/lib/rafale/mini/cles'
import { clamp, mix, scatter } from '@/lib/rafale/mini/kit'
import { tick } from '../drawings'
import { ARROW_STEPS, type MiniKey, type MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, easeOut, flat, group, halo, inked, line, linear, pick, place, ring } from '../svg'

/** La lampe éclaire devant lui, et lui marche derrière le doigt : rien ne cache ce qu'il cherche. */
const AHEAD = 102
const BEHIND = 58
const TALL = 66
const FIELD = { left: 30, right: 330, top: 184, bottom: 480 }
/** Au clavier, en unités par milliseconde. */
const PACE = 0.34
const STRIP = { y: 40, step: 64 }

/** Ses trois affaires, le milieu en (0, 0). */
const THINGS = [
  // Ses clés.
  `${halo('M-6-20A13 13 0 1 0-6 6 13 13 0 1 0-6-20ZM2 2 24 22', 9)}<circle cx="-7" cy="-8" r="12" fill="none" stroke="${INK}" stroke-width="8.5"/><circle cx="-7" cy="-8" r="12" fill="none" stroke="${GOLD}" stroke-width="4"/>` +
    `${line('M2 2 22 20M14 13 20 7M19 18 25 12', INK, 9)}${line('M2 2 22 20M14 13 20 7M19 18 25 12', GOLD, 4)}${line('M-12 4-18 24M-17 14-10 16M-19 21-12 23', INK, 9)}${line('M-12 4-18 24M-17 14-10 16M-19 21-12 23', '#c9d3dc', 4)}`,
  // Son téléphone.
  `<g transform="rotate(-14)">${halo('M-15-26H15V26H-15Z', 9)}<rect x="-15" y="-26" width="30" height="52" rx="6" fill="#23304a" ${ring(3)}/><rect x="-11" y="-19" width="22" height="36" rx="2" fill="#62d6e8"/>${line('M-6-10 2-2M-6 0-2 4', '#fff', 3.4)}${circle(2, CREAM, 'cy="21.5"')}</g>`,
  // Ses lunettes.
  `<g transform="rotate(8)">${line('M-26-4-30-12M26-4 30-12M-4-2Q0-6 4-2', CREAM, 13.5)}${[-14, 14].map((x) => `<circle cx="${x}" cy="2" r="16" fill="${CREAM}"/>`).join('')}${line('M-26-4-30-12M26-4 30-12M-4-2Q0-6 4-2', INK, 5.5)}` +
    `${[-14, 14].map((x) => `<circle cx="${x}" cy="2" r="12" fill="#cfeef5" stroke="${RED}" stroke-width="5"/><circle cx="${x}" cy="2" r="14.6" fill="none" ${ring(2.4)}/>${line(`M${x - 6} 1Q${x - 5}-4 ${x - 1}-5`, '#fff', 3)}`).join('')}</g>`,
]
/** Le bazar : rien de tout ça n'est à lui. */
const MESS = [
  // Un coussin.
  `${inked('M-24-20Q0-14 24-20Q18 0 24 20Q0 14-24 20Q-18 0-24-20Z', '#7a6bb0')}${line('M-12-8 12 8M12-8-12 8', '#594b8c', 3)}${circle(3, '#594b8c')}`,
  // Une chaussette.
  `${inked('M-8-24H9V-2C9 6 24 6 25 15C25 24 12 24 2 22C-8 20-9 12-8 4Z', '#b7c6b0')}${flat('M-8-17H9V-10H-8Z', '#6d8f7f')}${line('M16 20Q22 18 23 14', '#6d8f7f', 4)}`,
  // Une peau de banane.
  inked('M-3-20C2-22 5-20 5-14C14-8 24 2 26 14C18 12 12 8 7 2C8 10 6 18 0 25C-5 18-6 10-5 2C-11 8-18 12-26 12C-23 0-13-8-5-14Z', '#d9c069', 2.8),
  // Une télécommande.
  `<g transform="rotate(32)"><rect x="-11" y="-27" width="22" height="54" rx="7" fill="#5a5563" ${ring(2.8)}/>${circle(3.4, '#c46a62', 'cy="-18"')}${[-8, 0, 8, 16].flatMap((y) => [-4, 4].map((x) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#a9a4b4"/>`)).join('')}</g>`,
  // Un livre.
  `<g transform="rotate(-20)">${inked('M-24-17H24V17H-24Z', '#a8685a')}${flat('M-24-17H-15V17H-24Z', '#7d4438')}${line('M-6-7H14M-6 1H9', '#dcb8a6', 3.4)}</g>`,
  // Un gobelet renversé.
  `<g transform="rotate(66)">${inked('M-13-22H13L10 22H-10Z', '#c9b9a0')}<ellipse cy="-22" rx="13" ry="5" fill="#8f7f69" ${ring(2.6)}/></g>`,
]

const room =
  `<ellipse cx="180" cy="250" rx="206" ry="196" fill="#8c4a63" ${ring(3)}/><ellipse cx="180" cy="250" rx="182" ry="172" fill="none" stroke="#c98a9c" stroke-width="7" stroke-dasharray="2 17" stroke-linecap="round"/><ellipse cx="180" cy="250" rx="120" ry="112" fill="#7b3d55"/>`

/** Mes clés ! : le pion avance dans le noir, sa lampe éclaire un rond devant lui. */
export const cles: MiniScene<'cles'> = {
  demo: 'sweep',
  pad: 'none',
  align: 'middle',
  view: [14, 474],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = room
    scene.innerHTML =
      `<radialGradient id="rfm-dark" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="100"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".16"/><stop offset="${(CLES_BEAM - 8) / 100}" stop-color="#ffe9a8" stop-opacity=".1"/><stop offset="${CLES_BEAM / 100}" stop-color="#0c0920" stop-opacity=".9"/><stop offset=".78" stop-color="#0c0920" stop-opacity=".965"/></radialGradient>` +
      `<g class="mess"></g><g class="things"></g><g class="look"></g><g class="dark"><rect x="-1700" y="-1700" width="3400" height="3400" fill="url(#rfm-dark)"/></g><g class="player"><g class="ray mine">${flat(`M20-52L${-CLES_BEAM + 6}${-AHEAD - 8}A${CLES_BEAM} ${CLES_BEAM} 0 0 0 ${CLES_BEAM - 6}${-AHEAD - 8}L30-52Z`, '#ffe9a8', 'opacity=".2"')}</g></g><g class="strip"></g>`
    const rng = createRng(plan.mess)
    const junk = scatter(rng, CLES_JUNK, { left: 30, right: 330, top: 84, bottom: 396 }, [...plan.spots, CLES_START])
    const kinds = rng.shuffle([...MESS.keys(), ...MESS.keys()])
    junk.forEach(([x, y], i) => {
      if (plan.spots.some(([a, b]) => Math.hypot(a - x, b - y) < 52)) return
      place(group(pick(scene, '.mess'), MESS[kinds[i]]), x, y, `rotate(${rng.int(-30, 30)})`)
    })
    const things = plan.spots.map(([x, y], i) => {
      const node = group(pick(scene, '.things'), THINGS[i])
      place(node, x, y)
      return node
    })
    const look = group(pick(scene, '.look'), `<circle r="37" fill="none" stroke="#8ff0a0" stroke-width="6" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90)"/>`)
    const gauge = look.firstElementChild as SVGElement
    const strip = pick(scene, '.strip')
    const wide = CLES_THINGS * STRIP.step + 12
    strip.innerHTML = `<rect x="${180 - wide / 2}" y="${STRIP.y - 29}" width="${wide}" height="58" rx="29" fill="${PAPER}" ${ring(3)}/>`
    const slot = (i: number) => 180 + (i - (CLES_THINGS - 1) / 2) * STRIP.step
    const listed = THINGS.map((thing, i) => {
      const node = group(strip, `<g transform="scale(.74)">${thing}</g>`)
      place(node, slot(i), STRIP.y)
      return node
    })
    const dark = pick(scene, '.dark')
    const ray = pick(scene, '.ray')
    const [startX, startY] = [CLES_START[0], CLES_START[1] + 24]
    const pawn = arena.mine({ height: TALL, x: startX, y: startY, shadow: false }, pick(scene, '.player'))
    const lamp = group(pawn.node, `${inked('M-5.5 18H5.5V-6H-5.5Z', '#c8504a', 2.6)}${inked('M-6-5H6L10-17H-10Z', '#e6ebf0', 2.6)}<ellipse cy="-17" rx="10" ry="3.6" fill="#fff3b8" ${ring(2.2)}/>`)
    place(lamp, 24, -34)
    const beam = () => ({ x: pawn.x, y: pawn.y - AHEAD })
    const walk = (x: number, y: number) => {
      pawn.moveTo(x, y)
      place(ray, x, y)
      place(dark, x, y - AHEAD)
    }
    walk(startX, startY)

    return async () => {
      const found: number[] = []
      const round = arena.countdown(plan.durationMs)
      const held = new Set<MiniKey>()
      const left = new Set(things.keys())
      let goal = { x: startX, y: startY }
      let watched = -1
      let since = 0

      const aim = ({ x, y }: { x: number; y: number }) => {
        goal = { x: clamp(x, FIELD.left, FIELD.right), y: clamp(y, FIELD.top, FIELD.bottom) }
      }
      const follow = ({ x, y }: { x: number; y: number }) => aim({ x, y: y + BEHIND })
      arena.listen({
        down: follow,
        move: follow,
        hover: follow,
        key: (key, down) => {
          if (!ARROW_STEPS[key]) return
          if (down) held.add(key)
          else held.delete(key)
        },
      })
      const find = (i: number, t: number) => {
        left.delete(i)
        found.push(Math.min(Math.round(t), plan.durationMs))
        gauge.setAttribute('stroke-dasharray', '0 100')
        arena.sound('correct')
        arena.note(found.length)
        arena.buzz(18)
        const [x, y] = plan.spots[i]
        arena.sparks(x, y, [GOLD, '#fff2cf'], 14, 0.7)
        strip.append(things[i])
        void arena
          .tween(320, (e, k) => place(things[i], mix(x, slot(i), e), mix(y, STRIP.y, e) - 30 * Math.sin(Math.PI * k), `scale(${mix(1.25, 0.74, e).toFixed(3)})`))
          .then(() => {
            things[i].remove()
            group(listed[i], at(17, 15, `<g transform="scale(.72)">${tick}</g>`))
          })
        if (left.size === 0) round.finish()
      }
      arena.loop((t, dt) => {
        if (held.size > 0) {
          const [dx, dy] = [...held].reduce(([a, b], key) => [a + (ARROW_STEPS[key]?.[0] ?? 0), b + (ARROW_STEPS[key]?.[1] ?? 0)], [0, 0])
          aim({ x: goal.x + dx * PACE * dt, y: goal.y + dy * PACE * dt })
        }
        const k = 1 - Math.exp(-dt / 34)
        const [dx, dy] = [(goal.x - pawn.x) * k, (goal.y - pawn.y) * k]
        const moving = Math.hypot(dx, dy) > 0.5
        pawn.lift = moving ? 5 * Math.abs(Math.sin(t / 60)) : 0
        pawn.tilt = clamp(dx * 0.9, -12, 12)
        walk(pawn.x + dx, pawn.y + dy)
        const { x, y } = beam()
        const near = [...left].find((i) => Math.hypot(plan.spots[i][0] - x, plan.spots[i][1] - y) <= CLES_REACH) ?? -1
        if (near !== watched) {
          watched = near
          since = t
        }
        if (near < 0) return void gauge.setAttribute('stroke-dasharray', '0 100')
        // Il la reconnaît : l'anneau se ferme autour d'elle.
        place(look, plan.spots[near][0], plan.spots[near][1])
        gauge.setAttribute('stroke-dasharray', `${(100 * clamp((t - since) / CLES_LOOK_MS, 0, 1)).toFixed(0)} 100`)
        if (t - since >= CLES_LOOK_MS && t <= plan.durationMs) find(near, t)
      })
      await round.over

      return {
        measure: { id: 'cles', found },
        async reveal() {
          // On rallume : ce qui manquait était là.
          gauge.setAttribute('stroke-dasharray', '0 100')
          pawn.tilt = 0
          pawn.lift = 0
          pawn.draw()
          await arena.tween(300, (e) => [dark, ray].forEach((node) => node.setAttribute('opacity', (1 - e).toFixed(2))))
          if (left.size > 0) {
            await arena.tween(420, (_, k) => left.forEach((i) => place(things[i], plan.spots[i][0], plan.spots[i][1], `scale(${(1 + 0.3 * Math.sin(3 * Math.PI * k) ** 2).toFixed(3)})`)), linear)
            return
          }
          arena.sound('bell')
          arena.sparks(pawn.x, pawn.y - 50, [GOLD, '#fff2cf', RED], 24, 0.8)
          await arena.tween(
            460,
            (_, k) => {
              pawn.lift = 44 * Math.sin(Math.PI * k)
              pawn.draw()
            },
            easeOut
          )
        },
      }
    }
  },
}
