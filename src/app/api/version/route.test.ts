import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

afterEach(() => vi.unstubAllEnvs())

describe('GET /api/version', () => {
  it('dit la version en ligne, sans jamais passer par un cache', async () => {
    vi.stubEnv('NEXT_PUBLIC_BUILD_SHA', 'abc1234')
    const res = await GET()
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ build: 'abc1234' })
  })

  it('build sans sha : rien à comparer', async () => {
    vi.stubEnv('NEXT_PUBLIC_BUILD_SHA', undefined)
    expect(await (await GET()).json()).toEqual({ build: null })
  })
})
