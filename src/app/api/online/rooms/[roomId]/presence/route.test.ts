import { beforeEach, describe, expect, it, vi } from 'vitest'

// Une seule lecture, en arrière-plan, au premier battement d'un siège : a-t-il
// une place à reprendre ? Aucune requête ensuite.
const { memberMock } = vi.hoisted(() => ({ memberMock: { findUnique: vi.fn(async () => null) } }))
vi.mock('@/lib/prisma', () => ({ prisma: { onlineRoomMember: memberMock } }))

import { clearSeats, openSeat } from '@/lib/online/presence'
import { POST } from './route'

const beat = async (body: unknown, roomId = 'r1') => {
  const res = await POST(
    // `sendBeacon` envoie du texte, sans type JSON.
    new Request(`http://localhost/api/online/rooms/${roomId}/presence`, {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ roomId }) }
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  clearSeats()
  memberMock.findUnique.mockClear()
})

describe('POST /api/online/rooms/[roomId]/presence', () => {
  it('reconnaît le siège à son jeton, dans sa salle seulement', async () => {
    const { token } = openSeat('r1', 'lea')
    for (const signal of ['here', 'away', 'closing']) {
      expect(await beat({ seat: token, signal })).toEqual({ status: 200, body: { ok: true } })
    }
    expect(await beat({ seat: token, signal: 'here' }, 'r2')).toEqual({ status: 200, body: { ok: false } })
    expect(await beat({ seat: 'inconnu', signal: 'here' })).toEqual({ status: 200, body: { ok: false } })
  })

  it('ne touche à la base qu’une fois par siège', async () => {
    const { token } = openSeat('r1', 'lea')
    for (let i = 0; i < 4; i += 1) await beat({ seat: token, signal: 'here' })
    expect(memberMock.findUnique).toHaveBeenCalledTimes(1)
  })

  it('refuse un corps mal formé ou trop gros', async () => {
    const { token } = openSeat('r1', 'lea')
    for (const body of [{ seat: token }, { signal: 'here' }, { seat: 4, signal: 'here' }, { seat: token, signal: 'partout' }, 'null']) {
      expect(await beat(body)).toMatchObject({ status: 400, body: { error: 'invalid_action' } })
    }
    expect((await beat('{')).status).toBe(400)
    expect((await beat({ seat: 'x'.repeat(2_000), signal: 'here' })).status).toBe(413)
  })
})
