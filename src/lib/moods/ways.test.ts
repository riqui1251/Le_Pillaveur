import { describe, expect, it } from 'vitest'
import { GAMES, getGameById, type GameMeta } from '@/lib/games'
import { asksWho, seatsFor, seatsOf, waysToPlay } from './ways'

const LISTED = GAMES.filter((game) => !game.hidden)
const game = (id: string) => getGameById(id) as GameMeta

describe('comment on y joue', () => {
  it('un jeu publié se joue toujours d’une façon au moins, même Sans alcool', () => {
    for (const listed of LISTED) {
      expect(waysToPlay(listed, false).length, listed.id).toBeGreaterThan(0)
      expect(waysToPlay(listed, true).length, listed.id).toBeGreaterThan(0)
    }
  })

  it('la question ne se pose que pour un jeu qui existe des deux façons', () => {
    expect(waysToPlay(game('purple'), false)).toEqual(['ici', 'chacun'])
    expect(waysToPlay(game('pmu'), false)).toEqual(['ici'])
    expect(waysToPlay(game('imposteur'), false)).toEqual(['chacun'])
  })

  it('Sans alcool, une table en ligne attend une version du jeu prête pour elle', () => {
    expect(waysToPlay({ onlineReady: true }, true)).toEqual(['ici'])
    expect(waysToPlay({ onlineReady: true, softModeReady: true }, true)).toEqual(['ici', 'chacun'])
  })
})

describe('faut-il demander qui joue ?', () => {
  it('oui, sauf autour d’un appareil pour un jeu solo ou sans prénoms', () => {
    expect(asksWho(game('pmu'), 'ici')).toBe(true)
    expect(asksWho(game('rafale'), 'ici')).toBe(false)
    expect(asksWho(game('rafale'), 'chacun')).toBe(true)
    expect(asksWho(game('doigt-du-destin'), 'ici')).toBe(false)
  })
})

describe('à combien', () => {
  const table: GameMeta = { ...game('purple'), minPlayers: 3, maxPlayers: 8, localMinPlayers: 2, localMaxPlayers: undefined }

  it('chaque façon a ses bornes', () => {
    expect(seatsFor(table, 'ici')).toEqual({ min: 2, max: undefined })
    expect(seatsFor(table, 'chacun')).toEqual({ min: 3, max: 8 })
    expect(seatsFor(game('rafale'), 'ici')).toEqual({ min: 1, max: 1 })
  })

  it('tait un maximum qui n’en est pas un', () => {
    expect(seatsFor({ minPlayers: 2, maxPlayers: 30 }, 'chacun')).toEqual({ min: 2, max: undefined })
  })

  it('l’affiche annonce le plus petit minimum et le plafond en ligne', () => {
    expect(seatsOf(table, ['ici', 'chacun'])).toEqual({ min: 2, max: 8 })
    expect(seatsOf(table, ['ici'])).toEqual({ min: 2, max: undefined })
    expect(seatsOf(table, ['chacun'])).toEqual({ min: 3, max: 8 })
  })
})
