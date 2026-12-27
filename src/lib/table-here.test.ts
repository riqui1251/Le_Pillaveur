import { describe, expect, it } from 'vitest'
import { TABLE_HERE_MS, isTableHereFresh } from './table-here'

const NOW = 1_800_000_000_000

describe('la table réunie autour de cet appareil', () => {
  it('reste réunie douze heures', () => {
    expect(isTableHereFresh(String(NOW), NOW)).toBe(true)
    expect(isTableHereFresh(String(NOW - TABLE_HERE_MS + 1), NOW)).toBe(true)
    expect(isTableHereFresh(String(NOW - TABLE_HERE_MS), NOW)).toBe(false)
  })

  it('ne croit ni une valeur illisible, ni une horloge en avance', () => {
    expect(isTableHereFresh(null, NOW)).toBe(false)
    expect(isTableHereFresh('', NOW)).toBe(false)
    expect(isTableHereFresh('hier', NOW)).toBe(false)
    expect(isTableHereFresh(String(NOW + 60_000), NOW)).toBe(false)
  })
})
