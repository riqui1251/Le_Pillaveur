import { createRng } from '@/lib/petit-buveur/rng'
import { crowdPlaces } from '@/lib/rafale/mini/foule'
import { crowdFor, lookalikes } from '../cast'
import type { MiniKey, MiniScene } from '../mini-arena'
import type { StagePawn } from '../stage-pawn'
import { GOLD, INK, PAPER, at, group, linear, pick, place, show } from '../svg'

const HEIGHT = 94
/** Au clavier, on commence au milieu de la foule. */
const MIDDLE = 16
const STEPS: Partial<Record<MiniKey, readonly [dx: number, dy: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
const TILES = ['#5a3474', '#4a2a63', '#6d3f7f', '#53306e']
const FACETS = ['#f3ead3', '#aeb9c2', '#efc872', '#d6dee4']

const danceFloor = (() => {
  const vanishing = -260
  const rows = [58, 98, 146, 204, 274, 358, 460, 584, 740, 940]
  const point = (column: number, y: number) => `${(180 + ((column - 6) * 84 * (y - vanishing)) / (480 - vanishing)).toFixed(1)} ${y}`
  let tiles = ''
  rows.slice(1).forEach((bottom, r) => {
    const top = rows[r]
    for (let c = -4; c < 16; c += 1)
      tiles += `<path d="M${point(c, top)}L${point(c + 1, top)}L${point(c + 1, bottom)}L${point(c, bottom)}Z" fill="${TILES[(c * 3 + r * 5 + 12) % 4]}"/>`
  })
  return tiles
})()

const mirrorBall = (() => {
  let facets = ''
  for (let r = -2; r <= 2; r += 1)
    for (let c = -3; c <= 3; c += 1)
      facets += `<rect x="${c * 9.4 - 4}" y="${r * 9.6 - 4}" width="8" height="8" rx="1.5" fill="${FACETS[(r * 3 + c + 12) % 4]}"/>`
  return (
    `<clipPath id="rfm-ball"><circle r="27"/></clipPath><circle r="29" fill="#6f7c86" stroke="${INK}" stroke-width="3.4"/><g clip-path="url(#rfm-ball)">${facets}</g>` +
    `<path d="M-17-13A23 23 0 0 1-4-22" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`
  )
})()

/** Où es-tu ? : retrouver son pion au milieu de ses sosies. */
export const foule: MiniScene<'foule'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [100, 200],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = `${danceFloor}<path d="M180-300V10" stroke="${INK}" stroke-width="4"/>${at(180, 26, mirrorBall)}`
    // La foule est prête sous la consigne, invisible : ses dessins ont le temps d'arriver.
    scene.innerHTML = '<g class="crowd" opacity="0"></g>'
    const crowd = pick(scene, '.crowd')
    const places = crowdPlaces(plan.crowd)
    const rng = createRng(plan.crowd)
    const looks = places.map(() => arena.look)
    const free = rng.shuffle(places.map((_, i) => i).filter((i) => i !== plan.me))
    const twins = lookalikes(arena.look)
    const others = crowdFor(arena.look, rng)
    free.forEach((spot, i) => {
      looks[spot] = i < twins.length ? twins[i] : others[(i - twins.length) % others.length]
    })
    const twinSpots = new Set(free.slice(0, twins.length))
    const pawns = places.map(({ x, y, size, mirrored }, i) =>
      arena.pawn(looks[i], { height: HEIGHT * size, x, y, mirrored: mirrored && i !== plan.me && !twinSpots.has(i) }, crowd)
    )

    return async () => {
      crowd.setAttribute('opacity', '1')
      arena.flash()
      arena.ambient('swish')
      const round = arena.countdown(plan.durationMs)
      const shaken = new Map<StagePawn, number>()
      let ms: number | null = null
      let misses = 0
      let pointed: number | null = null
      const ring = group(
        scene,
        `<ellipse rx="34" ry="46" fill="none" stroke="${INK}" stroke-width="9"/><ellipse rx="34" ry="46" fill="none" stroke="${PAPER}" stroke-width="5"/>`
      )
      show(ring, false)

      const point = (spot: number, t: number) => {
        if (ms !== null) return
        if (spot === plan.me) {
          ms = Math.min(plan.durationMs, Math.round(t))
          return round.finish()
        }
        misses += 1
        arena.sound('skip')
        arena.buzz([20, 20, 20])
        const pawn = pawns[spot]
        shaken.set(pawn, t)
        arena.float(pawn.x, pawn.y - pawn.height - 2, arena.text('notYou'))
      }
      const step = ([dx, dy]: readonly [number, number]) => {
        if (pointed === null) return MIDDLE
        const from = pawns[pointed]
        const [next] = pawns
          .map((pawn, i) => ({ i, dx: pawn.x - from.x, dy: pawn.y - from.y }))
          .filter((to) => to.i !== pointed && (dx ? Math.sign(to.dx) === dx && Math.abs(to.dy) < 30 : Math.sign(to.dy) === dy && Math.abs(to.dy) > 30))
          .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))
        return next?.i ?? pointed
      }
      arena.listen({
        down: ({ x, y }, t) => {
          // Du premier rang au dernier : on touche celui qu'on voit.
          for (let i = pawns.length - 1; i >= 0; i -= 1) {
            const pawn = pawns[i]
            if (Math.abs(x - pawn.x) <= 0.3 * pawn.height && y <= pawn.y + 3 && y >= pawn.y - 0.88 * pawn.height) return point(i, t)
          }
        },
        key: (key, down, t) => {
          if (!down) return
          if (key === ' ') {
            if (pointed !== null) point(pointed, t)
            return
          }
          const way = STEPS[key]
          if (!way) return
          pointed = step(way)
          show(ring, true)
          place(ring, pawns[pointed].x, pawns[pointed].y - 42)
        },
      })
      arena.loop((t) =>
        pawns.forEach((pawn, i) => {
          const beat = t / 210 + places[i].beat * 9
          const since = t - (shaken.get(pawn) ?? -1_000)
          pawn.lift = arena.calm ? 0 : 5 * Math.abs(Math.sin(beat))
          pawn.tilt = since < 320 ? 12 * Math.sin(since / 24) : arena.calm ? 0 : 3 * Math.sin(beat)
          pawn.draw()
        })
      )
      await round.over

      const found = ms as number | null
      return {
        measure: { id: 'foule', ms: found, misses: Math.min(misses, 60) },
        async reveal() {
          ring.remove()
          const mine = pawns[plan.me]
          void arena.tween(180, (e) =>
            pawns.forEach((pawn) => {
              if (pawn !== mine) pawn.node.setAttribute('opacity', String(1 - 0.72 * e))
            })
          )
          crowd.append(mine.node)
          mine.tilt = 0
          arena.view = [mine.y - 100, mine.y + 14]
          const halo = group(
            scene,
            `<circle r="52" fill="none" stroke="${INK}" stroke-width="11"/><circle r="52" fill="none" stroke="${GOLD}" stroke-width="6"/>`
          )
          void arena.tween(260, (e) => place(halo, mine.x, mine.y - mine.height * 0.46, `scale(${2 - e})`))
          if (found !== null) {
            arena.sound('bell')
            arena.sparks(mine.x, mine.y - 50, [GOLD, '#fff2cf'], 20, 0.6)
          }
          await arena.tween(
            420,
            (_, k) => {
              mine.lift = (found === null ? 8 : 26) * Math.abs(Math.sin(2 * Math.PI * k))
              mine.draw()
            },
            linear
          )
        },
      }
    }
  },
}
