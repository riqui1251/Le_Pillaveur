import { describe, expect, it } from 'vitest'
import { mcTileStyle } from './tile-text'

const plafond = (word: string, roomy = false) => Number(/min\((\d+)px/.exec(mcTileStyle(word, roomy).fontSize)?.[1])

describe('mcTileStyle', () => {
  it('grandit les mots courts, réduit les longs', () => {
    expect(plafond('chat', true)).toBeGreaterThan(plafond('carnaval', true))
    expect(plafond('carnaval', true)).toBeGreaterThan(plafond('ordinateur', true))
  })

  it('compte les lettres, pas les accents ni les espaces de bord', () => {
    expect(mcTileStyle('  été  ')).toEqual(mcTileStyle('ete'))
    expect(plafond('mammouth', true)).toBeLessThan(plafond('jeunesse', true))
  })

  it('la grille de jeu monte plus haut que la grille de fin', () => {
    expect(plafond('bouteille', true)).toBeGreaterThan(plafond('bouteille'))
  })

  it('ne descend jamais sous 14 px', () => {
    for (const word of ['a', 'chat', 'cheval', 'interruttore', 'anticonstitutionnellement']) {
      for (const roomy of [false, true]) {
        expect(mcTileStyle(word, roomy).fontSize).toMatch(/^max\(14px, /)
      }
    }
  })
})
