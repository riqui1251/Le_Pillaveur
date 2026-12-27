import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GAMES, getGameById } from '@/lib/games'
import { locales } from '@/i18n/routing'
import {
  GAME_POSTERS,
  MOODS,
  MOOD_IDS,
  drawableGames,
  gamePoster,
  groupByMood,
  interleave,
  orderMoodGames,
  posterBackground,
} from './index'
import { MASCOTS } from './mascots'
import { waysToPlay } from './ways'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const messages = (locale: string) => JSON.parse(readFileSync(here(`../../../messages/${locale}.json`), 'utf8'))
const LISTED = GAMES.filter((game) => !game.hidden)

/** Contraste WCAG entre deux couleurs `#rrggbb`. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, blue] = [1, 3, 5]
      .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue
  }
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

describe('chaque jeu publié a sa place sur le hub', () => {
  it.each(LISTED.map((game) => game.id))('%s : une envie, une affiche, un personnage', (id) => {
    expect(GAME_POSTERS[id], 'affiche (GAME_POSTERS)').toBeTruthy()
    expect(MASCOTS[id], 'personnage (mascots.ts)').toBeTruthy()
    expect(existsSync(here(`./art/${id}-front.svg`)), `art/${id}-front.svg`).toBe(true)
  })

  it('aucune affiche, aucun dessin pour un jeu qui n’existe plus', () => {
    for (const id of [...Object.keys(GAME_POSTERS), ...Object.keys(MASCOTS)]) expect(getGameById(id), id).toBeTruthy()
    for (const file of readdirSync(here('./art'))) {
      const id = file.replace(/-(front|back)\.svg$/, '')
      expect(MASCOTS[id], file).toBeTruthy()
    }
  })

  it('le porte-enseigne d’une envie est l’un de ses jeux', () => {
    expect(MOODS.map((mood) => mood.id)).toEqual([...MOOD_IDS])
    for (const mood of MOODS) expect(gamePoster(mood.face).mood, mood.id).toBe(mood.id)
  })

  it('le texte se lit sur les deux teintes de chaque affiche et sur chaque bande', () => {
    for (const [id, { color, accent, ink }] of Object.entries(GAME_POSTERS)) {
      expect(contrast(ink, color), `${id}, fond`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(ink, accent), `${id}, motif`).toBeGreaterThanOrEqual(4.5)
    }
    for (const mood of MOODS) expect(contrast(mood.ink, mood.color), mood.id).toBeGreaterThanOrEqual(4.5)
  })

  it('chaque motif donne un fond', () => {
    for (const poster of Object.values(GAME_POSTERS)) expect(posterBackground(poster)).toContain('gradient')
  })
})

describe('textes des affiches', () => {
  /** Sans alcool, une affiche n'invite pas à boire. */
  const DRINK: Record<string, RegExp> = {
    fr: /gorg|\bboi[rstv]|trinqu|apéro|\bverre/i,
    en: /\bsips?\b|drink|\bbooze/i,
    es: /sorbo|\bbeb|\bbrind|aperitivo|\btrago/i,
    it: /\bsors|\bbev|\bbere\b|\bbrind|aperitivo/i,
  }

  it.each([...locales])('une accroche courte par jeu (%s)', (locale) => {
    const { catalog } = messages(locale).games
    for (const { id } of LISTED) {
      expect(catalog[id].hook, id).toBeTruthy()
      expect(catalog[id].hook.length, `${id} : « ${catalog[id].hook} »`).toBeLessThanOrEqual(42)
    }
  })

  it.each([...locales])('Sans alcool, ni l’accroche ni la description ne font boire (%s)', (locale) => {
    const { catalog } = messages(locale).games
    for (const { id } of LISTED) {
      const { hook, softHook = hook, description, softDescription = description } = catalog[id]
      expect(softHook, id).not.toMatch(DRINK[locale])
      expect(softDescription, id).not.toMatch(DRINK[locale])
    }
  })

  it.each([...locales])('un jeu qui n’existe que d’une façon dit pourquoi (%s)', (locale) => {
    const { catalog } = messages(locale).games
    for (const game of LISTED) {
      const ways = waysToPlay(game, false)
      const { why } = catalog[game.id]
      if (ways.length > 1) expect(why, game.id).toBeUndefined()
      else {
        expect(why, game.id).toBeTruthy()
        // {one} : « un seul téléphone » ou « un seul écran », selon l'appareil. Chacun le sien n'en parle pas.
        expect(why.includes('{one}'), `${game.id} : « ${why} »`).toBe(ways[0] === 'ici')
      }
    }
  })

  it.each([...locales])('chaque envie a son mot et son sous-titre (%s)', (locale) => {
    const { names, hints } = messages(locale).hub.moods
    expect(Object.keys(names)).toEqual([...MOOD_IDS])
    expect(Object.keys(hints)).toEqual([...MOOD_IDS])
  })
})

describe('groupByMood', () => {
  it('range tous les jeux publiés, chacun une fois, dans l’ordre des envies', () => {
    const groups = groupByMood(LISTED)
    expect(groups.map((group) => group.mood.id)).toEqual([...MOOD_IDS])
    expect(groups.flatMap((group) => group.games.map((g) => g.id)).sort()).toEqual(LISTED.map((g) => g.id).sort())
  })

  it('garde de quoi choisir sans noyer : quatre à huit jeux par envie', () => {
    for (const { mood, games } of groupByMood(LISTED)) {
      expect(games.length, mood.id).toBeGreaterThanOrEqual(4)
      expect(games.length, mood.id).toBeLessThanOrEqual(8)
    }
  })

  it('oublie une envie sans jeu', () => {
    expect(groupByMood([{ id: 'quiz' }]).map((group) => group.mood.id)).toEqual(['cogiter'])
    expect(groupByMood([])).toEqual([])
  })
})

describe('orderMoodGames', () => {
  const games = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))
  const order = (options: { featured?: string[]; popular?: string[]; last?: string[] }) =>
    orderMoodGames(games, {
      featuredIds: options.featured ?? [],
      popularIds: options.popular ?? [],
      comesLast: (game) => (options.last ?? []).includes(game.id),
    }).map((game) => game.id)

  it('à la une, puis les plus joués, puis le catalogue', () => {
    expect(order({})).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(order({ featured: ['d'], popular: ['e', 'b'] })).toEqual(['d', 'e', 'b', 'a', 'c'])
  })

  it('ce qu’on ne peut pas lancer tout de suite passe derrière, même à la une', () => {
    expect(order({ featured: ['a'], last: ['a', 'c'] })).toEqual(['b', 'd', 'e', 'a', 'c'])
  })
})

describe('interleave', () => {
  it('mêle deux classements, le premier de chacun d’abord, sans doublon', () => {
    expect(interleave(['a', 'b', 'c'], ['x', 'a'])).toEqual(['a', 'x', 'b', 'c'])
    expect(interleave([], ['x', 'y'])).toEqual(['x', 'y'])
    expect(interleave([], [])).toEqual([])
  })
})

describe('drawableGames', () => {
  const games = ['a', 'b', 'c']
  const draw = (blocked: string[], fits: string[] | null) =>
    drawableGames(games, { blocked: (id) => blocked.includes(id), fits: fits && ((id) => fits.includes(id)) })

  it('sans table réunie, tire dans tout ce qui se lance', () => {
    expect(draw([], null)).toEqual(['a', 'b', 'c'])
    expect(draw(['b'], null)).toEqual(['a', 'c'])
  })

  it('table réunie, ne tire que ce qu’elle peut lancer', () => {
    expect(draw([], ['b', 'c'])).toEqual(['b', 'c'])
    expect(draw(['b'], ['b', 'c'])).toEqual(['c'])
  })

  it('tire quand même si rien ne lui convient', () => {
    expect(draw(['a'], [])).toEqual(['b', 'c'])
  })
})
