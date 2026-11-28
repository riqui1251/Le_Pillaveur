import { describe, expect, it } from 'vitest'
import { shouldReloadForUpdate } from './version-refresh'

describe('shouldReloadForUpdate', () => {
  it('à la navigation suivante, toujours : la page demandée arrive dans la nouvelle version', () => {
    expect(shouldReloadForUpdate('navigation', '/fr/games/petit-buveur')).toBe(true)
    expect(shouldReloadForUpdate('navigation', '/fr/pion')).toBe(true)
  })

  it('en arrière-plan hors partie : on recharge', () => {
    expect(shouldReloadForUpdate('hidden', '/fr')).toBe(true)
    expect(shouldReloadForUpdate('hidden', '/fr/pion')).toBe(true)
    expect(shouldReloadForUpdate('hidden', '/en/compte')).toBe(true)
    expect(shouldReloadForUpdate('hidden', '/')).toBe(true)
  })

  it('en arrière-plan pendant une partie ou à la télé : on attend la navigation suivante', () => {
    expect(shouldReloadForUpdate('hidden', '/fr/games/petit-buveur')).toBe(false)
    expect(shouldReloadForUpdate('hidden', '/it/games/blackjack')).toBe(false)
    expect(shouldReloadForUpdate('hidden', '/fr/tv/ABCD')).toBe(false)
    expect(shouldReloadForUpdate('hidden', '/games/pmu')).toBe(false)
  })

  it('une page dont le nom commence comme un jeu reste une page ordinaire', () => {
    expect(shouldReloadForUpdate('hidden', '/fr/gamesxyz')).toBe(true)
  })
})
