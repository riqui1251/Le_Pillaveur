import { describe, expect, it } from 'vitest'
import { listed, onStage, ranked, scored, sided, stageLayout, stageLines, stageSeats, strangerVoice, together, type Finisher } from './end-stage'
import { TAIL } from './speech'
import { TEMPERS, speechOf, type Moment, type Voice } from './temperaments'

const table = (...names: string[]) => names.map((name) => ({ id: name, name, isBot: name.startsWith('bot') }))
const moments = (finishers: readonly Finisher[]) => Object.fromEntries(finishers.map(({ id, moment }) => [id, moment]))
const places = (finishers: readonly Finisher[]) => finishers.map(({ place }) => place)
const ids = (finishers: readonly Finisher[]) => finishers.map(({ id }) => id)

describe('ce que la partie a fait de chacun', () => {
  it('au classement : le premier gagne, le dernier perd, les autres trinquent', () => {
    const order = ['c', 'a', 'd', 'b']
    const end = ranked(table('a', 'b', 'c', 'd'), ({ id }) => order.indexOf(id) + 1)
    expect(moments(end)).toEqual({ a: 'boit', b: 'perd', c: 'gagne', d: 'boit' })
    expect(places(end)).toEqual([2, 4, 1, 3])
    expect(ids(end)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('absent du classement : au dernier rang', () => {
    expect(places(ranked(table('a', 'b', 'c'), ({ id }) => ['a', 'b'].indexOf(id) + 1))).toEqual([1, 2, 3])
  })

  it('au score : le plus haut d’abord, les ex æquo sur la même marche', () => {
    const points: Record<string, number> = { a: 3, b: 9, c: 9, d: 1 }
    const end = scored(table('a', 'b', 'c', 'd'), ({ id }) => points[id])
    expect(places(end)).toEqual([3, 1, 1, 4])
    expect(moments(end)).toEqual({ a: 'boit', b: 'gagne', c: 'gagne', d: 'perd' })
  })

  it('tous à égalité : personne ne gagne, on trinque', () => {
    expect(scored(table('a', 'b', 'c'), () => 0)).toEqual(together(table('a', 'b', 'c')))
    expect(new Set(Object.values(moments(together(table('a', 'b')))))).toEqual(new Set(['boit']))
  })

  it('un classement sans vainqueur ne sacre personne, mais garde ses places', () => {
    const rows = [
      { playerId: 'b', rank: 1, won: false },
      { playerId: 'a', rank: 2, won: false },
      { playerId: 'c', rank: 3, won: false },
    ]
    const end = listed(table('a', 'b', 'c'), rows)
    expect(moments(end)).toEqual({ a: 'boit', b: 'boit', c: 'perd' })
    expect(places(end)).toEqual([2, 1, 3])
    expect(moments(listed(table('a', 'b', 'c'), rows.map((row) => ({ ...row, won: row.rank === 1 }))))).toMatchObject({ b: 'gagne' })
    // Un jeu qui ne dit pas qui gagne : son premier.
    expect(moments(listed(table('a', 'b', 'c'), rows.map(({ playerId, rank }) => ({ playerId, rank }))))).toMatchObject({ b: 'gagne' })
  })

  it('en équipe : un camp gagne, l’autre perd ; sans vainqueur, on trinque', () => {
    expect(moments(sided(table('a', 'b', 'c'), ({ id }) => id !== 'b'))).toEqual({ a: 'gagne', b: 'perd', c: 'gagne' })
    expect(moments(sided(table('a', 'b', 'c'), ({ id }) => id === 'b', 'boit'))).toEqual({ a: 'boit', b: 'gagne', c: 'boit' })
    expect(sided(table('a', 'b'), () => false)).toEqual(together(table('a', 'b')))
  })
})

describe('qui monte sur l’estrade', () => {
  const crowd = ranked(table('p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'), ({ id }) => Number(id.slice(1)))

  it('un téléphone en montre quatre, un écran plus large jusqu’à six', () => {
    expect([283, 357, 443, 520, 900].map(stageSeats)).toEqual([4, 4, 5, 6, 6])
  })

  it('tout le monde quand il y a la place, du premier au dernier', () => {
    expect(ids(onStage(crowd, 'p5', 8))).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'])
  })

  it('les premiers, le dernier, et toujours soi', () => {
    expect(ids(onStage(crowd, 'p2', 4))).toEqual(['p1', 'p2', 'p3', 'p8'])
    expect(ids(onStage(crowd, 'p6', 4))).toEqual(['p1', 'p2', 'p6', 'p8'])
    expect(ids(onStage(crowd, 'p8', 4))).toEqual(['p1', 'p2', 'p3', 'p8'])
    // Un spectateur n'a pas de place à lui.
    expect(ids(onStage(crowd, undefined, 4))).toEqual(['p1', 'p2', 'p3', 'p8'])
  })

  it('en équipe : soi, les gens, puis les bots, et au moins un perdant', () => {
    const teams = sided(table('bot1', 'bot2', 'ana', 'moi', 'bot3', 'leo'), ({ id }) => !['bot3', 'leo'].includes(id))
    expect(ids(onStage(teams, 'moi', 4))).toEqual(['moi', 'ana', 'bot1', 'leo'])
    expect(ids(onStage(teams, 'leo', 4))).toEqual(['ana', 'moi', 'bot1', 'leo'])
  })

  it('sans vainqueur, on commence par soi', () => {
    expect(ids(onStage(together(table('bot1', 'ana', 'moi', 'leo')), 'moi', 4))).toEqual(['moi', 'ana', 'leo', 'bot1'])
  })
})

describe('où se tient chacun', () => {
  const SIZES = [
    [283, 230],
    [321, 257],
    [357, 285],
    [443, 335],
    [443, 242],
  ] as const
  const layoutOf = (count: number, [width, height]: readonly [number, number], name = 'Zoé') => {
    const cast = ranked(table(...Array.from({ length: count }, (_, i) => `p${i + 1}`)), ({ id }) => Number(id.slice(1)))
    return { cast, width, height, ...stageLayout(width, height, cast, cast.map(() => name)) }
  }

  it('le gagnant au milieu, le deuxième à sa gauche, le troisième à sa droite', () => {
    const orderOf = (count: number) => {
      const { spots } = layoutOf(count, SIZES[2])
      return spots.map((spot, i) => [spot.left, i + 1]).sort(([a], [b]) => a - b).map(([, place]) => place)
    }
    expect([2, 3, 4, 5, 6].map(orderOf)).toEqual([
      [1, 2],
      [2, 1, 3],
      [2, 1, 3, 4],
      [4, 2, 1, 3, 5],
      [4, 2, 1, 3, 5, 6],
    ])
  })

  it('les marches se touchent, tiennent dans l’estrade et descendent avec le rang', () => {
    for (const size of SIZES) {
      for (const count of [1, 2, 3, 4, 5, 6]) {
        const { spots, width } = layoutOf(count, size)
        const row = [...spots].sort((a, b) => a.left - b.left)
        expect(row[0].left).toBeGreaterThanOrEqual(1)
        expect(row[count - 1].left + row[count - 1].width).toBeLessThanOrEqual(width - 1)
        row.slice(1).forEach((spot, i) => expect(row[i].left + row[i].width - spot.left).toBeCloseTo(2, 5))
        spots.slice(1).forEach((spot, i) => expect(spot.height).toBeLessThanOrEqual(spots[i].height))
      }
    }
  })

  it('la bulle passe au-dessus de la plus haute tête, sa pointe vers celui qui parle', () => {
    for (const size of SIZES) {
      for (const count of [2, 4, 6]) {
        const { spots, pawn, bubble, width, height } = layoutOf(count, size)
        const head = height - spots[0].height + 3 - pawn * 1.42
        expect(pawn).toBeGreaterThan(38)
        for (const text of ['Zzz…', 'Le hasard fait bien les choses.', 'L’important, c’est de participer.']) {
          spots.forEach(({ cx }, i) => {
            const box = bubble(i, text)
            expect(box.left).toBeGreaterThanOrEqual(6)
            expect(box.left + box.width).toBeLessThanOrEqual(width - 6)
            expect(box.bottom - box.height).toBeGreaterThanOrEqual(5.5)
            expect(box.bottom + TAIL).toBeLessThanOrEqual(head + 0.5)
            expect(Math.abs(box.left + box.tail + 15.5 - cx)).toBeLessThan(26)
          })
        }
      }
    }
  })

  it('un nom long se coupe entre deux mots plutôt que de devenir illisible', () => {
    const { spots } = layoutOf(4, SIZES[2], 'MaxiBuveur42')
    expect(spots[1].label.lines).toEqual(['2.', 'MaxiBuveur42'])
    expect(spots[1].label.size).toBeGreaterThan(14)
    expect(layoutOf(4, SIZES[2]).spots[0].label).toEqual({ lines: ['1. Zoé'], size: 24 })
  })

  it('l’or au gagnant seul', () => {
    const { spots } = layoutOf(4, SIZES[2])
    expect(spots.map(({ ground }) => ground === spots[0].ground)).toEqual([true, false, false, false])
    expect(new Set(spots.map(({ ground }) => ground)).size).toBe(4)
  })
})

describe('ce que dit chacun', () => {
  const words = {
    line: (voice: Voice, moment: Moment) => `${moment}.${speechOf(voice, moment).line}`,
    echo: (temper: string) => `echo.${temper}`,
  }
  const cast = (voices: Record<string, Voice>) =>
    together(table(...Object.keys(voices))).map((one) => ({ ...one, voice: voices[one.id] }))
  const said = (voices: Record<string, Voice>) => Object.fromEntries(stageLines(cast(voices), words))

  it('sa réplique, tant que personne ne l’a dite', () => {
    expect(said({ ana: { temper: 'sage' }, leo: { temper: 'raleur', lines: { boit: 'plus1' } } })).toEqual({ ana: 'boit.sage', leo: 'boit.plus1' })
  })

  it('le bot s’efface devant le joueur, qui garde la sienne', () => {
    expect(said({ bot1: { temper: 'sage' }, ana: { temper: 'sage' }, bot2: { temper: 'sage' }, bot3: { temper: 'sage' } })).toEqual({
      ana: 'boit.sage',
      bot1: 'boit.plus1',
      bot2: 'boit.plus2',
      bot3: 'echo.sage',
    })
  })

  it('des joueurs du même caractère : le second le fait remarquer, le troisième dit autre chose', () => {
    expect(said({ ana: { temper: 'timide' }, leo: { temper: 'timide' }, zoe: { temper: 'timide' } })).toEqual({
      ana: 'boit.timide',
      leo: 'echo.timide',
      zoe: 'boit.plus1',
    })
  })

  it('un bot parle comme il joue, un joueur parti garde un caractère à lui', () => {
    const [bot] = together([{ id: 'bot-1', name: 'Bernadette', isBot: true }])
    const [gone] = together([{ id: 'cm1', name: 'Bernadette', isBot: false }])
    expect(strangerVoice(bot)).toEqual({ temper: 'timide' })
    expect(TEMPERS).toContain(strangerVoice(gone).temper)
    expect(strangerVoice(gone)).toEqual(strangerVoice(gone))
  })
})
