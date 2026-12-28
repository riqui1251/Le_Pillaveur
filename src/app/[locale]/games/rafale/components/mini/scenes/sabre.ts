import { clamp, farFrom } from '@/lib/rafale/mini/kit'
import { sabreAt } from '@/lib/rafale/mini/sabre'
import type { MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

/** Le bord de la cagette : tout en sort, tout y retombe. */
const RIM = 424
const PAWN = 76
/** Le doigt posé ne coupe rien : il faut un vrai geste, cette distance en si peu de temps. */
const SWING = 14
const SWING_MS = 70
const TRAIL_MS = 130
const GRAVITY = 0.0012
const COLUMN = 60

type Fruit = { r: number; juice: string; whole: string; half: string }

const oval = (rx: number, ry: number) => `M${-rx} 0A${rx} ${ry} 0 1 1 ${rx} 0A${rx} ${ry} 0 1 1 ${-rx} 0Z`
/** Un fruit entier, et sa moitié du bas, la chair sur le dessus. */
function fruit(rx: number, ry: number, skin: string, shade: string, juice: string, details: { whole: string; rim: string; flesh: string }): Fruit {
  const half = `M${-rx} 0A${rx} ${ry} 0 0 0 ${rx} 0Z`
  const thick = ry * 0.36
  return {
    r: (rx + ry) / 2,
    juice,
    whole:
      halo(oval(rx, ry), 8) +
      inked(oval(rx, ry), skin) +
      flat(`M${rx * 0.36} ${-ry * 0.86}A${rx * 0.94} ${ry * 0.94} 0 0 1 ${-rx * 0.5} ${ry * 0.8}A${rx * 1.25} ${ry * 1.25} 0 0 0 ${rx * 0.36} ${-ry * 0.86}Z`, shade, 'opacity=".75"') +
      details.whole +
      line(`M${-rx * 0.62} ${-ry * 0.3}A${rx * 0.7} ${ry * 0.7} 0 0 1 ${-rx * 0.18} ${-ry * 0.66}`, '#fff', 4, 'opacity=".85"'),
    half:
      halo(half, 7) +
      inked(half, skin) +
      flat(`M${rx * 0.94} 2A${rx * 0.94} ${ry * 0.94} 0 0 1 ${-rx * 0.4} ${ry * 0.84}A${rx * 1.3} ${ry * 1.3} 0 0 0 ${rx * 0.94} 2Z`, shade, 'opacity=".75"') +
      `<ellipse rx="${rx}" ry="${thick}" fill="${details.rim}" ${ring(2.8)}/><ellipse rx="${rx - 5}" ry="${thick - 3}" fill="${juice}"/>` +
      details.flesh,
  }
}
const seeds = (spots: readonly (readonly [number, number])[], color: string) =>
  spots.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="1.7" fill="${color}"/>`).join('')
/** Dans l'ordre du plan : pastèque, orange, pomme, citron, kiwi. */
const FRUITS: readonly Fruit[] = [
  fruit(37, 34, '#4fae4e', '#2c7a3a', '#f0525c', {
    whole: line('M-19-28C-31-10-31 10-19 28M-6-33C-13-12-13 12-6 33M9-33C15-12 15 12 9 33M21-27C31-10 31 10 21 27', '#23692f', 5),
    rim: '#e4f5c8',
    flesh: seeds([[-19, 1], [-8, -4], [-3, 4], [7, -1], [18, 2]], '#33161a'),
  }),
  fruit(29, 28, '#f7932a', '#d5690f', '#ffb648', {
    whole: `${inked('M-3-27C-5-32-1-35 3-34L4-27Z', '#4d8a2c', 2.2)}${seeds([[8, 9], [-8, 12], [14, -4], [-14, 3]], '#d5690f')}`,
    rim: '#fff0cf',
    flesh: line('M-22 0H22M-12-6 12 6M12-6-12 6', '#fff0cf', 2),
  }),
  fruit(29, 27, '#e0363c', '#a31a2b', '#fff0c4', {
    whole: `${line('M0-24C0-31 3-36 6-38', INK, 5.5)}${line('M0-24C0-31 3-36 6-38', '#7a4a22', 2.6)}${inked('M5-31C11-40 22-39 25-34C19-28 10-27 5-31Z', '#5aa73d', 2.2)}`,
    rim: '#ffd9c0',
    flesh: seeds([[-5, 0], [5, 0]], '#6b3a1c'),
  }),
  fruit(32, 24, '#fbd934', '#dda812', '#fff39a', {
    whole: `${inked('M30-7C37-6 41-2 41 0S37 6 30 7Z', '#fbd934', 2.6)}${inked('M-30-7C-36-5-38-2-38 0S-36 5-30 7Z', '#fbd934', 2.6)}`,
    rim: '#fffbe0',
    flesh: line('M-24 0H24M-13-5 13 5M13-5-13 5', '#fffbe0', 2),
  }),
  fruit(27, 24, '#9a6a38', '#6d4520', '#9bd04a', {
    whole: line('M-9 6-7 11M4 9 5 14M12-6 16-3M-16-2-14 3M3-9 6-6', '#6d4520', 2.4),
    rim: '#c9e88a',
    flesh: `<ellipse rx="7" ry="3.4" fill="#f3f9d8"/>${seeds([[-13, 0], [13, 0], [-9, 4], [9, 4], [-9, -4], [9, -4]], '#23301a')}`,
  }),
]
/** La marque de la cagette, au pochoir. */
const STENCIL = `<g transform="rotate(-4)">${flat('M0-9C5-14 17-12 17 1C17 13 8 20 3 18Q0 17-3 18C-8 20-17 13-17 1C-17-12-5-14 0-9Z', '#8a5527')}${flat('M2-12C3-20 10-22 16-21C15-14 9-11 2-12Z', '#8a5527')}</g>`
const SPLAT = 'M-4-21C5-27 13-20 14-12C22-16 28-6 21 1C29 6 22 18 13 14C12 24-2 26-6 17C-14 24-25 15-19 6C-28 3-26-10-17-9C-19-18-11-24-4-21Z'

const slat = (y: number) =>
  `<rect x="18" y="${y}" width="324" height="27" rx="3" fill="#e0aa66" ${ring(3)}/><path d="M28 ${y + 9}H150M176 ${y + 15}H328M60 ${y + 19}H120" stroke="#b97d3c" stroke-width="2.4" stroke-linecap="round"/>`
const post = (x: number) => `<rect x="${x}" y="${RIM - 14}" width="24" height="76" rx="3" fill="#c98d49" ${ring(3)}/>${[RIM + 12, RIM + 42].map((y) => `<circle cx="${x + 12}" cy="${y}" r="3" fill="${INK}"/>`).join('')}`
const stall = (() => {
  const stripes = Array.from({ length: 39 }, (_, i) => {
    const x = -600 + i * 40
    return `<path d="M${x}-146H${x + 40}V-62A20 18 0 0 1 ${x}-62Z" fill="${i % 2 ? CREAM : RED}" ${ring(3)}/>`
  })
  return (
    `<rect x="-600" y="-158" width="1560" height="18" fill="#7d4526" ${ring(3)}/>` +
    stripes.join('') +
    `<rect x="-600" y="484" width="1560" height="900" fill="#1f7f7c" ${ring(3.4)}/>` +
    `<path d="M-600 504H960" stroke="#46a8a2" stroke-width="7"/>` +
    // Le fond de la cagette, vu par-dessus son bord.
    `<rect x="22" y="${RIM - 26}" width="316" height="40" fill="#5b3115" ${ring(3)}/><rect x="22" y="${RIM - 26}" width="316" height="14" fill="#8a5527"/>`
  )
})()

type Piece = { node: SVGGElement; x: number; y: number; vx: number; vy: number; turn: number; spin: number }

/** Salade de fruits : le doigt tranche tout ce qui saute de la cagette, sauf le pion. */
export const sabre: MiniScene<'sabre'> = {
  demo: 'slash',
  pad: 'none',
  align: 'bottom',
  view: [60, 480],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = stall
    scene.innerHTML =
      `<clipPath id="rfm-crate"><path d="M-600-900H960V${RIM}H-600Z"/></clipPath><g class="stains"></g><g clip-path="url(#rfm-crate)" class="air"></g>` +
      `<g class="crate">${slat(RIM)}${slat(RIM + 32)}${post(10)}${post(326)}${at(180, RIM + 31, STENCIL)}</g><g class="pieces"></g><g class="blade"></g>`
    const air = pick(scene, '.air')
    const pieces: Piece[] = []
    const mine = arena.mine({ height: PAWN, x: 180, y: 456, shadow: false }, air)
    const flights = plan.flights.map((flight, i) => {
      const node = group(air, flight.kind > 0 ? FRUITS[flight.kind - 1].whole : '')
      if (flight.kind === 0) arena.pawn(arena.look, { height: PAWN, y: PAWN * 0.47, shadow: false }, node)
      show(node, false)
      return { flight, node, spin: (i % 2 ? 1 : -1) * (0.05 + (i % 3) * 0.03) }
    })
    const blade = pick(scene, '.blade')

    return async () => {
      const cuts: (number | null)[] = plan.flights.map(() => null)
      const round = arena.countdown(plan.durationMs)
      let trail: { x: number; y: number; t: number }[] = []
      let swishedAt = -1e9
      let run = 0
      let hurtAt = -1e9

      const cut = (i: number, x: number, y: number, angle: number, t: number) => {
        const { flight, node } = flights[i]
        cuts[i] = clamp(Math.round(t - flight.atMs), 0, plan.airMs)
        if (flight.kind === 0) {
          hurtAt = t
          arena.sound('skip')
          arena.buzz([30, 30, 40])
          arena.shake(6)
          arena.float(x, y - 44, arena.text('ouch'), '#ffd9d2')
          return
        }
        const { juice, half } = FRUITS[flight.kind - 1]
        show(node, false)
        run += 1
        arena.sound('crunch')
        if (run > 1) arena.note(Math.min(3, run - 1))
        arena.buzz(12)
        arena.sparks(x, y, [juice, '#ffffff'], 10, 0.6)
        const before = sabreAt(plan, flight, t - 8)
        const [vx, vy] = [(x - before.x) / 8, (y - before.y) / 8]
        for (const side of [0, 180]) {
          const out = ((angle + 90 + side) * Math.PI) / 180
          pieces.push({ node: group(pick(scene, '.pieces'), half), x, y, vx: vx + 0.09 * Math.cos(out), vy: vy + 0.09 * Math.sin(out), turn: angle + side, spin: side ? 0.16 : -0.16 })
        }
        const stain = group(pick(scene, '.stains'), flat(SPLAT, juice))
        place(stain, x, y, `rotate(${angle.toFixed(0)}) scale(1.35)`)
        void arena.tween(1_100, (_, k) => stain.setAttribute('opacity', (0.5 * (1 - k)).toFixed(2)), linear).then(() => stain.remove())
      }
      const slash = (a: { x: number; y: number }, b: { x: number; y: number }, t: number, wide = 0) => {
        if (t > plan.durationMs) return
        flights.forEach(({ flight }, i) => {
          if (cuts[i] !== null) return
          const { x, y, k } = sabreAt(plan, flight, t)
          if (k <= 0 || k >= 1 || y > RIM - 6) return
          if (farFrom(x, y, a, b) <= wide + (flight.kind > 0 ? FRUITS[flight.kind - 1].r + 7 : 22)) cut(i, x, y, (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, t)
        })
      }
      arena.listen({
        down: ({ x, y }, t) => {
          trail = [{ x, y, t }]
          run = 0
        },
        move: ({ x, y }, t) => {
          const last = trail[trail.length - 1]
          if (!last) return
          trail.push({ x, y, t })
          const recent = trail.filter((one) => t - one.t <= SWING_MS)
          const swing = recent.slice(1).reduce((sum, one, i) => sum + Math.hypot(one.x - recent[i].x, one.y - recent[i].y), 0)
          if (swing < SWING) return
          slash(last, { x, y }, t)
          if (t - swishedAt < 240) return
          swishedAt = t
          arena.sound('swish')
        },
        up: () => {
          run = 0
        },
        key: (key, down, t) => {
          if (!down || key === '4') return
          const x = key === 'ArrowLeft' || key === '1' ? COLUMN : key === 'ArrowRight' || key === '3' ? 360 - COLUMN : 180
          run = 0
          trail = Array.from({ length: 9 }, (_, i) => ({ x: x + 22 - i * 5.5, y: 70 + i * 42, t: t - 60 + i * 7 }))
          arena.sound('swish')
          slash({ x, y: 60 }, { x, y: RIM }, t, COLUMN - 34)
        },
      })
      /** Une lame qui s'affine vers l'arrière. */
      const edge = (width: number) => {
        const side = (way: 1 | -1) =>
          trail.map(({ x, y }, i) => {
            const [a, b] = [trail[Math.max(0, i - 1)], trail[Math.min(trail.length - 1, i + 1)]]
            const long = Math.hypot(b.x - a.x, b.y - a.y) || 1
            const half = (way * width * i) / trail.length
            return `${(x - ((b.y - a.y) / long) * half).toFixed(1)} ${(y + ((b.x - a.x) / long) * half).toFixed(1)}`
          })
        return `M${[...side(1), ...side(-1).reverse()].join('L')}Z`
      }
      arena.loop((t, dt) => {
        trail = trail.filter((one) => t - one.t < TRAIL_MS)
        blade.innerHTML = trail.length > 2 ? flat(edge(9), GOLD) + flat(edge(5), PAPER) : ''
        let flying = false
        flights.forEach(({ flight, node, spin }, i) => {
          const { x, y, k } = sabreAt(plan, flight, t)
          const here = k > 0 && k < 1 && (cuts[i] === null || flight.kind === 0)
          show(node, here)
          if (flight.kind === 0 && k > -0.04 && k < 1.02) flying = true
          if (!here) return
          const since = t - flight.atMs
          const stunned = cuts[i] === null ? 0 : (since - (cuts[i] as number)) * 0.9
          const angle = flight.kind === 0 ? 11 * Math.sin(since / 170) + stunned : arena.calm ? 0 : since * spin
          place(node, x, y, `rotate(${angle.toFixed(1)})`)
        })
        // Il attend dans la cagette, et disparaît quand c'est lui qui saute.
        mine.y += ((flying ? 540 : 456) - mine.y) * (1 - Math.exp(-dt / 45))
        mine.lift = arena.calm || flying ? 0 : 3 * Math.abs(Math.sin(t / 160))
        mine.tilt = t - hurtAt < 500 ? 7 * Math.sin((t - hurtAt) / 28) : 0
        mine.draw()
        for (const piece of pieces) {
          piece.vy += GRAVITY * dt
          piece.x += piece.vx * dt
          piece.y += piece.vy * dt
          piece.turn += piece.spin * dt
          place(piece.node, piece.x, piece.y, `rotate(${piece.turn.toFixed(1)})`)
        }
        while (pieces.length > 0 && pieces[0].y > 900) pieces.shift()?.node.remove()
      })
      await round.over

      return {
        measure: { id: 'sabre', cuts },
        async reveal(points) {
          blade.innerHTML = ''
          pieces.splice(0).forEach(({ node }) => node.remove())
          flights.forEach(({ node }) => show(node, false))
          mine.tilt = 0
          const from = mine.y
          await arena.tween(200, (e) => mine.moveTo(180, from + (446 - from) * e))
          if (points < 100) return
          arena.sound('bell')
          arena.sparks(180, 380, [GOLD, '#fff2cf', RED, '#4fae4e'], 28, 0.9)
          await arena.tween(
            520,
            (_, k) => {
              mine.lift = 96 * Math.sin(Math.PI * k)
              mine.tilt = 360 * k
              mine.draw()
            },
            linear
          )
        },
      }
    }
  },
}
