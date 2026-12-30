import { afterEach, describe, expect, it, vi } from 'vitest'
import { isPageOutdated, reloadIfOutdated, shouldReloadForUpdate } from './version-refresh'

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

  it('à l’ouverture du coin : partout sauf pendant une partie ou à la télé', () => {
    for (const path of ['/', '/fr', '/fr/jeux', '/en/compte', '/es/soiree']) expect(shouldReloadForUpdate('overlay', path), path).toBe(true)
    for (const path of ['/fr/games/pmu', '/games/rafale', '/it/tv/ABCD', '/fr/tv']) expect(shouldReloadForUpdate('overlay', path), path).toBe(false)
  })

  it('une page dont le nom commence comme un jeu reste une page ordinaire', () => {
    expect(shouldReloadForUpdate('hidden', '/fr/gamesxyz')).toBe(true)
  })
})

/** Une page de la version `aaa1111`, et ce que le serveur lui répond. */
function openPage(answer: () => unknown, pathname = '/fr') {
  vi.stubEnv('NEXT_PUBLIC_BUILD_SHA', 'aaa1111')
  const page = new EventTarget()
  const reload = vi.fn()
  const asked = vi.fn(async (..._args: unknown[]) => ({ json: async () => answer() }))
  vi.stubGlobal('window', Object.assign(page, { location: { pathname, reload } }))
  vi.stubGlobal('fetch', asked)
  return { reload, asked, gesture: (type: string) => page.dispatchEvent(new Event(type)) }
}
const answered = () => new Promise((resolve) => setTimeout(resolve))
const unreachable = () => {
  throw new TypeError('Failed to fetch')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('isPageOutdated', () => {
  it('compare la version de la page à celle du serveur, jamais à une réponse gardée', async () => {
    const { asked } = openPage(() => ({ build: 'aaa1111' }))
    expect(await isPageOutdated()).toBe(false)
    expect(asked).toHaveBeenCalledWith('/api/version', { cache: 'no-store' })
    openPage(() => ({ build: 'bbb2222' }))
    expect(await isPageOutdated()).toBe(true)
  })

  it('dans le doute, ne se dit ni à jour ni en retard', async () => {
    for (const answer of [unreachable, () => ({ build: null }), () => ({ error: 'server_error' }), () => ({})]) {
      openPage(answer)
      expect(await isPageOutdated()).toBeNull()
    }
  })

  it('build sans sha : rien à demander', async () => {
    const { asked } = openPage(() => ({ build: 'bbb2222' }))
    vi.stubEnv('NEXT_PUBLIC_BUILD_SHA', undefined)
    expect(await isPageOutdated()).toBeNull()
    expect(asked).not.toHaveBeenCalled()
  })
})

describe('reloadIfOutdated', () => {
  const newer = () => ({ build: 'bbb2222' })

  it('page en retard : retient ce qui était ouvert, puis recharge une fois', async () => {
    const { reload } = openPage(newer)
    const keep = vi.fn(() => {
      expect(reload).not.toHaveBeenCalled()
      return true
    })
    reloadIfOutdated(keep)
    await answered()
    expect(keep).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('page à jour, ou serveur muet : rien ne bouge', async () => {
    for (const answer of [() => ({ build: 'aaa1111' }), unreachable]) {
      const { reload } = openPage(answer)
      const keep = vi.fn(() => true)
      reloadIfOutdated(keep)
      await answered()
      expect(keep).not.toHaveBeenCalled()
      expect(reload).not.toHaveBeenCalled()
    }
  })

  it('pendant une partie ou à la télé : ne demande même pas', async () => {
    for (const path of ['/fr/games/petit-buveur', '/fr/tv/ABCD']) {
      const { reload, asked } = openPage(newer, path)
      reloadIfOutdated(() => true)
      await answered()
      expect(asked).not.toHaveBeenCalled()
      expect(reload).not.toHaveBeenCalled()
    }
  })

  it('le joueur a déjà touché à quelque chose, ou refermé : on lui laisse la page', async () => {
    for (const type of ['pointerdown', 'keydown']) {
      const { reload, gesture } = openPage(newer)
      reloadIfOutdated(() => true)
      gesture(type)
      await answered()
      expect(reload, type).not.toHaveBeenCalled()
    }
    const { reload } = openPage(newer)
    const closed = reloadIfOutdated(() => true)
    closed()
    await answered()
    expect(reload).not.toHaveBeenCalled()
  })

  it('rien n’a pu être retenu : pas de rechargement, le joueur garde son coin', async () => {
    const { reload } = openPage(newer)
    reloadIfOutdated(() => false)
    await answered()
    expect(reload).not.toHaveBeenCalled()
  })
})
