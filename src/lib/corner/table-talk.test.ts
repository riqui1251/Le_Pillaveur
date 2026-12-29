import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fr from '../../../messages/fr.json'
import { seatSpots } from '@/lib/moods/seats'
import { TAIL, type SpeechBox } from './speech'
import { REACTION_MS, tableTalk, type Head, type Saying, type Speaker, type TableStage, type TableWords } from './table-talk'
import { TEMPERS, speechOf, type Temper } from './temperaments'

const texts = fr.corner
const words: TableWords = {
  line: (voice, moment) => (texts.lines[moment] as Record<string, string>)[speechOf(voice, moment).line],
  echo: (temper) => texts.echoes[temper],
  reaction: (reaction) => texts.reactions[reaction],
  answer: (temper, tone) => texts.answers[temper][tone],
}

const speaker = (id: string, temper: Temper): Speaker => ({ id, voice: { temper } })

/** Les têtes d'une table, comme l'écran les mesure (src/styles/table-scene.css). */
function stageOf(ids: readonly string[], width: number): TableStage {
  const height = (width * 262) / 372
  const spots = seatSpots(ids.length, 'chacun')
  return {
    width,
    heads: new Map(
      ids.map((id, i) => {
        const pawn = (width * spots[i].width) / 100
        const top = (height * spots[i].foot) / 100 - 0.95 * pawn
        return [id, { cx: (width * spots[i].left) / 100, top, chin: top + 0.65 * pawn, width: pawn }]
      })
    ),
  }
}

/** Les grandes tablées : par rangées de quatre. */
function crowdOf(ids: readonly string[], width: number, pawn: number): TableStage {
  const heads = ids.map((id, i): [string, Head] => {
    const top = Math.floor(i / 4) * (pawn * 1.42 + 26) + 0.32 * pawn
    return [id, { cx: ((i % 4) + 0.5) * (width / 4), top, chin: top + 0.65 * pawn, width: pawn }]
  })
  return { width, heads: new Map(heads) }
}

const areaOf = (box: SpeechBox) => ({ left: box.left, right: box.left + box.width, top: box.bottom - box.height, bottom: box.bottom + TAIL })
const overlap = (a: SpeechBox, b: SpeechBox) => {
  const [p, q] = [areaOf(a), areaOf(b)]
  return p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom
}

function table(speakers: Speaker[], stage: TableStage = stageOf(speakers.map((s) => s.id), 372)) {
  let said: readonly Saying[] = []
  const seen: (readonly Saying[])[] = []
  const at = { speakers, stage }
  const talk = tableTalk({
    speakers: () => at.speakers,
    words: () => words,
    measure: () => at.stage,
    show: (now) => {
      said = now
      seen.push(now)
    },
  })
  return { talk, at, seen, texts: () => said.map((line) => `${line.id}: ${line.text}`), said: () => said }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('en arrivant', () => {
  it('chacun dit la sienne, l’un après l’autre, soi le premier', () => {
    const { talk, texts: said } = table([speaker('lea', 'genereux'), speaker('medhi', 'raleur'), speaker('zoe', 'timide')])
    talk.settle(['zoe', 'lea', 'medhi'], 600)
    vi.advanceTimersByTime(599)
    expect(said()).toEqual([])
    vi.advanceTimersByTime(1)
    expect(said()).toEqual(['zoe: Euh… salut.'])
    vi.advanceTimersByTime(700)
    expect(said()).toEqual(['zoe: Euh… salut.', 'lea: C’est ma tournée !', 'medhi: Qui a pris ma place ?'])
    vi.advanceTimersByTime(10_000)
    expect(said()).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('deux fois la même : le second le remarque, le troisième se tait', () => {
    const { talk, seen } = table([speaker('a', 'frimeur'), speaker('b', 'frimeur'), speaker('c', 'frimeur')])
    talk.settle(['a', 'b', 'c'], 0)
    vi.advanceTimersByTime(20_000)
    expect(new Set(seen.flat().map((line) => `${line.id}: ${line.text}`))).toEqual(
      new Set(['a: Le champion est là.', 'b: Je l’ai dit en premier.'])
    )
  })

  it('un nouveau venu coupe la parole ; ceux qui attendaient la reprennent après lui', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    const { talk, at, seen, texts: said } = table(ids.map((id, i) => speaker(id, TEMPERS[i])))
    talk.settle(ids, 0)
    vi.advanceTimersByTime(1_000)
    const spoken = new Set(seen.flat().map((line) => line.id))
    expect(spoken.size).toBeLessThan(6)
    at.speakers = [...at.speakers, speaker('g', 'hurleur')]
    at.stage = stageOf([...ids, 'g'], 372)
    talk.settle(['g'], 600)
    expect(said()).toEqual([])
    vi.advanceTimersByTime(600)
    expect(said()[0]).toBe('g: Aouuuh !')
    vi.advanceTimersByTime(30_000)
    expect(new Set(seen.flat().map((line) => line.id)).size).toBe(7)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('un pion qui tombe encore, ou pas encore dessiné, parle une fois posé', () => {
    const { talk, at, texts: said } = table([speaker('a', 'timide'), speaker('b', 'sage')])
    const landed = at.stage
    at.stage = { ...landed, heads: new Map([...landed.heads].map(([id, head]) => [id, id === 'b' ? { ...head, busy: true } : head])) }
    talk.settle(['a', 'b'], 600)
    vi.advanceTimersByTime(1_200)
    expect(said()).toEqual([])
    at.stage = landed
    vi.advanceTimersByTime(600)
    expect(said().map((line) => line.split(':')[0])).toEqual(['a', 'b'])
  })

  it('s’il n’arrive jamais, les autres parlent sans lui', () => {
    const { talk, at, seen } = table([speaker('a', 'timide'), speaker('b', 'sage')])
    at.stage = { ...at.stage, heads: new Map([...at.stage.heads].map(([id, head]) => [id, id === 'b' ? { ...head, busy: true } : head])) }
    talk.settle(['a', 'b'], 600)
    vi.advanceTimersByTime(20_000)
    expect(new Set(seen.flat().map((line) => line.id))).toEqual(new Set(['a']))
    expect(vi.getTimerCount()).toBe(0)
  })

  it('qui s’en va avant son tour ne parle plus', () => {
    const { talk, at, seen } = table([speaker('a', 'timide'), speaker('b', 'sage')])
    talk.settle(['a', 'b'], 500)
    at.speakers = [speaker('a', 'timide')]
    at.stage = stageOf(['a'], 372)
    vi.advanceTimersByTime(10_000)
    expect(new Set(seen.flat().map((line) => line.id))).toEqual(new Set(['a']))
  })
})

describe('une réaction', () => {
  const trio = () => table([speaker('lea', 'genereux'), speaker('medhi', 'raleur'), speaker('zoe', 'timide')])

  it('se voit tout de suite, puis les autres répondent selon leur caractère', () => {
    const { talk, texts: said } = trio()
    talk.react('lea', 'facile')
    expect(said()).toEqual(['lea: Trop facile'])
    vi.advanceTimersByTime(1_100)
    expect(said()[0]).toBe('lea: Trop facile')
    expect(new Set(said().slice(1))).toEqual(new Set(['medhi: Bien fait.', 'zoe: Oh non…']))
    vi.advanceTimersByTime(REACTION_MS)
    expect(said()).toEqual([])
  })

  it('interrompt les arrivées', () => {
    const { talk, texts: said } = trio()
    talk.settle(['lea', 'medhi', 'zoe'], 0)
    vi.advanceTimersByTime(400)
    talk.react('medhi', 'sante')
    expect(said()).toEqual(['medhi: Santé !'])
    vi.advanceTimersByTime(30_000)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('n’efface pas celle qu’un autre joueur vient de lancer', () => {
    const { talk, texts: said } = trio()
    talk.react('lea', 'triche')
    vi.advanceTimersByTime(1_000)
    talk.react('zoe', 'rire')
    expect(said()).toEqual(['lea: T’as triché !', 'zoe: Mort de rire'])
    vi.advanceTimersByTime(600)
    expect(said()).toHaveLength(3)
    talk.react('zoe', 'dodo')
    expect(said()).toEqual(['lea: T’as triché !', 'zoe: Au dodo'])
  })

  it('de quelqu’un qui n’est plus là : rien', () => {
    const { talk, seen } = trio()
    talk.react('medhi2', 'sante')
    expect(seen).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('plus personne à table : plus un mot', () => {
    const { talk, said } = trio()
    talk.react('lea', 'sante')
    talk.stop()
    const before = said()
    vi.advanceTimersByTime(10_000)
    expect(said()).toBe(before)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('les bulles', () => {
  const tables = [
    ...[2, 3, 4, 5, 6, 7, 8].flatMap((count) => [302, 372, 460, 654].map((width) => ({ count, width, name: `à ${count}, ${width} px` }))),
    { count: 9, width: 292, name: 'grande tablée, petit téléphone' },
    { count: 12, width: 362, name: 'grande tablée' },
    { count: 12, width: 560, name: 'grande tablée, ordinateur' },
  ]
  it.each(tables)('$name : aucune n’en couvre une autre, aucune ne sort', ({ count, width }) => {
    const ids = Array.from({ length: count }, (_, i) => `j${i}`)
    const stage = count > 8 ? crowdOf(ids, width, width > 500 ? 76 : 58) : stageOf(ids, width)
    for (let shift = 0; shift < TEMPERS.length; shift++) {
      const { talk, seen } = table(ids.map((id, i) => speaker(id, TEMPERS[(i + shift) % TEMPERS.length])), stage)
      talk.settle(ids, 0)
      vi.advanceTimersByTime(60_000)
      // Tous ceux qui ont encore quelque chose à dire finissent par parler.
      expect(new Set(seen.flat().map((line) => line.id)).size).toBe(count)
      for (const from of ids) {
        talk.react(from, 'triche')
        vi.advanceTimersByTime(REACTION_MS)
      }
      for (const now of seen) {
        now.forEach(({ box, id }, i) => {
          expect(box.left).toBeGreaterThanOrEqual(-5.1)
          expect(box.left + box.width).toBeLessThanOrEqual(width + 5.6)
          const cx = stage.heads.get(id)?.cx ?? 0
          expect(Math.abs(box.left + box.tail + 15.5 - cx)).toBeLessThan(30)
          for (const other of now.slice(i + 1)) expect(overlap(box, other.box)).toBe(false)
        })
      }
    }
  })

  it('à trois, les réponses trouvent toujours leur place sur un téléphone', () => {
    for (const width of [302, 372]) {
      const ids = ['a', 'b', 'c']
      const { talk, said } = table(ids.map((id, i) => speaker(id, TEMPERS[i])), stageOf(ids, width))
      talk.react('b', 'revanche')
      vi.advanceTimersByTime(1_100)
      expect(said()).toHaveLength(3)
    }
  })
})
