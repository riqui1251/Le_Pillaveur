import { describe, expect, it } from 'vitest'
import { HOME_PICK_PARAM, homeCards, homePickHref, initialHomePick, parseHomePick } from './home-choice'

describe('initialHomePick', () => {
  it('un compte qui jouait en ligne arrive sur Jeu libre, quel que soit le choix gardé', () => {
    expect(initialHomePick({ playMode: 'online', stored: 'soiree' })).toBe('libre')
    expect(initialHomePick({ playMode: 'online', stored: null })).toBe('libre')
  })

  it('sinon le dernier choix de l’appareil', () => {
    expect(initialHomePick({ playMode: 'local', stored: 'soiree' })).toBe('soiree')
    expect(initialHomePick({ playMode: null, stored: 'libre' })).toBe('libre')
  })

  it('sans choix gardé, La Rafale est devant', () => {
    expect(initialHomePick({ playMode: null, stored: null })).toBe('rafale')
    expect(initialHomePick({ playMode: 'local', stored: null })).toBe('rafale')
  })
})

describe('homeCards', () => {
  it('La Rafale cachée quitte la main', () => {
    expect(homeCards(true)).toEqual(['soiree', 'rafale', 'libre'])
    expect(homeCards(false)).toEqual(['soiree', 'libre'])
  })
})

describe('homePickHref', () => {
  it('un lien vers une carte se relit comme ce choix', () => {
    expect(parseHomePick(new URL(homePickHref('rafale'), 'https://x.test').searchParams.get(HOME_PICK_PARAM))).toBe('rafale')
  })
})

describe('parseHomePick', () => {
  it('ne garde que les trois modes connus', () => {
    expect(parseHomePick('soiree')).toBe('soiree')
    expect(parseHomePick('rafale')).toBe('rafale')
    expect(parseHomePick('libre')).toBe('libre')
    expect(parseHomePick('online')).toBeNull()
    expect(parseHomePick(null)).toBeNull()
  })
})
