import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * PATCH /api/auth/online-preferences — icône, effet, cadre et pion du compte.
 *
 * Une clé absente du corps garde la valeur enregistrée (l'écran « Mon pion »
 * n'envoie que le pion) ; une pièce de pion verrouillée retombe sur celle
 * d'avant, sinon sur la pièce gratuite. Vraie route, base et session simulées.
 */

const { db, currentUserMock } = vi.hoisted(() => ({
  db: {
    cosmeticGrant: { findMany: vi.fn() },
    user: { update: vi.fn() },
  },
  currentUserMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: db }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: currentUserMock }))

import { PATCH } from './route'

const LOOK = { style: 'bois', shape: 'cavalier', finish: 'rouge', hat: 'none', acc: 'noeud', base: 'bois', trail: 'none', win: 'saut' }

type Prefs = { color: string; icon?: string; specialEffect?: string | null; iconFrame?: string | null; pawn?: typeof LOOK; voice?: { temper: string } }

const session = (over: { onlineXp?: number; role?: string; onlinePreferences?: Partial<Prefs> } = {}) => ({
  id: 'compte-1',
  role: over.role ?? 'user',
  onlineXp: over.onlineXp ?? 0,
  onlinePreferences: { color: 'bg-amber-500', icon: 'chope', specialEffect: 'red', iconFrame: null, ...over.onlinePreferences },
})

const send = async (body: unknown) => {
  const res = await PATCH(
    new Request('http://localhost/api/auth/online-preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  )
  return { status: res.status, body: await res.json() }
}

const saved = (): Prefs => JSON.parse(db.user.update.mock.calls[0][0].data.onlinePreferencesJson)

beforeEach(() => {
  vi.clearAllMocks()
  db.cosmeticGrant.findMany.mockResolvedValue([])
  db.user.update.mockResolvedValue({})
})

describe('PATCH /api/auth/online-preferences', () => {
  it('sans compte → 401', async () => {
    currentUserMock.mockResolvedValue(null)
    expect((await send({ pawn: LOOK })).status).toBe(401)
  })

  it('corps qui n’est pas un objet → 400, rien d’écrit', async () => {
    currentUserMock.mockResolvedValue(session())
    expect((await send([1, 2])).status).toBe(400)
    expect(db.user.update).not.toHaveBeenCalled()
  })

  it('le pion seul garde l’icône, l’effet et le cadre enregistrés', async () => {
    currentUserMock.mockResolvedValue(session({ onlineXp: 3000 }))
    expect((await send({ pawn: LOOK })).status).toBe(200)
    expect(saved()).toMatchObject({ icon: 'chope', specialEffect: 'red', iconFrame: null, pawn: LOOK })
  })

  it('le caractère, qui ne se règle que dans le coin, reste', async () => {
    currentUserMock.mockResolvedValue(session({ onlinePreferences: { voice: { temper: 'sage' } } }))
    await send({ pawn: LOOK, voice: { temper: 'raleur' } })
    expect(saved().voice).toEqual({ temper: 'sage' })
  })

  it('le profil sans pion garde le pion enregistré', async () => {
    currentUserMock.mockResolvedValue(session({ onlinePreferences: { pawn: { ...LOOK, shape: 'pion' } } }))
    await send({ icon: 'chope', specialEffect: null, iconFrame: null })
    expect(saved().pawn).toEqual({ ...LOOK, shape: 'pion' })
    expect(saved().specialEffect).toBeNull()
  })

  it('une pièce de niveau trop haut retombe sur la gratuite', async () => {
    currentUserMock.mockResolvedValue(session({ onlineXp: 0 }))
    await send({ pawn: { ...LOOK, acc: 'medaille' } })
    expect(saved().pawn).toMatchObject({ shape: 'pion', finish: 'rouge' })
    expect(saved().pawn?.acc).not.toBe('medaille')
  })

  it('une pièce verrouillée garde celle d’avant si elle reste débloquée', async () => {
    currentUserMock.mockResolvedValue(session({ onlineXp: 0, onlinePreferences: { pawn: { ...LOOK, shape: 'boule' } } }))
    await send({ pawn: { ...LOOK, shape: 'joker' } })
    expect(saved().pawn?.shape).toBe('boule')
  })

  it('le Carré VIP des pions débloque les pièces VIP', async () => {
    currentUserMock.mockResolvedValue(session())
    db.cosmeticGrant.findMany.mockResolvedValue([{ cosmeticKey: 'pion:vip' }])
    await send({ pawn: { ...LOOK, shape: 'diamant', finish: 'holo' } })
    expect(saved().pawn).toMatchObject({ shape: 'diamant', finish: 'holo' })
  })

  it('le grade ouvre les pièces staff', async () => {
    currentUserMock.mockResolvedValue(session({ role: 'admin' }))
    await send({ pawn: { ...LOOK, shape: 'dealer', finish: 'feutre' } })
    expect(saved().pawn).toMatchObject({ shape: 'dealer', finish: 'feutre' })
  })

  it('pion à null → retour au pion par défaut (plus de clé)', async () => {
    currentUserMock.mockResolvedValue(session({ onlinePreferences: { pawn: LOOK } }))
    await send({ pawn: null })
    expect('pawn' in saved()).toBe(false)
  })
})
