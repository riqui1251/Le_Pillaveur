import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import {
  CHUNK_RETRY_DELAYS_MS,
  installChunkLoadRetry,
  isRetryableChunkError,
  keepStylesInChunks,
  withChunkLoadRetry,
  type ChunkRuntime,
} from './chunk-load-retry'

/** Erreur telle que webpack la lève (runtime JSONP du build de prod). */
function chunkError(type: 'error' | 'missing' | 'timeout', chunkId = 5429) {
  const url = `https://lepillaveur.fr/_next/static/chunks/${chunkId}-b7dcfe0b142c7b95.js`
  return Object.assign(new Error(`Loading chunk ${chunkId} failed.\n(${type}: ${url})`), {
    name: 'ChunkLoadError',
    type,
    request: url,
  })
}

function setup(outcomes: Array<'ok' | Error>, opts: { offline?: boolean } = {}) {
  const ensure = vi.fn(async (chunkId: string | number) => {
    const next = outcomes.shift()
    if (next === undefined || next === 'ok') return [chunkId]
    throw next
  })
  const sleep = vi.fn(async (ms: number) => {
    void ms
  })
  const retrying = withChunkLoadRetry(ensure, { sleep, isOffline: () => opts.offline === true })
  return { ensure, sleep, retrying }
}

describe('withChunkLoadRetry', () => {
  it('morceau reçu du premier coup : aucune attente, valeur de webpack rendue telle quelle', async () => {
    const { ensure, sleep, retrying } = setup(['ok'])
    await expect(retrying(5429)).resolves.toEqual([5429])
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('téléchargement raté puis réussi (28/11, Téléphone Dessiné) : le jeu se charge sans écran d’erreur', async () => {
    const { ensure, sleep, retrying } = setup([chunkError('error'), 'ok'])
    await expect(retrying(5429)).resolves.toEqual([5429])
    expect(ensure).toHaveBeenCalledTimes(2)
    expect(ensure).toHaveBeenNthCalledWith(2, 5429)
    expect(sleep).toHaveBeenCalledWith(CHUNK_RETRY_DELAYS_MS[0])
  })

  it('deux ratés puis réussi : deux attentes, 1 s puis 3 s', async () => {
    const { ensure, sleep, retrying } = setup([chunkError('error'), chunkError('missing'), 'ok'])
    await expect(retrying(5429)).resolves.toEqual([5429])
    expect(ensure).toHaveBeenCalledTimes(3)
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 3000])
  })

  it('fichier vraiment disparu (version périmée) : trois essais, puis l’erreur de webpack pour l’écran d’erreur', async () => {
    const last = chunkError('error')
    const { ensure, retrying } = setup([chunkError('error'), chunkError('error'), last])
    await expect(retrying(5429)).rejects.toBe(last)
    expect(ensure).toHaveBeenCalledTimes(1 + CHUNK_RETRY_DELAYS_MS.length)
  })

  it('hors ligne : pas de nouvelle tentative, le service worker a déjà servi son cache', async () => {
    const error = chunkError('error')
    const { ensure, sleep, retrying } = setup([error, 'ok'], { offline: true })
    await expect(retrying(5429)).rejects.toBe(error)
    expect(ensure).toHaveBeenCalledTimes(1)
    expect(sleep).not.toHaveBeenCalled()
  })

  it('délai dépassé (120 s déjà attendues par webpack) : pas de nouvelle tentative', async () => {
    const error = chunkError('timeout')
    const { ensure, retrying } = setup([error, 'ok'])
    await expect(retrying(5429)).rejects.toBe(error)
    expect(ensure).toHaveBeenCalledTimes(1)
  })
})

describe('isRetryableChunkError', () => {
  it('tout échec de chargement sauf le délai dépassé', () => {
    expect(isRetryableChunkError(chunkError('error'))).toBe(true)
    expect(isRetryableChunkError(chunkError('missing'))).toBe(true)
    expect(isRetryableChunkError(new Error('Loading CSS chunk 12 failed.'))).toBe(true)
    expect(isRetryableChunkError(null)).toBe(true)
    expect(isRetryableChunkError(chunkError('timeout'))).toBe(false)
  })
})

describe('keepStylesInChunks', () => {
  it('la fonction que Next pose ensuite est ignorée : webpack attend la feuille lui-même', () => {
    const scope: { _N_E_STYLE_LOAD?: unknown } = {}
    keepStylesInChunks(scope)
    scope._N_E_STYLE_LOAD = () => Promise.resolve()
    expect(scope._N_E_STYLE_LOAD).toBeUndefined()
  })

  it('Next choisit toujours sur cette fonction : à revoir s’il change de méthode', () => {
    const insert = readFileSync(createRequire(import.meta.url).resolve('next/dist/build/webpack/config/blocks/css/index.js'), 'utf8')
    expect(insert).toMatch(/typeof _N_E_STYLE_LOAD === 'function'[\s\S]+?\} else \{\s+document\.head\.appendChild\(linkTag\)/)
  })
})

describe('installChunkLoadRetry', () => {
  it('enveloppe la fonction de chargement du runtime, une seule fois', async () => {
    const original = vi.fn(async () => [])
    const runtime: ChunkRuntime = { e: original }
    expect(installChunkLoadRetry(runtime)).toBe(true)
    const wrapped = runtime.e
    expect(wrapped).not.toBe(original)
    expect(installChunkLoadRetry(runtime)).toBe(false)
    expect(runtime.e).toBe(wrapped)
    await runtime.e?.(42)
    expect(original).toHaveBeenCalledWith(42)
  })

  it('sans runtime webpack (tests, autre empaqueteur) : ne fait rien', () => {
    expect(installChunkLoadRetry(undefined)).toBe(false)
    expect(installChunkLoadRetry({})).toBe(false)
  })
})
