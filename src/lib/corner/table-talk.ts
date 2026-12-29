import { answerTone, reactionAct, type Reaction } from './reactions'
import { TAIL, speechBox, type SpeechBox } from './speech'
import { answerAct, speechOf, type Act, type Moment, type Temper, type Tone, type Voice } from './temperaments'

/**
 * Ce qui se dit autour d'une table : chacun en arrivant, puis les réactions et
 * ceux qui y répondent. Une bulle par tête, jamais l'une sur l'autre : faute de
 * place, un nouveau venu attend son tour, une réponse ne se dit pas.
 *
 * Sans DOM ni React : useTableTalk.ts mesure les têtes et montre les bulles.
 */

/**
 * Une tête, en pixels dans la scène : son milieu, le haut de son chapeau, le
 * bas de son visage, la largeur de son pion. `busy` : il tombe, il glisse, ou
 * son dessin n'est pas encore arrivé. Il parlera une fois posé.
 */
export type Head = { cx: number; top: number; chin: number; width: number; busy?: boolean }
export type TableStage = { width: number; heads: ReadonlyMap<string, Head> }
export type Speaker = { id: string; voice: Voice }

export type Saying = { key: number; id: string; text: string; act: Act; box: SpeechBox }

export type TableWords = {
  line: (voice: Voice, moment: Moment) => string
  /** Quand sa réplique vient d'être dite. */
  echo: (temper: Temper) => string
  reaction: (reaction: Reaction) => string
  answer: (temper: Temper, tone: Tone) => string
}

type Rect = { left: number; right: number; top: number; bottom: number }

/** La scène pour laquelle les bulles sont réglées ; plus large, elles grandissent avec elle. */
const SCENE = 372
const GROWTH = 1.5
/** Le plus petit pion au-dessus duquel ces bulles vont ; à côté d'un plus petit, elles l'écraseraient. */
const PAWN = 58
const TEXT = { max: 21, place: 130, least: 62 }
/** Ce qu'une bulle peut dépasser de la scène : sur les côtés, et sur la phrase du dessus. */
const OVERHANG = { side: 5, top: 44 }
const GAP = 3
const AIR = 5

const rectOf = (box: SpeechBox): Rect => ({ left: box.left, right: box.left + box.width, top: box.bottom - box.height, bottom: box.bottom + TAIL })
const faceOf = ({ cx, top, chin, width }: Head): Rect => ({ left: cx - 0.3 * width, right: cx + 0.3 * width, top, bottom: chin })
/** Un demi-pixel d'arrondi ne fait pas une collision. */
const touch = (a: Rect, b: Rect) => a.left < b.right + AIR - 0.5 && b.left < a.right + AIR - 0.5 && a.top < b.bottom && b.top < a.bottom

/** La bulle de quelqu'un, écartée de ce qui est déjà là ; null quand il n'y a pas la place. */
export function placeBubble(text: string, head: Head, width: number, taken: readonly Rect[]): SpeechBox | null {
  const scale = Math.min(GROWTH, width / SCENE, Math.max(1, head.width / PAWN))
  let left = -OVERHANG.side
  let right = width + OVERHANG.side
  for (let tries = 0; tries <= taken.length; tries++) {
    const box = speechBox(text, {
      cx: head.cx,
      bottom: head.top - GAP - TAIL,
      left,
      right,
      top: -OVERHANG.top * scale,
      max: TEXT.max * scale,
      place: TEXT.place * scale,
    })
    const rect = rectOf(box)
    if (taken.length > 0 && rect.right > right + 0.5) return null
    const hit = taken.find((other) => touch(rect, other))
    if (!hit) return box
    if (hit.left + hit.right < 2 * head.cx) left = hit.right + AIR
    else right = hit.left - AIR
    if (right - left < TEXT.least || head.cx < left || head.cx > right) return null
  }
  return null
}

/** En arrivant : l'un après l'autre, quatre à la fois au plus, le temps de se lire. */
const STEP_MS = 350
const HOLD_MS = 3400
const WAVE = 4
const BREATH_MS = 250
/** Des pions encore en l'air : on regarde de nouveau, et on ne les attend pas toute la soirée. */
const LANDING_MS = 150
const PATIENCE = 14
/** Une réaction, et ceux qui y répondent. */
export const REACTION_MS = 4500
const ANSWERS_MS = [550, 800, 1050]

type Line = {
  saying: Saying
  /** Dite par le joueur lui-même : elle ne s'efface pas devant celle d'un autre. */
  own: boolean
  /** Son tour est venu. */
  out: boolean
  timers: ReturnType<typeof setTimeout>[]
}

export type TableTalk = {
  /** Des nouveaux venus, ou des places qui bougent : on se tait, puis chacun reprend son tour. */
  settle: (fresh: readonly string[], wait: number) => void
  react: (from: string, reaction: Reaction) => void
  stop: () => void
}

export function tableTalk({
  speakers,
  words,
  measure,
  show,
}: {
  speakers: () => readonly Speaker[]
  words: () => TableWords
  /** Les têtes telles qu'elles sont à l'écran ; null : la table n'y est pas. */
  measure: () => TableStage | null
  show: (sayings: readonly Saying[]) => void
}): TableTalk {
  const lines = new Map<string, Line>()
  let waiting: string[] = []
  let heard = new Set<string>()
  let next: ReturnType<typeof setTimeout> | undefined
  let patience = 0
  let count = 0

  const publish = () => show([...lines.values()].filter((line) => line.out).map((line) => line.saying))
  const quiet = (id: string) => {
    lines.get(id)?.timers.forEach(clearTimeout)
    lines.delete(id)
  }
  const say = (id: string, saying: Pick<Saying, 'text' | 'act' | 'box'>, { delay = 0, until, own = false }: { delay?: number; until: number; own?: boolean }) => {
    const line: Line = { saying: { key: ++count, id, ...saying }, own, out: delay === 0, timers: [] }
    if (delay > 0) {
      line.timers.push(
        setTimeout(() => {
          line.out = true
          publish()
        }, delay)
      )
    }
    line.timers.push(
      setTimeout(() => {
        quiet(id)
        publish()
      }, until)
    )
    lines.set(id, line)
  }

  const place = ({ width, heads }: TableStage, id: string, text: string): SpeechBox | null => {
    const head = heads.get(id)
    if (!head) return null
    const bubbles = [...lines.values()].map((line) => rectOf(line.saying.box))
    if (bubbles.some((bubble) => touch(faceOf(head), bubble))) return null
    const faces = [...heads].filter(([other]) => other !== id).map(([other, at]) => ({ speaks: lines.has(other), rect: faceOf(at) }))
    // Elle ne cache aucun visage, tant qu'il reste de la place ; celui de qui parle, jamais.
    return (
      placeBubble(text, head, width, [...bubbles, ...faces.map((face) => face.rect)]) ??
      placeBubble(text, head, width, [...bubbles, ...faces.filter((face) => face.speaks).map((face) => face.rect)])
    )
  }

  const wave = () => {
    const stage = measure()
    if (!stage) return
    if (patience > 0 && [...stage.heads.values()].some((head) => head.busy)) {
      patience -= 1
      next = setTimeout(wave, LANDING_MS)
      return
    }
    const { line, echo } = words()
    const here = new Map(speakers().map((speaker) => [speaker.id, speaker]))
    const turns = waiting
    waiting = []
    let said = 0
    for (const id of turns) {
      const speaker = here.get(id)
      const head = stage.heads.get(id)
      if (!speaker || !head || head.busy) continue
      const text = [line(speaker.voice, 'arrive'), echo(speaker.voice.temper)].find((words) => !heard.has(words))
      if (!text) continue
      const box = said < WAVE ? place(stage, id, text) : null
      if (!box) {
        waiting.push(id)
        continue
      }
      heard.add(text)
      say(id, { text, act: speechOf(speaker.voice, 'arrive'), box }, { delay: said * STEP_MS, until: said * STEP_MS + HOLD_MS })
      said += 1
    }
    publish()
    if (waiting.length > 0) next = setTimeout(wave, Math.max(0, said - 1) * STEP_MS + HOLD_MS + BREATH_MS)
  }

  return {
    settle(fresh, wait) {
      clearTimeout(next)
      for (const id of [...lines.keys()]) quiet(id)
      publish()
      if (waiting.length === 0) heard = new Set()
      waiting = [...new Set([...fresh, ...waiting])]
      patience = PATIENCE
      if (waiting.length > 0) next = setTimeout(wave, wait)
    },

    react(from, reaction) {
      const stage = measure()
      if (!stage?.heads.has(from)) return
      const { reaction: textOf, answer } = words()
      clearTimeout(next)
      waiting = []
      // Ce qu'un autre vient de lancer reste ; ce que les pions disaient d'eux-mêmes s'efface.
      for (const [id, line] of [...lines]) if (!line.own || id === from) quiet(id)
      const text = textOf(reaction)
      let box = place(stage, from, text)
      while (!box) {
        const [oldest] = lines.keys()
        if (oldest === undefined) return
        quiet(oldest)
        box = place(stage, from, text)
      }
      say(from, { text, act: reactionAct(reaction), box }, { until: REACTION_MS, own: true })

      const tone = answerTone(reaction)
      const others = speakers().filter(({ id }) => !lines.has(id) && !stage.heads.get(id)?.busy)
      // Une grande tablée ne laisse pas toujours répondre les mêmes.
      const first = others.length > 0 ? count % others.length : 0
      const told = new Set([text])
      let said = 0
      for (const { id, voice } of [...others.slice(first), ...others.slice(0, first)]) {
        if (said === ANSWERS_MS.length) break
        const reply = answer(voice.temper, tone)
        const spot = told.has(reply) ? null : place(stage, id, reply)
        if (!spot) continue
        told.add(reply)
        say(id, { text: reply, act: answerAct(voice.temper, tone), box: spot }, { delay: ANSWERS_MS[said], until: REACTION_MS })
        said += 1
      }
      publish()
    },

    stop() {
      clearTimeout(next)
      waiting = []
      for (const id of [...lines.keys()]) quiet(id)
    },
  }
}
