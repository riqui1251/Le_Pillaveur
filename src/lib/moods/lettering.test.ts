import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GAMES } from '@/lib/games'
import { locales } from '@/i18n/routing'
import { fitTitle, letteringWidth, textWidth } from './lettering'

/** L'affiche d'un téléphone de 390 px (voir GamePoster). */
const POSTER = { width: 344, cap: (lines: number) => (lines === 1 ? 124 : lines === 2 ? 104 : 84), tracking: -0.02 }
const lines = (title: string) => fitTitle(title, POSTER).lines

describe('letteringWidth', () => {
  it('compte les capitales, accents compris', () => {
    expect(letteringWidth('É')).toBe(letteringWidth('E'))
    expect(letteringWidth('bluffer')).toBe(letteringWidth('BLUFFER'))
    expect(letteringWidth('ii')).toBeLessThan(letteringWidth('mm'))
  })

  it('une espace insécable compte comme une espace', () => {
    expect(letteringWidth('Dégaine\u00a0!')).toBe(letteringWidth('Dégaine !'))
  })

  it('un caractère inconnu compte large, pour ne jamais déborder', () => {
    expect(letteringWidth('漢')).toBeGreaterThanOrEqual(letteringWidth('M'))
  })
})

describe('textWidth', () => {
  it('mesure le texte tel qu’il est écrit : les minuscules sont plus étroites', () => {
    expect(textWidth('Alexandrine')).toBeLessThan(letteringWidth('Alexandrine'))
    expect(textWidth('ALEXANDRINE')).toBe(letteringWidth('ALEXANDRINE'))
    expect(textWidth('é')).toBe(textWidth('e'))
  })
})

describe('fitTitle', () => {
  it('coupe entre les mots et après un trait d’union', () => {
    expect(lines('Purple')).toEqual(['Purple'])
    expect(lines('Le Grand Pillaveur')).toEqual(['Le Grand', 'Pillaveur'])
    expect(lines('Toucher-Coulé')).toEqual(['Toucher-', 'Coulé'])
    expect(lines('À Vue de Nez')).toEqual(['À Vue', 'de Nez'])
  })

  it('ne laisse jamais un signe seul en tête de ligne', () => {
    expect(lines('Dégaine !')).toEqual(['Dégaine\u00a0!'])
    expect(lines("Qui est l'Espion ?").every((line) => !/^[?!]/.test(line))).toBe(true)
  })

  it('signale l’accent qui toucherait la ligne du dessus, et lui seul', () => {
    expect(fitTitle('Mots Codés', POSTER).roofed).toBe(true)
    expect(fitTitle('Dégaine !', POSTER).roofed).toBe(false)
    expect(fitTitle('Patate Chaude', POSTER).roofed).toBe(false)
  })

  it.each([...locales])('chaque titre tient en trois lignes, en grand, sans rien perdre (%s)', (locale) => {
    const path = fileURLToPath(new URL(`../../../messages/${locale}.json`, import.meta.url))
    const { catalog } = JSON.parse(readFileSync(path, 'utf8')).games
    for (const { id } of GAMES.filter((game) => !game.hidden)) {
      const { title } = catalog[id]
      const fitted = fitTitle(title, POSTER)
      expect(fitted.lines.length, title).toBeLessThanOrEqual(3)
      expect(fitted.lines.join('').replace(/\s/g, ''), title).toBe(title.replace(/\s/g, ''))
      expect(Math.min(POSTER.cap(fitted.lines.length), POSTER.width / fitted.em), title).toBeGreaterThanOrEqual(64)
    }
  })
})
