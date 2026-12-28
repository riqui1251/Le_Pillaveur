import { afterEach, describe, expect, it, vi } from 'vitest'
import { isStaleBundleError, reloadOnStaleBundle } from './stale-bundle'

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

describe('reloadOnStaleBundle', () => {
  const chunkError = { name: 'ChunkLoadError', message: 'Loading chunk 5429 failed.' }
  const browser = (onLine = true) => {
    const store = new Map<string, string>()
    const reload = vi.fn()
    vi.stubGlobal('window', {
      location: { reload },
      sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    })
    vi.stubGlobal('navigator', { onLine })
    return reload
  }
  afterEach(() => vi.unstubAllGlobals())

  it('recharge une fois, jamais en boucle', () => {
    const reload = browser()
    expect(reloadOnStaleBundle(chunkError)).toBe(true)
    expect(reloadOnStaleBundle(chunkError)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('ne recharge ni hors ligne, ni pour un vrai bogue', () => {
    const offline = browser(false)
    expect(reloadOnStaleBundle(chunkError)).toBe(false)
    expect(offline).not.toHaveBeenCalled()
    const online = browser()
    expect(reloadOnStaleBundle({ name: 'TypeError', message: 'x is undefined' })).toBe(false)
    expect(online).not.toHaveBeenCalled()
  })
})
