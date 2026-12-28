import { clamp, mix } from '@/lib/rafale/mini/kit'
import { PHOTO_ARMED_MS, PHOTO_SITTERS, photoPoses, type PhotoPose } from '@/lib/rafale/mini/photo'
import { extrasFor } from '../cast'
import { cross, snore, tick } from '../drawings'
import type { MiniScene } from '../mini-arena'
import { CREAM, INK, PAPER, group, inked, pick, place, show } from '../svg'

/** Chacun à sa place : x, y et taille. Le joueur est au premier rang, au milieu. */
const SEATS = [[112, 330, 104], [248, 330, 104], [60, 436, 112], [300, 436, 112], [180, 444, 118]] as const
const MINE = 4
/** Où penche un dormeur : du côté où personne n'est derrière lui, son souffle reste lisible. */
const LEANS = [-1, 1, -1, 1, 1] as const
/** Le pion se relève juste avant que la règle le dise prêt. */
const RISE_MS = 110

const bunting = Array.from({ length: 43 }, (_, i) => {
  const x = -620 + i * 38
  const y = 62 + 15 * Math.sin(((i % 6) / 6) * Math.PI)
  return inked(`M${x} ${y}L${x + 34} ${y + 1}L${x + 17} ${y + 36}Z`, ['#fcbb28', '#2f9e5b', CREAM, '#3350c4'][i % 4], 2.4)
}).join('')
const curtain =
  `<rect x="14" y="140" width="332" height="326" fill="#8a2a22"/>` +
  Array.from({ length: 11 }, (_, i) => `<rect x="${14 + i * 31}" y="140" width="11" height="326" fill="#6f1d17"/>`).join('') +
  `<rect x="14" y="410" width="332" height="56" fill="#5a2b1a"/>`

/** La photo : cinq pions qui ne tiennent pas en place, un seul déclic. */
export const photo: MiniScene<'photo'> = {
  demo: 'tap',
  pad: 'one',
  align: 'bottom',
  view: [120, 474],
  mount(arena, plan) {
    const { scene } = arena
    arena.back.innerHTML =
      `<rect x="-600" y="410" width="1560" height="700" fill="#5a2b1a"/><rect x="-600" y="404" width="1560" height="9" fill="#7d4526" stroke="${INK}" stroke-width="2.6"/>${bunting}`
    scene.innerHTML =
      `<g class="shot"><g class="curtain"></g><rect x="52" y="330" width="256" height="78" rx="4" fill="#b06c36" stroke="${INK}" stroke-width="3"/><path d="M55 342H305" stroke="#d99a5b" stroke-width="5"/><path d="M137 348V405M222 348V405" stroke="#7d4526" stroke-width="3"/><g class="sitters"></g><g class="snores"></g></g>` +
      `<g class="finder" fill="none" stroke="${CREAM}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 168V138H44M316 138H346V168M346 434V464H316M44 464H14V434"/></g>`
    const sitters = pick(scene, '.sitters')
    const looks = extrasFor([arena.look], PHOTO_SITTERS - 1)
    const pawns = SEATS.map(([x, y, height], i) =>
      i === MINE ? arena.mine({ x, y, height }, sitters) : arena.pawn(looks[i], { x, y, height }, sitters)
    )
    const breaths = SEATS.map(() => group(pick(scene, '.snores'), snore))

    /** Le pion ronfle, debout ou couché ; sinon, il est réveillé. */
    const breathe = (i: number, pose: PhotoPose | null, t: number) => {
      const asleep = pose === 'sleep' || pose === 'lie'
      pawns[i].sleep(asleep)
      show(breaths[i], asleep)
      if (!asleep) return
      const [x, y, height] = SEATS[i]
      const side = i % 2 ? -1 : 1
      const drift = pose === 'sleep' ? LEANS[i] * (i === MINE ? 4 : 11) : -13 * side
      if (pose === 'sleep') place(breaths[i], x + LEANS[i] * height * (i === MINE ? 0.2 : 0.25), y - height * 0.92)
      else place(breaths[i], x + side * height * 0.56, y - height * 0.44)
      Array.from(breaths[i].children).forEach((letter, n) => {
        const k = ((arena.calm ? 700 : t) / 1_500 + n / 3) % 1
        place(letter, drift * k, -34 * k, `scale(${(0.6 + 0.6 * k).toFixed(3)})`)
        letter.setAttribute('opacity', clamp(Math.min(6 * k, 4 * (1 - k)), 0, 1).toFixed(2))
      })
    }
    SEATS.forEach((_, i) => breathe(i, null, 0))

    return async () => {
      let taken: number | null = null
      const round = arena.countdown(plan.durationMs)
      const eased = SEATS.map(() => ({ tilt: 0, lift: 0, x: 0 }))
      arena.press({
        down: (t) => {
          if (taken !== null || t < PHOTO_ARMED_MS) return
          taken = Math.min(plan.durationMs, Math.round(t))
          round.finish()
        },
      })
      arena.loop((t, dt) =>
        pawns.forEach((pawn, i) => {
          const away = plan.away[i].find((a) => t >= a.fromMs && t < a.toMs - RISE_MS)
          const pose = away?.pose ?? null
          const goal = { tilt: 0, lift: 0, x: 0 }
          if (pose === 'sleep') goal.tilt = LEANS[i] * (14 + 4 * Math.sin(t / 260))
          if (pose === 'lie') Object.assign(goal, i % 2 ? { tilt: -80, x: 22, lift: 6 } : { tilt: 80, x: -22, lift: 6 })
          if (away && pose === 'jump') {
            goal.lift = 52 * Math.abs(Math.sin((t - away.fromMs) / 175))
            goal.tilt = 16 * Math.sin((t - away.fromMs) / 120)
          }
          const k = pose === 'jump' ? 1 : 1 - Math.exp(-dt / 38)
          const now = eased[i]
          now.tilt += (goal.tilt - now.tilt) * k
          now.lift += (goal.lift - now.lift) * k
          now.x += (goal.x - now.x) * k
          pawn.tilt = now.tilt
          pawn.lift = now.lift
          breathe(i, pose, t)
          pawn.moveTo(SEATS[i][0] + now.x, SEATS[i][1])
        })
      )
      await round.over

      const moment = taken as number | null
      return {
        measure: { id: 'photo', at: moment },
        async reveal() {
          if (moment === null) return
          arena.sound('shutter')
          arena.flash()
          const poses = photoPoses(plan, moment)
          const shot = pick(scene, '.shot')
          pick(scene, '.finder').remove()
          pick(shot, '.curtain').innerHTML = curtain
          pawns.forEach((pawn, i) => {
            if (poses[i] === null) {
              pawn.tilt = 0
              pawn.lift = 0
              pawn.x = SEATS[i][0]
            }
            breathe(i, poses[i], 700)
            pawn.draw()
          })
          const count = poses.filter((pose) => pose === null).length
          group(
            shot,
            `<path d="M-8 118H368V536H-8ZM14 140V466H346V140Z" fill="${PAPER}" stroke="${INK}" stroke-width="3" fill-rule="evenodd"/><text x="180" y="512" text-anchor="middle" class="rfm-caption" fill="${INK}">${arena.text('count', { n: count })}</text>`
          )
          const marks = group(shot)
          await arena.tween(300, (e) =>
            shot.setAttribute('transform', `translate(180 ${mix(300, 262, e)}) rotate(${-4 * e}) scale(${mix(1, 0.8, e)}) translate(-180 -300)`)
          )
          for (const [i, pose] of poses.entries()) {
            const [x, y, height] = SEATS[i]
            const mark = group(marks, pose === null ? tick : cross)
            if (pose === null) arena.note()
            await arena.tween(95, (e) => place(mark, x + (pose === 'lie' ? 0 : 28), y - height * 0.86, `scale(${1.6 - 0.6 * e})`))
          }
        },
      }
    }
  },
}
