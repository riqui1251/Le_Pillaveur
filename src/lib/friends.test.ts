import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountLook } from '@/lib/corner/visit'
import { DECLINE_COOLDOWN_MS, isDeclineCooldownActive, listFriends, listPendingRequests } from './friends'

const findMany = vi.hoisted(() => vi.fn())
vi.mock('@/lib/prisma', () => ({ prisma: { friendship: { findMany } } }))

describe('isDeclineCooldownActive — relance après un refus', () => {
  const now = new Date('2026-09-10T12:00:00.000Z')

  it('bloque une relance immédiate', () => {
    expect(isDeclineCooldownActive(now, now)).toBe(true)
  })

  it('bloque une relance le lendemain', () => {
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    expect(isDeclineCooldownActive(yesterday, now)).toBe(true)
  })

  it('autorise la relance une fois le délai écoulé', () => {
    const old = new Date(now.getTime() - DECLINE_COOLDOWN_MS - 1)
    expect(isDeclineCooldownActive(old, now)).toBe(false)
  })

  it('laisse passer un refus sans horodatage (données antérieures au délai)', () => {
    expect(isDeclineCooldownActive(null, now)).toBe(false)
  })
})

describe('les listes d’amis montrent chacun avec sa tenue', () => {
  const preferences = { icon: 'olive', specialEffect: 'red', pawn: { style: 'dessin', shape: 'jeton', finish: 'vert', hat: 'none', acc: 'noeud', base: 'bois', trail: 'none', win: 'saut' } }
  const account = (id: string, displayName: string, onlinePreferencesJson: string | null = null) => ({ id, displayName, accountCode: `LP-${id}`, onlinePreferencesJson, lastSeenAt: null })
  const medhi = account('medhi', 'Medhi', JSON.stringify(preferences))
  const lina = account('lina', 'Lina')

  beforeEach(() => findMany.mockReset())

  it('la personne en face, dans un sens ou dans l’autre, sans ses réglages ni la date de sa dernière visite', async () => {
    findMany.mockResolvedValueOnce([
      { id: 'a', requesterId: 'lina', requester: lina, addressee: medhi },
      { id: 'b', requesterId: 'zoe', requester: account('zoe', 'Zoé'), addressee: lina },
    ])
    const friends = await listFriends('lina')
    expect(friends).toEqual([
      { friendshipId: 'a', userId: 'medhi', displayName: 'Medhi', accountCode: 'LP-medhi', isOnline: false, look: accountLook({ id: 'medhi', displayName: 'Medhi', onlinePreferences: preferences as never }) },
      { friendshipId: 'b', userId: 'zoe', displayName: 'Zoé', accountCode: 'LP-zoe', isOnline: false, look: accountLook({ id: 'zoe', displayName: 'Zoé' }) },
    ])
    expect(friends[0].look.pawn).toMatchObject({ shape: 'jeton', finish: 'vert' })
  })

  it('les demandes reçues et envoyées aussi', async () => {
    const createdAt = new Date('2026-12-30T10:00:00.000Z')
    findMany.mockResolvedValueOnce([{ id: 'r', requester: medhi, createdAt }]).mockResolvedValueOnce([{ id: 'e', addressee: lina, createdAt }])
    const { incoming, outgoing } = await listPendingRequests('zoe')
    expect(incoming).toEqual([{ id: 'r', userId: 'medhi', displayName: 'Medhi', accountCode: 'LP-medhi', createdAt: createdAt.toISOString(), look: expect.objectContaining({ icon: 'olive' }) }])
    expect(outgoing.map(({ userId, look }) => [userId, look.pawn])).toEqual([['lina', accountLook({ id: 'lina', displayName: 'Lina' }).pawn]])
  })
})
