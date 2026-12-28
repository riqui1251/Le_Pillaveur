import { pawnEyes } from '@/lib/pawns/render'
import { ANE_ANSWER_MS, ANE_LOOK_MS, ANE_SPIN_MS, anePinned, type AnePin } from '@/lib/rafale/mini/ane'
import { clamp, mix } from '@/lib/rafale/mini/kit'
import { pips } from '../drawings'
import { ARROW_STEPS, type MiniKey, type MiniScene } from '../mini-arena'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, easeBoth, easeIn, easeOut, flat, group, halo, inked, line, linear, pick, place, ring, show } from '../svg'

const PAWN = 88
const FLOOR = 468
/** À quel point elle est bien mise pour qu'il soit content, et pour qu'il danse. */
const GOOD = 0.6
const GREAT = 0.9
/** Au clavier, la queue avance de tant d'unités par milliseconde. */
const PACE = 0.32

/** L'âne en carton, tourné vers la droite. (0, 0) : là où sa queue s'accroche. */
const donkey = (() => {
  const body = 'M0-4C4-20 26-26 52-22C74-19 90-24 102-34L118-62C116-70 122-80 134-80C150-80 160-66 168-52C174-42 170-32 158-32C148-32 140-40 132-42L122-14C120 4 118 20 114 34V84H98V46C78 52 48 52 30 46V84H14V40C4 28-4 12 0-4Z'
  const far = 'M36 40V84H50V44ZM80 44V84H94V40Z'
  const ear = 'M0 0C-12-8-15-28-8-38C2-32 8-14 6-1Z'
  return (
    halo(body, 12) +
    halo(far, 12) +
    at(131, -76, `<g transform="rotate(24)">${halo(ear, 12)}</g>`) +
    at(122, -73, `<g transform="rotate(-14)">${halo(ear, 12)}</g>`) +
    inked(far, '#7b7f92', 2.8) +
    at(131, -76, `<g transform="rotate(24)">${inked(ear, '#7b7f92', 2.8)}</g>`) +
    inked(body, '#a3a8ba') +
    flat('M0 6C20 30 80 34 116 8C116 24 114 30 112 36C80 52 40 50 26 44C8 34 0 20 0 6Z', '#e9e6ea', 'opacity=".85"') +
    `<path d="M14 72H30V84H14ZM98 72H114V84H98Z" fill="#3d3a48" ${ring(2.4)}/>` +
    at(122, -73, `<g transform="rotate(-14)">${inked(ear, '#a3a8ba', 2.8)}${flat('M-2-7C-8-14-10-24-7-31C-1-25 3-14 2-7Z', '#f0b3b8')}</g>`) +
    // La crinière, le museau, l'œil et le foulard.
    inked('M112-74C104-68 102-60 104-52C96-50 92-42 96-34C88-32 82-26 84-20C94-22 100-28 104-36L118-60Z', '#4a4657', 2.6) +
    inked('M150-52C160-60 170-50 171-42C171-34 164-31 156-32C148-33 145-44 150-52Z', '#e9e6ea', 2.6) +
    `<ellipse cx="164" cy="-46" rx="2.2" ry="3.2" fill="${INK}"/>` +
    line('M152-38C156-35 162-35 166-38', INK, 2.4) +
    `<ellipse cx="139" cy="-62" rx="7.5" ry="9" fill="#fff" ${ring(2.4)}/><ellipse cx="141.5" cy="-60" rx="3.4" ry="4.6" fill="${INK}"/>` +
    inked('M100-30 128-20 124-4 98-14Z', RED, 2.8) +
    [[108, -20], [118, -14]].map(([x, y]) => at(x, y, circle(2.2, CREAM))).join('')
  )
})()
const spot = `${line('M-13-13 13 13M13-13-13 13', PAPER, 12)}${line('M-13-13 13 13M13-13-13 13', RED, 6)}`
/** Sa queue. (0, 0) : la punaise. */
const tail =
  line('M0 0C-14 6-16 22-10 34', CREAM, 16) +
  line('M0 0C-14 6-16 22-10 34', INK, 9.5) +
  line('M0 0C-14 6-16 22-10 34', '#a3a8ba', 4.5) +
  halo('M-14 32C-24 42-22 58-12 66C-2 60 2 44-5 32Z', 7) +
  inked('M-14 32C-24 42-22 58-12 66C-2 60 2 44-5 32Z', '#4a4657', 2.8) +
  circle(7.5, GOLD, ring(2.8)) +
  circle(2.4, '#fff')

const BUNTING = [RED, GOLD, '#2f9aa0', CREAM, '#e8788a']
const balloon = (x: number, y: number, color: string, shade: string) =>
  line(`M${x} ${y + 38}C${x - 10} ${y + 70} ${x + 10} ${y + 90} ${x} ${y + 130}`, INK, 2.6) +
  at(x, y, `${inked('M-4 35H4L6 42H-6Z', color, 2.4)}<ellipse rx="29" ry="36" fill="${color}" ${ring(3)}/>${flat('M12-32C34-20 32 22 6 34C24 14 26-14 12-32Z', shade, 'opacity=".6"')}${line('M-16-12C-15-20-11-25-6-27', '#fff', 5, 'opacity=".85"')}`)
const party = (() => {
  const dip = (x: number) => 26 + 24 * Math.sin((Math.PI * (((x % 200) + 200) % 200)) / 200)
  const xs = Array.from({ length: 63 }, (_, i) => -600 + i * 25)
  return (
    [[-52, 180, 0], [412, 210, 1], [-110, 330, 2], [470, 350, 0]].map(([x, y, i]) => balloon(x, y, ['#e8788a', '#f0b23e', '#4fa7a0'][i], ['#b5455c', '#b9741a', '#246d69'][i])).join('') +
    line(xs.map((x, i) => `${i ? 'L' : 'M'}${x} ${dip(x).toFixed(1)}`).join(''), INK, 3) +
    xs.slice(1).map((x, i) => at(x - 12.5, dip(x - 12.5), inked('M-9 0H9L0 20Z', BUNTING[i % BUNTING.length], 2.4))).join('') +
    `<rect x="-600" y="436" width="1560" height="900" fill="#b97a4a" ${ring(3.4)}/><rect x="-600" y="424" width="1560" height="16" fill="${CREAM}" ${ring(3)}/>` +
    line('M-600 462H960M-600 492H960M-600 530H960', '#94582f', 3)
  )
})()
/** L'intérieur du bandeau : du tissu sombre à pois, et rien d'autre. */
const cloth = (() => {
  const dots = Array.from({ length: 17 * 16 }, (_, i) => {
    const [row, column] = [Math.floor(i / 17), i % 17]
    return `<circle cx="${-588 + column * 96 + (row % 2) * 48}" cy="${-160 + row * 62}" r="8" fill="#43336b"/>`
  }).join('')
  return `<rect x="-640" y="-900" width="1640" height="2300" fill="#2c2049" ${ring(4)}/>${dots}`
})()
const star = `${inked('M0-11 3.2-3.8 11-3.4 5 1.8 7 9.4 0 5.2-7 9.4-5 1.8-11-3.4-3.2-3.8Z', GOLD, 2.6)}`

/** La queue de l'âne : on le voit un instant, puis il faut la remettre les yeux bandés. */
export const ane: MiniScene<'ane'> = {
  demo: 'choose',
  pad: 'none',
  align: 'middle',
  view: [48, 474],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML = party
    scene.innerHTML = `<g class="posters"></g><g class="cloth" style="display:none">${cloth}</g><g class="player"></g><g class="tail">${tail}</g><g class="stars" style="display:none">${`<g>${star}</g>`.repeat(4)}</g>`
    const posters = plan.donkeys.map(({ x, y, way, size }) => {
      const node = group(pick(scene, '.posters'), `<g class="sway"><g transform="scale(${way} 1)">${donkey}</g><g class="spot">${spot}</g></g>`)
      place(node, x, y, `scale(${size})`)
      show(node, false)
      return { node, sway: pick(node, '.sway'), spot: pick(node, '.spot') }
    })
    const blindfold = pick(scene, '.cloth')
    const stars = pick(scene, '.stars')
    const queue = pick(scene, '.tail')
    const mark = pips(scene, plan.donkeys.length, 180, 454)
    const sideOf = (i: number) => (plan.donkeys[i].way === 1 ? 50 : 310)
    const pawn = arena.mine({ height: PAWN, x: sideOf(0), y: FLOOR }, pick(scene, '.player'))
    const hold = (dx = 0, dy = 0) => place(queue, pawn.x + (pawn.x < 180 ? 34 : -34) + dx, pawn.y - 52 - pawn.lift + dy, 'scale(.8)')
    hold()
    queue.setAttribute('class', 'tail mine')
    show(posters[0].node, true)
    // Ses yeux sont sous le bandeau, où que ce pion les ait.
    let band: SVGGElement | null = null
    const blind = (on: boolean) => {
      if (!band) {
        const eyes = pawnEyes(arena.look)
        const k = PAWN / 142
        band = group(pawn.node, `<g>${line('M-22 0H22', INK, 19)}${line('M-22 0H22', RED, 12.5)}${line('M-20-3H8', '#ff9d96', 2.6)}</g>`)
        place(band, ((eyes?.x ?? 50) - 50) * k, ((eyes?.y ?? 60) - 126) * k, `rotate(${eyes?.tilt ?? 0})`)
      }
      show(band, on)
    }

    return async () => {
      const pins: (AnePin | null)[] = []
      const held = new Set<MiniKey>()
      let cursor: { x: number; y: number } | null = null
      /** Le doigt a choisi : la queue part. */
      let pin: ((x: number, y: number, t: number) => void) | null = null
      arena.listen({
        down: ({ x, y }, t) => pin?.(x, y, t),
        hover: ({ x, y }) => {
          if (!pin) return
          cursor = { x, y }
          place(queue, x, y)
        },
        key: (key, down, t) => {
          if (key === ' ') {
            if (down) pin?.(cursor?.x ?? 180, cursor?.y ?? 266, t)
          } else if (ARROW_STEPS[key]) {
            if (down) held.add(key)
            else held.delete(key)
          }
        },
      })
      arena.loop((t, dt) => {
        if (!pin || held.size === 0) return
        const [dx, dy] = [...held].reduce(([a, b], key) => [a + (ARROW_STEPS[key]?.[0] ?? 0), b + (ARROW_STEPS[key]?.[1] ?? 0)], [0, 0])
        cursor = { x: clamp((cursor?.x ?? 180) + dx * PACE * dt, 0, 360), y: clamp((cursor?.y ?? 266) + dy * PACE * dt, 40, 440) }
        place(queue, cursor.x, cursor.y)
      })

      let from = 0
      for (const [i, one] of plan.donkeys.entries()) {
        const { node, sway } = posters[i]
        const blindAt = from + plan.showMs
        const openAt = blindAt + ANE_SPIN_MS
        if (i > 0) {
          show(node, true)
          const start = pawn.x
          arena.sound('hop')
          void arena.tween(260, (e, k) => {
            pawn.lift = 44 * Math.sin(Math.PI * k)
            pawn.moveTo(mix(start, sideOf(i), e), FLOOR)
            hold()
          })
          void arena.tween(220, (e) => place(node, one.x, one.y, `scale(${(one.size * (0.7 + 0.3 * e)).toFixed(3)})`))
        }
        await arena.until(blindAt)
        // Le bandeau tombe devant ses yeux, et on le fait tourner.
        arena.sound('whoosh')
        show(blindfold, true)
        blind(true)
        show(stars, true)
        void arena.tween(150, (e) => place(blindfold, 0, -1_300 * (1 - e)))
        const start = pawn.x
        void arena.tween(
          ANE_SPIN_MS,
          (e, k) => {
            pawn.tilt = arena.calm ? 0 : 14 * Math.sin(4 * Math.PI * k) * (1 - k)
            pawn.moveTo(start, FLOOR)
            hold()
            Array.from(stars.children).forEach((node, n) => {
              const turn = 2 * Math.PI * (e * 1.4 + n / 4)
              place(node, pawn.x + 34 * Math.cos(turn), pawn.y - PAWN - 6 + 10 * Math.sin(turn), `scale(${(0.8 + 0.2 * Math.sin(turn)).toFixed(2)})`)
            })
          },
          linear
        )
        await arena.until(openAt)
        show(stars, false)
        arena.say('pin', true)
        cursor = null
        const placed = await new Promise<AnePin | null>((resolve) => {
          const late = arena.at(openAt + ANE_ANSWER_MS, () => resolve(null))
          pin = (x, y, t) => {
            const ms = Math.round(t - openAt)
            if (ms < 0 || ms > ANE_ANSWER_MS) return
            late()
            resolve([Math.round(clamp(x, -900, 1_260)), Math.round(clamp(y, -900, 1_380)), ms])
          }
        })
        pin = null
        arena.hush()
        pins.push(placed)
        const done = placed ? anePinned(one, placed) : 0
        if (placed) {
          const [x, y] = [pawn.x, pawn.y - 52]
          arena.sound('knock')
          arena.buzz(14)
          void arena.tween(90, (e) => place(queue, mix(x, placed[0], e), mix(y, placed[1], e), `scale(${mix(0.8, one.size, e).toFixed(2)})`))
        }
        await arena.wait(110)
        // Bas le bandeau : chacun voit où il l'a mise.
        void arena.tween(190, (e) => place(blindfold, 0, 1_500 * e), easeIn).then(() => show(blindfold, false))
        blind(false)
        mark(i, done >= GOOD)
        if (done >= GOOD) {
          arena.note(Math.min(3, pins.filter((other, n) => other && anePinned(plan.donkeys[n], other) >= GOOD).length))
          arena.sparks(one.x, one.y, [GOLD, '#fff2cf', RED], done >= GREAT ? 20 : 10, 0.7)
        } else {
          arena.sound('skip')
          arena.buzz([30, 30, 40])
        }
        const words = done >= GREAT ? arena.text('spot') : done >= GOOD ? arena.text('near') : arena.text('astray')
        arena.float(clamp(placed?.[0] ?? one.x, 60, 300), clamp((placed?.[1] ?? one.y) - 26, 120, 420), words, done >= GOOD ? '#fff2cf' : '#ffd9d2')
        void arena.tween(
          380,
          (_, k) => {
            const wag = Math.sin(6 * Math.PI * k) * (1 - k)
            sway.setAttribute('transform', done >= GOOD ? `translate(0 ${(-14 * Math.sin(Math.PI * k)).toFixed(1)})` : `rotate(${(5 * wag).toFixed(1)})`)
            if (placed) place(queue, placed[0], placed[1] - (done >= GOOD ? 14 * Math.sin(Math.PI * k) : 0), `scale(${one.size}) rotate(${(done >= GOOD ? 30 * wag : 0).toFixed(1)})`)
            pawn.lift = done >= GOOD ? 30 * Math.sin(Math.PI * k) : 0
            pawn.draw()
          },
          linear
        )
        from = openAt + (placed?.[2] ?? ANE_ANSWER_MS) + ANE_LOOK_MS
        await arena.until(from)
        if (i < plan.donkeys.length - 1) {
          show(node, false)
          hold()
        }
      }

      return {
        measure: { id: 'ane', pins },
        async reveal(points) {
          if (points < 90) return
          arena.sound('bell')
          arena.sparks(pawn.x, pawn.y - 60, [GOLD, '#fff2cf', RED], 26, 0.8)
          await arena.tween(460, (_, k) => {
            pawn.lift = 46 * Math.sin(Math.PI * easeBoth(k))
            pawn.draw()
          }, easeOut)
        },
      }
    }
  },
}
