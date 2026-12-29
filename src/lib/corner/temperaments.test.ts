import { describe, expect, it } from 'vitest'
import { PAWN_FACES } from '@/lib/pawns/expressions'
import { REACTIONS, answerTone, isReaction, reactionAct } from './reactions'
import {
  LINES,
  MOMENTS,
  TEMPERS,
  drawnTemper,
  idleFace,
  isReworked,
  sameVoice,
  sanitizeVoice,
  speechOf,
  temperLevel,
  turnFace,
  turnLine,
  type Voice,
} from './temperaments'

const anyLine = () => true

describe('ce que dit un caractère', () => {
  it('à chaque moment, sa réplique et une tête connue', () => {
    for (const temper of TEMPERS) {
      expect(PAWN_FACES).toContain(idleFace(temper))
      for (const moment of MOMENTS) {
        const speech = speechOf({ temper }, moment)
        expect(speech.line).toBe(temper)
        expect(PAWN_FACES).toContain(speech.face)
      }
    }
  })

  it('quatre sont ouverts d’emblée, les autres se suivent', () => {
    expect(TEMPERS.filter((temper) => temperLevel(temper) === 1)).toEqual(['genereux', 'frimeur', 'raleur', 'timide'])
    expect(TEMPERS.map(temperLevel)).toEqual([...TEMPERS.map(temperLevel)].sort((a, b) => a - b))
  })

  it('une retouche ne vaut que pour son moment', () => {
    const voice: Voice = { temper: 'raleur', lines: { perd: 'sage' }, faces: { perd: 'coeur' } }
    expect(speechOf(voice, 'perd')).toEqual({ line: 'sage', face: 'coeur', gesture: 'salut' })
    expect(speechOf(voice, 'gagne')).toEqual(speechOf({ temper: 'raleur' }, 'gagne'))
    expect(isReworked(voice)).toBe(true)
    expect(isReworked({ temper: 'raleur' })).toBe(false)
  })
})

describe('changer de réplique et de tête', () => {
  it('les flèches font le tour, dans un sens comme dans l’autre', () => {
    let voice: Voice = { temper: 'timide' }
    const heard = LINES.map(() => {
      voice = turnLine(voice, 'boit', 1, anyLine)
      return speechOf(voice, 'boit').line
    })
    expect(new Set(heard).size).toBe(LINES.length)
    expect(voice).toEqual({ temper: 'timide' })
    expect(turnLine(turnLine(voice, 'boit', 1, anyLine), 'boit', -1, anyLine)).toEqual(voice)
  })

  it('une réplique fermée se saute', () => {
    const quiet = (line: string) => line !== 'hurleur'
    let voice: Voice = { temper: 'dormeur' }
    for (let i = 0; i < LINES.length; i++) {
      voice = turnLine(voice, 'gagne', 1, quiet)
      expect(speechOf(voice, 'gagne').line).not.toBe('hurleur')
    }
  })

  it('« Ta tête » les montre toutes, puis revient à celle du caractère', () => {
    for (const temper of TEMPERS) {
      let voice: Voice = { temper }
      const seen = PAWN_FACES.map(() => {
        voice = turnFace(voice, 'perd')
        return speechOf(voice, 'perd').face
      })
      expect(new Set(seen).size, temper).toBe(PAWN_FACES.length)
      expect(voice, temper).toEqual({ temper })
    }
  })
})

describe('un caractère reçu', () => {
  it('inconnu ou d’une autre forme : rien', () => {
    for (const input of [null, undefined, 'raleur', 3, [], {}, { temper: 'toString' }, { temper: ['raleur'] }]) expect(sanitizeVoice(input)).toBeNull()
  })

  it('ne garde que ce qui existe, et rien de ce qu’il fait déjà de lui-même', () => {
    expect(
      sanitizeVoice({
        temper: 'raleur',
        lines: { arrive: 'raleur', gagne: 'constructor', boit: 'plus2', dort: 'sage' },
        faces: { arrive: 'fache', gagne: 'inconnue', perd: 'rire' },
        text: 'du texte libre',
      })
    ).toEqual({ temper: 'raleur', lines: { boit: 'plus2' }, faces: { perd: 'rire' } })
    expect(sanitizeVoice({ temper: 'sage', lines: 'x', faces: null })).toEqual({ temper: 'sage' })
  })

  it('survit à un aller-retour en base', () => {
    const voice: Voice = { temper: 'charmeur', lines: { gagne: 'plus1' }, faces: { boit: 'vapes' } }
    expect(sanitizeVoice(JSON.parse(JSON.stringify(voice)))).toEqual(voice)
    expect(sameVoice(voice, { ...voice })).toBe(true)
    expect(sameVoice(voice, { temper: 'charmeur' })).toBe(false)
  })
})

describe('le caractère tiré', () => {
  it('toujours le même, parmi les ouverts, et les quatre servent', () => {
    const drawn = Array.from({ length: 200 }, (_, i) => drawnTemper(`compte-${i}`))
    expect(drawnTemper('compte-7')).toBe(drawn[7])
    expect(new Set(drawn).size).toBe(4)
    for (const temper of drawn) expect(temperLevel(temper)).toBe(1)
  })
})

describe('les réactions', () => {
  it('huit, chacune sa tête ou son geste, et un ton de réponse', () => {
    expect(new Set(REACTIONS.map((r) => JSON.stringify(reactionAct(r)))).size).toBe(8)
    for (const reaction of REACTIONS) {
      expect(isReaction(reaction)).toBe(true)
      expect(['usual', 'teased']).toContain(answerTone(reaction))
    }
    expect(isReaction('toString')).toBe(false)
    expect(isReaction(3)).toBe(false)
  })
})
