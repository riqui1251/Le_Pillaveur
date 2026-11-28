import { describe, expect, it } from 'vitest'
import { isStaleBundleError } from './stale-bundle'

describe('isStaleBundleError', () => {
  it('fichier de l’ancienne version disparu du serveur', () => {
    expect(isStaleBundleError({ name: 'ChunkLoadError', message: 'Loading chunk 4378 failed.' })).toBe(true)
    expect(isStaleBundleError({ name: 'Error', message: 'Loading CSS chunk 12 failed' })).toBe(true)
    expect(isStaleBundleError({ name: 'TypeError', message: 'Failed to fetch dynamically imported module: https://x/a.js' })).toBe(true)
    expect(isStaleBundleError({ name: 'TypeError', message: 'Importing a module script failed.' })).toBe(true)
  })

  it('module ancien resté en mémoire : appel compilé d’une fonction importée absente (Chrome, Firefox, Safari)', () => {
    expect(isStaleBundleError({ name: 'TypeError', message: '(0 , t.UU) is not a function' })).toBe(true)
    expect(isStaleBundleError({ name: 'TypeError', message: '(0, r.$y) is not a function' })).toBe(true)
    expect(
      isStaleBundleError({ name: 'TypeError', message: "(0,t.UU) is not a function. (In '(0,t.UU)(r.lv)', '(0,t.UU)' is undefined)" })
    ).toBe(true)
  })

  it('un vrai bogue ne déclenche pas de rechargement', () => {
    expect(isStaleBundleError({ name: 'TypeError', message: 'e.map is not a function' })).toBe(false)
    expect(isStaleBundleError({ name: 'TypeError', message: "Cannot read properties of undefined (reading 'id')" })).toBe(false)
    expect(isStaleBundleError({ name: 'Error', message: 'Rendered more hooks than during the previous render.' })).toBe(false)
    expect(isStaleBundleError(null)).toBe(false)
    expect(isStaleBundleError({})).toBe(false)
  })
})
