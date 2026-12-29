import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * PATCH /api/auth/online-display-name : le pseudo choisi doit être celui que
 * les AUTRES voient. Les tables, les amis et les classements lisent
 * `displayName` ; n'écrire que `name` ne changeait rien pour eux.
 */

const { db, currentUserMock, takenMock } = vi.hoisted(() => ({
  db: { user: { update: vi.fn() } },
  currentUserMock: vi.fn(),
  takenMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: db }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: currentUserMock }))
vi.mock('@/lib/name-moderation/request-locale', () => ({ resolveRequestLocale: async () => 'fr' }))
vi.mock('@/lib/name-moderation/extra-terms-server', () => ({ ensureServerModerationTermsLoaded: async () => {} }))
vi.mock('@/lib/name-moderation-attempt-log', () => ({ logRejectedNameOnServer: vi.fn() }))
vi.mock('@/lib/display-name', async (original) => ({
  ...(await original<typeof import('@/lib/display-name')>()),
  isDisplayNameTaken: takenMock,
}))

import { PATCH } from './route'

const send = (onlineDisplayName: unknown) =>
  PATCH(new Request('http://localhost/x', { method: 'PATCH', body: JSON.stringify({ onlineDisplayName }) }))

beforeEach(() => {
  vi.clearAllMocks()
  db.user.update.mockResolvedValue({})
  currentUserMock.mockResolvedValue({ id: 'compte-1', locale: 'fr' })
  takenMock.mockResolvedValue(false)
})

describe('changer de pseudo', () => {
  it('le change pour les autres joueurs aussi', async () => {
    expect((await send('  Riton  ')).status).toBe(200)
    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: 'compte-1' },
      data: { displayName: 'Riton', name: 'Riton', onlineDisplayName: null },
    })
  })

  it('refuse un pseudo vide ou déjà pris, sans rien écrire', async () => {
    expect((await send('')).status).toBe(400)
    takenMock.mockResolvedValue(true)
    expect((await send('Riton')).status).toBe(409)
    expect(db.user.update).not.toHaveBeenCalled()
  })
})
