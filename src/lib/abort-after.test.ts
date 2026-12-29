import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abortAfter } from './abort-after'

describe('abortAfter', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('laisse la requête vivre jusqu’au délai, puis l’abandonne', () => {
    const signal = abortAfter(1_000)
    vi.advanceTimersByTime(999)
    expect(signal?.aborted).toBe(false)
    vi.advanceTimersByTime(1)
    expect(signal?.aborted).toBe(true)
  })

  it('rend la main sur une requête qui ne répond jamais', async () => {
    const hung = (signal?: AbortSignal) =>
      new Promise<never>((_, reject) => signal?.addEventListener('abort', () => reject(new Error('perdue'))))
    const read = expect(hung(abortAfter(1_000))).rejects.toThrow('perdue')
    await vi.advanceTimersByTimeAsync(1_000)
    await read
  })

  it('ne casse pas un navigateur sans AbortController', () => {
    vi.stubGlobal('AbortController', undefined)
    expect(abortAfter(1_000)).toBeUndefined()
  })
})
