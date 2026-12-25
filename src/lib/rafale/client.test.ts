import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchRafaleBoard, sendRafaleScore, startRafaleRun } from './client'

const board = { period: 'week', week: '2026-12-17', endsAt: 5, total: 1, top: [], me: null, signedIn: true }
const respond = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('départ d’une série', () => {
  it('rend la série du serveur', async () => {
    const run = { week: '2026-12-17', endsAt: 5, seed: 'graine', token: 'jeton' }
    respond(200, run)
    await expect(startRafaleRun()).resolves.toEqual(run)
  })

  it('rend null sans réseau, en cas de refus ou de réponse illisible', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    await expect(startRafaleRun()).resolves.toBeNull()
    respond(429, { error: 'rate_limited' })
    await expect(startRafaleRun()).resolves.toBeNull()
    respond(200, '<html>portail wifi</html>')
    await expect(startRafaleRun()).resolves.toBeNull()
  })

  it('n’attend pas un serveur muet', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    })))
    const run = startRafaleRun(4_000)
    await vi.advanceTimersByTimeAsync(4_000)
    await expect(run).resolves.toBeNull()
  })
})

describe('envoi du score', () => {
  it('rend le classement à jour', async () => {
    respond(200, { points: 512, best: 512, improved: true, board })
    await expect(sendRafaleScore('jeton', [])).resolves.toEqual({ ok: true, data: { points: 512, best: 512, improved: true, board } })
  })

  it('distingue un refus du serveur d’une panne de réseau', async () => {
    respond(409, { error: 'rafale_run_invalid' })
    await expect(sendRafaleScore('jeton', [])).resolves.toEqual({ ok: false, status: 409, error: 'rafale_run_invalid' })
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    await expect(sendRafaleScore('jeton', [])).resolves.toEqual({ ok: false, status: 0, error: null })
  })
})

describe('classement', () => {
  it('demande la période voulue et refuse une réponse incomplète', async () => {
    respond(200, board)
    await expect(fetchRafaleBoard('all')).resolves.toEqual({ ok: true, data: board })
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/rafale/leaderboard?period=all')
    respond(200, { period: 'week' })
    await expect(fetchRafaleBoard('week')).resolves.toMatchObject({ ok: false, status: 0 })
  })
})
