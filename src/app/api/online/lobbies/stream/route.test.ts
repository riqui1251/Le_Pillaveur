import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * /api/online/lobbies/stream — la vraie route et la vraie annonce : une table
 * créée ailleurs dans le serveur arrive sur le flux, et le flux ne porte
 * jamais la liste elle-même.
 */

const { userMock } = vi.hoisted(() => ({ userMock: vi.fn() }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: userMock }))

import { GET } from './route'
import { LOBBIES_NOTICE_GAP_MS, invalidateLobbiesCache } from '@/lib/online/lobbies-cache'
import { MAX_STREAMS_PER_USER, resetStreamRegistry, streamCounts } from '@/lib/online/stream-registry'
import { STREAM_HEARTBEAT_MS } from '@/hooks/online-room-polling'

async function connect() {
  const abort = new AbortController()
  const response = await GET(new Request('http://localhost/api/online/lobbies/stream', { signal: abort.signal }))
  const reader = response.body!.getReader()
  const next = async () => new TextDecoder().decode((await reader.read()).value)
  return { abort, response, next }
}

beforeEach(() => {
  vi.useFakeTimers()
  resetStreamRegistry()
  userMock.mockResolvedValue({ id: 'u1' })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('GET /api/online/lobbies/stream', () => {
  it('sans session : 401, aucun flux retenu', async () => {
    userMock.mockResolvedValue(null)

    expect((await GET(new Request('http://localhost/'))).status).toBe(401)
    expect(streamCounts().total).toBe(0)
  })

  it('annonce une table qui s’ouvre, sans dire laquelle, puis se tait une fois fermé', async () => {
    const { abort, next } = await connect()
    expect(await next()).toBe('event: ready\ndata: {}\n\n')

    invalidateLobbiesCache()
    expect(await next()).toBe('event: changed\ndata: {}\n\n')

    abort.abort()
    expect(streamCounts().total).toBe(0)
    vi.advanceTimersByTime(LOBBIES_NOTICE_GAP_MS)
    invalidateLobbiesCache()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('bat régulièrement pour que l’écran repère un flux mort', async () => {
    const { abort, next } = await connect()
    await next()

    vi.advanceTimersByTime(STREAM_HEARTBEAT_MS)

    expect(await next()).toBe('event: ping\ndata: {}\n\n')
    abort.abort()
  })

  it('un compte au plafond de flux est refusé', async () => {
    const opened = []
    for (let i = 0; i < MAX_STREAMS_PER_USER; i += 1) opened.push(await connect())

    expect((await GET(new Request('http://localhost/'))).status).toBe(429)
    for (const { abort } of opened) abort.abort()
  })
})
