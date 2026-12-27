import { describe, expect, it } from 'vitest'
import { initialHomePick, parseHomePick } from './home-choice'

describe('initialHomePick', () => {
  it('un compte qui jouait en ligne arrive sur Jeu libre, quel que soit le choix gardé', () => {
    expect(initialHomePick({ playMode: 'online', stored: 'soiree' })).toBe('libre')
    expect(initialHomePick({ playMode: 'online', stored: null })).toBe('libre')
  })

  it('sinon le dernier choix de l’appareil', () => {
    expect(initialHomePick({ playMode: 'local', stored: 'soiree' })).toBe('soiree')
    expect(initialHomePick({ playMode: null, stored: 'libre' })).toBe('libre')
  })

  it('sans choix gardé, aucune carte n’est choisie', () => {
    expect(initialHomePick({ playMode: null, stored: null })).toBeNull()
    expect(initialHomePick({ playMode: 'local', stored: null })).toBeNull()
  })
})

describe('parseHomePick', () => {
  it('ne garde que les deux modes connus', () => {
    expect(parseHomePick('soiree')).toBe('soiree')
    expect(parseHomePick('libre')).toBe('libre')
    expect(parseHomePick('online')).toBeNull()
    expect(parseHomePick(null)).toBeNull()
  })
})
