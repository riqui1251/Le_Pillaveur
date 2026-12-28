import { createRng } from '@/lib/petit-buveur/rng'
import { mix } from '@/lib/rafale/mini/kit'
import { VIDEUR_NEXT_MS, letsIn, type VideurPick } from '@/lib/rafale/mini/videur'
import { guestsFor } from '../cast'
import { cross } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, PAPER, RED, at, circle, easeOut, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

/** Les places de la file, du premier au dernier : elle s'éloigne vers le fond, en zigzag. */
const PLACES = [
  { x: 180, y: 392, size: 1 },
  { x: 204, y: 326, size: 0.8 },
  { x: 160, y: 282, size: 0.66 },
  { x: 194, y: 248, size: 0.54 },
  { x: 168, y: 222, size: 0.45 },
  { x: 188, y: 202, size: 0.38 },
]
const TALL = 126
const LEAVE_MS = 270

const HEAD = 'M-17 22C-17 12-9 9-9 4C-17 1-20-6-20-13C-20-25-11-33 0-33S20-25 20-13C20-6 17 1 9 4C9 9 17 12 17 22Z'
const face = halo(HEAD, 6) + inked(HEAD, '#f3d9a6', 2.8) + `<ellipse cx="-6.5" cy="-14" rx="3" ry="4.5" fill="${INK}"/><ellipse cx="6.5" cy="-14" rx="3" ry="4.5" fill="${INK}"/>` + line('M-6-3C-3 0 3 0 6-3', INK, 2.6)
const topHat = inked('M-14-30L-17-58H17L14-30Z', '#3c4450', 2.8) + inked('M-15-37H15L14-30H-14Z', RED, 2.2) + inked('M-26-30Q0-22 26-30Q24-24 0-22T-26-30Z', '#3c4450', 2.8)
const board = (inside: string, color: string) =>
  line('M0 42V150', INK, 12) + line('M0 42V150', '#8d97a3', 6) + `<rect x="-42" y="-54" width="84" height="100" rx="14" fill="${PAPER}" ${ring(3.4)}/><rect x="-35" y="-47" width="70" height="86" rx="9" fill="none" stroke="${color}" stroke-width="5"/>${inside}`

const street =
  `<rect x="-600" y="190" width="1560" height="1200" fill="#7d7488" ${ring(3.4)}/><path d="M110 190H262L460 900H-90Z" fill="#c8323c" ${ring(3)}/><path d="M124 190H248L424 900H-54Z" fill="none" stroke="${GOLD}" stroke-width="4" opacity=".8"/>` +
  `<rect x="-600" y="182" width="1560" height="14" fill="#a79db4" ${ring(3)}/>` +
  // L'enseigne et la porte, au fond de la file.
  `<path d="M118 190V84Q118 40 180 40T242 84V190Z" fill="#3a1a12" ${ring(4)}/><path d="M130 190V88Q130 52 180 52T230 88V190Z" fill="#ffd98a" ${ring(3)}/>` +
  [[92, 60], [268, 60]].map(([x, y]) => at(x, y, circle(20, '#ffe99a', 'opacity=".3"') + circle(10, '#ffe99a', ring(3)) + line('M0 11V24', INK, 5))).join('')
const rope = (side: number) =>
  line(`M${180 + side * 66} 408V452`, INK, 13) + line(`M${180 + side * 66} 408V452`, GOLD, 7) + at(180 + side * 66, 402, circle(9, GOLD, ring(3))) + `<ellipse cx="${180 + side * 66}" cy="455" rx="15" ry="5" fill="${GOLD}" ${ring(2.8)}/>`

/** Le videur : chacun son tour, à droite avec un chapeau, à gauche tête nue. */
export const videur: MiniScene<'videur'> = {
  demo: 'sides',
  pad: 'two',
  align: 'bottom',
  view: [40, 474],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = street + at(48, 268, board(face, RED)) + at(312, 268, board(at(0, 8, face + topHat), '#2f9e5b'))
    scene.innerHTML = '<g class="queue"></g><g class="front"></g>'
    const queue = pick(scene, '.queue')
    // Le dernier d'abord : chacun cache un peu celui qui le suit.
    const guests = guestsFor(arena.look, plan.queue, createRng(plan.crowd))
      .map((look, i) => ({ look, i }))
      .reverse()
      .map(({ look }) => arena.pawn(look, { height: TALL }, queue))
      .reverse()
    const stand = (guest: number, rank: number) => {
      const pawn = guests[guest]
      const behind = Math.min(Math.max(0, Math.ceil(rank)), PLACES.length - 1)
      const [a, b] = [PLACES[Math.max(0, behind - 1)], PLACES[behind]]
      const k = behind === 0 ? 1 : 1 - (behind - rank)
      show(pawn.node, rank <= PLACES.length - 1)
      pawn.size = mix(a.size, b.size, k)
      pawn.moveTo(mix(a.x, b.x, k), mix(a.y, b.y, k))
    }
    guests.forEach((_, i) => stand(i, i))
    const pawn = arena.mine({ height: 92, x: 180, y: 474 }, pick(scene, '.front'))
    pick(scene, '.front').insertAdjacentHTML('afterbegin', `${rope(-1)}${rope(1)}<path d="M114 406Q180 446 246 406" fill="none" ${ring(12)}/><path d="M114 406Q180 446 246 406" fill="none" stroke="${RED}" stroke-width="6.5"/>`)

    return async () => {
      const picks: VideurPick[] = []
      const round = arena.countdown(plan.durationMs)
      let shoved: { at: number; side: number } | null = null
      const decide = (side: -1 | 1, t: number) => {
        const now = Math.round(t)
        const last = picks[picks.length - 1]
        if (picks.length === guests.length || now > plan.durationMs || (last && now - last[0] < VIDEUR_NEXT_MS)) return
        const i = picks.push([now, side]) - 1
        const right = side === letsIn(plan, i)
        shoved = { at: t, side }
        arena.pressSide(side > 0 ? 'right' : 'left')
        const guest = guests[i]
        const from = PLACES[0]
        queue.append(guest.node)
        if (right) {
          arena.note(side > 0 ? 2 : 0)
          arena.buzz(12)
        } else {
          arena.sound('skip')
          arena.buzz([30, 30, 30])
          arena.shake(4)
          arena.float(180 + side * 74, 286, arena.text('hey'), '#ffd9d2')
          const wrong = group(scene, cross)
          void arena.tween(520, (_, k) => {
            place(wrong, 180 + side * 132, 268, `scale(${(2.6 - 0.5 * Math.min(1, k * 5)).toFixed(2)})`)
            wrong.setAttribute('opacity', String(Math.min(1, 3 * (1 - k))))
          }, linear).then(() => wrong.remove())
        }
        void arena
          .tween(LEAVE_MS, (e, k) => {
            guest.tilt = side * 26 * Math.sin(Math.PI * k)
            guest.lift = 40 * Math.sin(Math.PI * k)
            guest.size = 1 - 0.3 * e
            guest.moveTo(from.x + side * 250 * e, from.y - 36 * e)
            guest.node.setAttribute('opacity', String(Math.min(1, 2.6 * (1 - k))))
          }, easeOut)
          .then(() => guest.node.remove())
        if (picks.length === guests.length) round.finish()
      }
      arena.listen({
        down: ({ right }, t) => decide(right ? 1 : -1, t),
        key: (key, down, t) => {
          if (down && (key === 'ArrowLeft' || key === 'ArrowRight')) decide(key === 'ArrowRight' ? 1 : -1, t)
        },
      })
      arena.loop((t) => {
        const gone = picks.length
        const last = picks[gone - 1]
        const step = last ? Math.min(1, (t - last[0]) / VIDEUR_NEXT_MS) : 1
        guests.slice(gone).forEach((guest, i) => {
          guest.lift = step < 1 ? 7 * Math.sin(Math.PI * step) : 0
          stand(gone + i, i + 1 - step)
        })
        const since = shoved ? t - shoved.at : 1e9
        const lean = shoved && since < 230 ? Math.sin((Math.PI * since) / 230) * shoved.side : 0
        pawn.tilt = 20 * lean
        pawn.moveTo(180 + 26 * lean, 474)
      })
      await round.over

      return {
        measure: { id: 'videur', picks },
        async reveal() {
          pawn.tilt = 0
          pawn.moveTo(180, 474)
          if (picks.length < guests.length) return
          arena.sound('bell')
          arena.sparks(180, 400, [GOLD, '#fff2cf'], 22, 0.7)
          await arena.tween(
            420,
            (_, k) => {
              pawn.lift = 40 * Math.sin(Math.PI * k)
              pawn.draw()
            },
            linear
          )
        },
      }
    }
  },
}
