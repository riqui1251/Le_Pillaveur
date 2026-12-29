import { beforeEach, describe, expect, it, vi } from 'vitest'

const { currentUser, member } = vi.hoisted(() => ({
  currentUser: vi.fn(),
  member: { findUnique: vi.fn() },
}))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: currentUser }))
vi.mock('@/lib/prisma', () => ({ prisma: { onlineRoomMember: member } }))

import { subscribeReactions } from '@/lib/online/room-bus'
import { POST } from './route'

const heard = vi.fn()
subscribeReactions('r1', heard)

const react = async (body: unknown, roomId = 'r1') => {
  const res = await POST(
    new Request(`http://localhost/api/online/rooms/${roomId}/reaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ roomId }) }
  )
  return { status: res.status, body: await res.json() }
}

let seq = 0
beforeEach(() => {
  heard.mockClear()
  // Un compte par test : le plafond d'envois est compté par compte.
  currentUser.mockReset().mockResolvedValue({ id: `lea-${++seq}` })
  member.findUnique.mockReset().mockResolvedValue({ id: 'm1' })
})

describe('POST /api/online/rooms/[roomId]/reaction', () => {
  it('fait entendre la réaction à la table, sous le nom du compte', async () => {
    expect(await react({ code: 'sante', from: 'quelqu’un d’autre' })).toEqual({ status: 200, body: { ok: true } })
    expect(heard).toHaveBeenCalledExactlyOnceWith({ from: `lea-${seq}`, code: 'sante' })
  })

  it('ne se dit que d’une table où l’on est assis', async () => {
    member.findUnique.mockResolvedValue(null)
    expect(await react({ code: 'sante' })).toMatchObject({ status: 403, body: { error: 'forbidden' } })
    currentUser.mockResolvedValue(null)
    expect(await react({ code: 'sante' })).toMatchObject({ status: 401, body: { error: 'auth_required' } })
    expect(heard).not.toHaveBeenCalled()
  })

  it('n’accepte que les réactions connues, jamais du texte', async () => {
    for (const body of [{ code: 'coucou' }, { code: 4 }, {}, 'null', { code: ['sante'] }]) {
      expect(await react(body)).toMatchObject({ status: 400, body: { error: 'invalid_action' } })
    }
    expect((await react('{')).status).toBe(400)
    expect((await react({ code: 'x'.repeat(2_000) })).status).toBe(413)
    expect(heard).not.toHaveBeenCalled()
    expect(member.findUnique).not.toHaveBeenCalled()
  })

  it('arrête un compte qui en envoie sans fin', async () => {
    for (let i = 0; i < 90; i += 1) expect((await react({ code: 'rire' })).status).toBe(200)
    expect(await react({ code: 'rire' })).toMatchObject({ status: 429, body: { error: 'rate_limited' } })
    expect(heard).toHaveBeenCalledTimes(90)
  })
})
