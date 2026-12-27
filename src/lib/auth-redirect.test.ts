import { describe, expect, it } from 'vitest'
import { AUTH_HOME, impliesOnlineMode, safeAuthRedirect } from './auth-redirect'

describe('destination après connexion', () => {
  it('mène aux jeux quand rien d’autre n’est demandé, ou que la demande est douteuse', () => {
    expect(AUTH_HOME).toBe('/jeux')
    for (const path of [null, undefined, '', 'jeux', 'https://evil.example', '//evil.example', '/\\evil.example', '/compte', '/compte?x=1']) {
      expect(safeAuthRedirect(path)).toBe('/jeux')
    }
  })

  it('garde un chemin du site, requête comprise', () => {
    expect(safeAuthRedirect('/jeux?jeu=imposteur')).toBe('/jeux?jeu=imposteur')
    expect(safeAuthRedirect('/games/quiz')).toBe('/games/quiz')
  })

  it('ne met en ligne que qui vient pour une table', () => {
    expect(impliesOnlineMode('/jeux?join=ABC234')).toBe(true)
    expect(impliesOnlineMode('/games/imposteur')).toBe(true)
    // La façon de jouer se choisit sur l'affiche.
    expect(impliesOnlineMode('/jeux')).toBe(false)
    expect(impliesOnlineMode('/jeux?jeu=purple')).toBe(false)
    expect(impliesOnlineMode('/joueurs')).toBe(false)
  })
})
