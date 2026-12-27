import { clamp } from '@/lib/rafale/mini/kit'
import { TOC_HUSH_MS, TOC_LAST_MS, TOC_RING, TOC_TURN_MS, tocPatienceMs } from '@/lib/rafale/mini/toc'
import { RAFALE_GOOD_POINTS } from '@/lib/rafale/solo'
import { bubble, door, lantern, lightBehindDoor } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { GOLD, INK, RED, at, group, line, linear, pick, pickAll, place } from '../svg'

const DOOR_LINE = 48
const MY_LINE = 80

/** Toc toc : la porte frappe, on refait les mêmes coups ; le judas s'ouvre, puis la porte. */
export const toc: MiniScene<'toc'> = {
  demo: 'rhythm',
  pad: 'one',
  align: 'bottom',
  view: [28, 474],
  mount(arena, plan) {
    const { scene } = arena
    const end = plan.knocks[plan.knocks.length - 1]
    const x = (t: number) => 84 + (t / end) * 222
    arena.back.innerHTML =
      `<rect x="-600" y="446" width="1560" height="700" fill="#2b2f3a"/><path d="M-600 446H960" stroke="${INK}" stroke-width="4"/>` + at(40, 160, lantern)
    const track = (y: number, name: string, marks: string) =>
      `<text x="24" y="${y + 5}" class="rfm-track" fill="${INK}">${name}</text><path d="M80 ${y}H330" stroke="#cbbd99" stroke-width="3" stroke-linecap="round"/>${marks}`
    scene.innerHTML =
      `<g transform="translate(204 448) scale(.9)"><g class="door">${door}</g></g>` +
      `<rect x="10" y="28" width="340" height="72" rx="16" fill="#fffaf0" stroke="${INK}" stroke-width="3"/>` +
      track(DOOR_LINE, arena.text('door'), '<g class="heard"></g>') +
      track(MY_LINE, arena.text('mine'), '<g class="rings"></g><g class="given"></g>') +
      `<g class="needle">${line('M0 37V93', INK, 8)}${line('M0 37V93', GOLD, 3.5)}</g>`
    // Un rond vide par coup attendu : on voit combien il en faut, et où ils tombent.
    const rings = plan.knocks.map((t) => {
      const ring = group(pick(scene, '.rings'), `<circle r="12.5" fill="#fffdf6" stroke="#9c8c63" stroke-width="3"/>`)
      place(ring, x(t), MY_LINE, 'scale(0)')
      return ring
    })
    const needle = pick(scene, '.needle')
    place(needle, x(0), 0)
    const whole = pick(scene, '.door')
    const leaf = pick(whole, '.leaf')
    const knocker = pick(whole, '.knocker')
    const pawn = arena.mine({ height: 112, x: 70, y: 468 })

    const dot = (parent: Element, px: number, py: number, color: string) => {
      const node = group(parent, `<circle r="8" fill="${color}" stroke="${INK}" stroke-width="2.8"/>`)
      void arena.tween(130, (e) => place(node, px, py, `scale(${1.8 - 0.8 * e})`))
    }
    const rattle = (force: number) => {
      if (arena.calm) return
      void arena.tween(150, (_, k) => place(whole, Math.sin(k * 20) * force * (1 - k), 0), linear)
    }
    const wave = (px: number, py: number, color: string) => {
      const node = group(scene, `<circle r="20" fill="none" stroke="${color}" stroke-width="6"/>`)
      void arena
        .tween(300, (e, k) => {
          place(node, px, py, `scale(${1 + 2 * e})`)
          node.setAttribute('opacity', String(1 - k))
        })
        .then(() => node.remove())
    }

    return async () => {
      /** Le trait passe une fois avec la porte, puis attend le premier coup du joueur pour repartir. */
      let since: number | null = null
      let waiting = false
      arena.loop((t) => {
        place(needle, x(since === null ? 0 : clamp(t - since, 0, end)), 0)
        if (waiting) place(rings[0], x(0), MY_LINE, `scale(${(arena.calm ? 1.12 : 1 + 0.2 * Math.abs(Math.sin(t / 230))).toFixed(3)})`)
      })
      await arena.until(TOC_HUSH_MS)
      arena.restart(TOC_HUSH_MS)
      arena.say('listen')
      since = 0
      for (const t of plan.knocks) {
        await arena.until(t)
        // La consigne elle-même : elle s'entend aussi à une table en ligne.
        arena.sound('door')
        arena.buzz(18)
        rattle(5)
        wave(204, 250, '#ffd98a')
        dot(pick(scene, '.heard'), x(t), DOOR_LINE, RED)
      }
      await arena.until(end + TOC_TURN_MS)
      arena.restart(end + TOC_TURN_MS)
      arena.say('answer', true)
      const round = arena.countdown(plan.answerMs)
      since = null
      waiting = true
      rings.slice(1).forEach((ring, i) => void arena.tween(160, (e) => place(ring, x(plan.knocks[i + 1]), MY_LINE, `scale(${e.toFixed(3)})`)))

      const knocks: number[] = []
      let forget = () => {}
      arena.press({
        down: (t) => {
          if (knocks.length >= plan.knocks.length) return
          since ??= t
          const n = knocks.push(Math.max(Math.round(t - since), knocks[knocks.length - 1] ?? 0)) - 1
          if (waiting) place(rings[0], x(0), MY_LINE)
          waiting = false
          if (Math.abs(knocks[n] - plan.knocks[n]) <= TOC_RING * plan.unitMs) {
            const ring = pick(rings[n], 'circle')
            ring.setAttribute('fill', '#a9dfb4')
            ring.setAttribute('stroke', '#1f7a45')
          }
          arena.hush()
          arena.sound('knock')
          arena.buzz(14)
          rattle(4)
          wave(150, 320, '#fff2cf')
          dot(pick(scene, '.given'), clamp(x(knocks[n]), 84, 336), MY_LINE, arena.color)
          void arena.tween(
            170,
            (_, k) => {
              const swing = Math.sin(Math.PI * k)
              knocker.setAttribute('transform', `rotate(${(-26 * swing).toFixed(1)} 0 -128)`)
              pawn.tilt = 15 * swing
              pawn.moveTo(70 + 16 * swing, 468)
            },
            linear
          )
          forget()
          forget = arena.at(t + (knocks.length === plan.knocks.length ? TOC_LAST_MS : tocPatienceMs(plan)), round.finish)
        },
      })
      await round.over

      return {
        measure: { id: 'toc', knocks: knocks.map((t) => Math.min(t, plan.answerMs)) },
        async reveal(points) {
          const good = points >= RAFALE_GOOD_POINTS
          needle.remove()
          place(rings[0], x(0), MY_LINE)
          await arena.wait(160)
          place(pick(whole, '.brows'), 0, good ? -9 : 5)
          pickAll(whole, '.pupil').forEach((pupil) => place(pupil, -5, 3))
          arena.sound('thud')
          await arena.tween(200, (e) => place(pick(whole, '.shutter'), -98 * e, 0))
          await arena.wait(260)
          if (good) {
            group(whole, lightBehindDoor, leaf)
            arena.sound('bell')
            await arena.tween(300, (e) => leaf.setAttribute('transform', `translate(${-96 * e} 0) scale(${1 - 0.82 * e} 1)`))
          } else {
            place(group(scene, bubble(arena.text('no'), 70)), 206, 246)
            rattle(3)
          }
        },
      }
    }
  },
}
