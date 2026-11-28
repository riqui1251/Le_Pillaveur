import { describe, expect, it } from 'vitest'
import { MAX_RIDERS_SHOWN, splitRiders } from './race-riders'

describe('splitRiders — pions portés par une monture', () => {
  it('montre tout le monde jusqu’à trois', () => {
    expect(splitRiders([])).toEqual({ shown: [], extra: 0 })
    expect(splitRiders(['Léa'])).toEqual({ shown: ['Léa'], extra: 0 })
    expect(splitRiders(['Léa', 'Tom', 'Max'])).toEqual({ shown: ['Léa', 'Tom', 'Max'], extra: 0 })
  })

  it('garde les trois premiers dans l’ordre et compte le reste', () => {
    expect(splitRiders(['Léa', 'Tom', 'Max', 'Inès'])).toEqual({ shown: ['Léa', 'Tom', 'Max'], extra: 1 })
    const table = Array.from({ length: 12 }, (_, i) => `J${i + 1}`)
    const { shown, extra } = splitRiders(table)
    expect(shown).toEqual(['J1', 'J2', 'J3'])
    expect(shown.length + extra).toBe(table.length)
    expect(MAX_RIDERS_SHOWN).toBe(3)
  })

  it('accepte un autre plafond, jamais négatif', () => {
    expect(splitRiders(['a', 'b', 'c'], 1)).toEqual({ shown: ['a'], extra: 2 })
    expect(splitRiders(['a', 'b'], 0)).toEqual({ shown: [], extra: 2 })
    expect(splitRiders(['a', 'b'], -4)).toEqual({ shown: [], extra: 2 })
  })

  it('ne rend jamais le tableau reçu (copie)', () => {
    const riders = ['a', 'b']
    expect(splitRiders(riders).shown).not.toBe(riders)
  })
})
