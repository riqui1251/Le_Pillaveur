import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * /api/admin/client-errors — journal des plantages et acquittement. Vraie
 * route, vraie garde, vrais rôles et vraie validation ; session et base
 * simulées.
 */

const { userMock, summaryMock, acknowledgeMock, undoMock } = vi.hoisted(() => ({
  userMock: vi.fn(),
  summaryMock: vi.fn(),
  acknowledgeMock: vi.fn(),
  undoMock: vi.fn(),
}))

vi.mock('@/lib/auth-server', () => ({ getCurrentUser: userMock }))
vi.mock('@/lib/client-errors-server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/client-errors-server')>()
  return {
    parseClientErrorAction: actual.parseClientErrorAction,
    summarizeClientErrors: summaryMock,
    acknowledgeClientError: acknowledgeMock,
    undoClientErrorAcknowledgement: undoMock,
  }
})

import { GET, POST } from './route'

const KEY = { name: 'ChunkLoadError', message: 'Loading chunk 5429 failed.', path: '/fr/games/telephone-dessine' }
const SUMMARY = { total24h: 0, groups: [] }

const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/admin/client-errors', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  )

beforeEach(() => {
  vi.resetAllMocks()
  userMock.mockResolvedValue({ id: 'staff', role: 'admin' })
  summaryMock.mockResolvedValue(SUMMARY)
  acknowledgeMock.mockResolvedValue(2)
  undoMock.mockResolvedValue(2)
})

describe('GET /api/admin/client-errors', () => {
  it.each([
    ['moderator', false],
    ['admin', true],
    ['fondateur', true],
  ])('%s : journal servi, acquittement %s', async (role, canAcknowledge) => {
    userMock.mockResolvedValue({ id: 'staff', role })
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ...SUMMARY, canAcknowledge })
  })

  it.each([['user'], [null]])('%s : 403, sans lecture', async (role) => {
    userMock.mockResolvedValue(role ? { id: 'compte', role } : null)
    const res = await GET()
    expect(res.status).toBe(403)
    expect(summaryMock).not.toHaveBeenCalled()
  })
})

describe('POST /api/admin/client-errors — acquitter', () => {
  it('admin : acquitte le défaut et rend la date qui sert à Annuler', async () => {
    const res = await post({ action: 'acknowledge', ...KEY })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(acknowledgeMock).toHaveBeenCalledWith(KEY, expect.any(Date))
    const at = acknowledgeMock.mock.calls[0][1] as Date
    expect(body).toEqual({ ...SUMMARY, canAcknowledge: true, acknowledged: 2, acknowledgedAt: at.toISOString() })
  })

  it('Annuler : rouvre l’acquittement de cette date-là', async () => {
    const at = '2026-11-29T12:00:00.000Z'
    const res = await post({ action: 'undo', ...KEY, acknowledgedAt: at })
    expect(res.status).toBe(200)
    expect(undoMock).toHaveBeenCalledWith(KEY, new Date(at))
    expect(await res.json()).toEqual({ ...SUMMARY, canAcknowledge: true, reopened: 2 })
  })

  it.each([['moderator'], ['user'], [null]])('%s : 403 codé, rien d’écrit', async (role) => {
    userMock.mockResolvedValue(role ? { id: 'compte', role } : null)
    const res = await post({ action: 'acknowledge', ...KEY })
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'forbidden', code: 'forbidden' })
    expect(acknowledgeMock).not.toHaveBeenCalled()
  })

  it('corps invalide : 400 codé, rien d’écrit', async () => {
    for (const body of [{ action: 'acknowledge', ...KEY, path: 'sans-slash' }, { action: 'undo', ...KEY }, { ...KEY }]) {
      const res = await post(body)
      expect(res.status).toBe(400)
      expect((await res.json()).code).toBe('invalid_action')
    }
    expect(acknowledgeMock).not.toHaveBeenCalled()
    expect(undoMock).not.toHaveBeenCalled()
  })

  it('panne de la base : 500 codé, jamais une page HTML', async () => {
    acknowledgeMock.mockRejectedValueOnce(new Error('SQLITE_BUSY'))
    const res = await post({ action: 'acknowledge', ...KEY })
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'server_error', code: 'server_error' })
  })
})
