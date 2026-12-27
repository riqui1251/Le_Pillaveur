import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * /api/admin/ambient-tables — la vraie route, les vrais rôles, le vrai moteur
 * et le vrai compte des joueurs ; session, base et journal simulés.
 * Lecture : admin+ ; réglage : super admin+, validé et journalisé.
 */

const { userMock, logMock, invalidateMock, db } = vi.hoisted(() => ({
  userMock: vi.fn(),
  logMock: vi.fn(),
  invalidateMock: vi.fn(),
  db: {
    settingFind: vi.fn(),
    settingUpsert: vi.fn(),
    users: vi.fn(),
    browsers: vi.fn(),
  },
}))

vi.mock('@/lib/auth-server', () => ({ getCurrentUser: userMock }))
vi.mock('@/lib/supervision-overview-server', () => ({ logStaffAction: logMock }))
vi.mock('@/lib/game-catalog-server', () => ({ getStaffHiddenGameIds: vi.fn(async () => []) }))
vi.mock('@/lib/online/lobbies-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/online/lobbies-cache')>()),
  invalidateLobbiesCache: invalidateMock,
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    siteSetting: { findUnique: db.settingFind, upsert: db.settingUpsert },
    user: { findMany: db.users },
    sitePresence: { findMany: db.browsers },
  },
}))

import { GET, PATCH } from './route'
import { forgetAmbientSetting } from '@/lib/online/ambient-server'
import { forgetOnlinePlayersCount } from '@/lib/presence-count-server'

/** Mardi 17 novembre 2026, 5 h à Paris : seules les tables d'ancrage tournent. */
const NOW = Date.parse('2026-11-17T04:00:00Z')

const stored = (value: string | null) => db.settingFind.mockResolvedValue(value === null ? null : { key: 'ambient.level', value })

const patch = (body: unknown) =>
  PATCH(
    new Request('http://test/api/admin/ambient-tables', {
      method: 'PATCH',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  )

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  forgetAmbientSetting()
  forgetOnlinePlayersCount()
  userMock.mockResolvedValue({ id: 'staff', role: 'superadmin' })
  logMock.mockResolvedValue(undefined)
  stored(null)
  db.settingUpsert.mockResolvedValue(undefined)
  // Deux comptes en ligne, plus un navigateur anonyme ; le troisième
  // navigateur est celui d'un compte déjà compté.
  db.users.mockResolvedValue([{ id: 'u1' }, { id: 'u2' }])
  db.browsers.mockResolvedValue([{ userId: null }, { userId: 'u1' }])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('GET /api/admin/ambient-tables', () => {
  it.each([['admin'], ['superadmin'], ['fondateur']])('%s : état servi', async (role) => {
    userMock.mockResolvedValue({ id: 'staff', role })

    const res = await GET()

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Object.keys(body).sort()).toEqual(['canEdit', 'realPlayers', 'setting', 'simulated'])
    expect(Object.keys(body.simulated).sort()).toEqual(['launchesLastHour', 'liveGames', 'players'])
  })

  it.each([['moderator'], ['user'], [null]])('%s : 403 codé', async (role) => {
    userMock.mockResolvedValue(role ? { id: 'joueur', role } : null)

    const res = await GET()

    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'forbidden', code: 'forbidden' })
    expect(db.settingFind).not.toHaveBeenCalled()
  })

  it('canEdit : faux pour un admin, vrai pour un super admin', async () => {
    userMock.mockResolvedValue({ id: 'staff', role: 'admin' })
    expect((await (await GET()).json()).canEdit).toBe(false)
    userMock.mockResolvedValue({ id: 'staff', role: 'superadmin' })
    expect((await (await GET()).json()).canEdit).toBe(true)
  })

  it('sépare les vrais joueurs de ce que les tables simulées ajoutent', async () => {
    const body = await (await GET()).json()

    expect(body.setting).toBe('calm')
    expect(body.realPlayers).toBe(3)
    expect(body.simulated.liveGames.length).toBeGreaterThanOrEqual(1)
    expect(body.simulated.players).toBeGreaterThanOrEqual(2)
    expect(body.simulated.launchesLastHour).toBeGreaterThanOrEqual(1)
    for (const table of body.simulated.liveGames) {
      expect(Object.keys(table).sort()).toEqual(['gameId', 'id', 'isPrivate', 'openedAgoMinutes', 'playerCount'])
    }
  })

  it('éteintes : rien de simulé, le vrai compte reste', async () => {
    stored('off')

    const body = await (await GET()).json()

    expect(body).toEqual({
      canEdit: true,
      setting: 'off',
      realPlayers: 3,
      simulated: { players: 0, liveGames: [], launchesLastHour: 0 },
    })
  })
})

describe('PATCH /api/admin/ambient-tables', () => {
  it.each([['admin'], ['moderator'], ['user'], [null]])('%s : 403 sans rien écrire', async (role) => {
    userMock.mockResolvedValue(role ? { id: 'joueur', role } : null)

    const res = await patch({ setting: 'off' })

    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe('forbidden')
    expect(db.settingUpsert).not.toHaveBeenCalled()
    expect(logMock).not.toHaveBeenCalled()
    expect(invalidateMock).not.toHaveBeenCalled()
  })

  it.each([['superadmin'], ['fondateur']])('%s : règle le niveau, journalisé, guichet rafraîchi, réponse = forme du GET', async (role) => {
    userMock.mockResolvedValue({ id: 'staff', role })

    const res = await patch({ setting: 'lively' })

    expect(res.status).toBe(200)
    expect(db.settingUpsert).toHaveBeenCalledWith({
      where: { key: 'ambient.level' },
      create: { key: 'ambient.level', value: 'lively' },
      update: { value: 'lively' },
    })
    expect(logMock).toHaveBeenCalledTimes(1)
    expect(logMock).toHaveBeenCalledWith({
      actorId: 'staff',
      action: 'site-setting',
      detail: 'Tables simulées : animées',
    })
    expect(invalidateMock).toHaveBeenCalledTimes(1)
    const body = await res.json()
    expect(body.setting).toBe('lively')
    expect(body.canEdit).toBe(true)
    expect(Object.keys(body).sort()).toEqual(['canEdit', 'realPlayers', 'setting', 'simulated'])
  })

  it('les trois niveaux sont acceptés avec leur libellé au journal', async () => {
    const labels = { off: 'éteintes', lively: 'animées', calm: 'discrètes' } as const
    for (const setting of ['off', 'lively', 'calm'] as const) {
      logMock.mockClear()

      const res = await patch({ setting })

      expect(res.status).toBe(200)
      expect((await res.json()).setting).toBe(setting)
      expect(logMock.mock.calls[0][0].detail).toBe(`Tables simulées : ${labels[setting]}`)
    }
  })

  it('éteindre vide tout de suite ce que la route annonce', async () => {
    const body = await (await patch({ setting: 'off' })).json()

    expect(body.simulated).toEqual({ players: 0, liveGames: [], launchesLastHour: 0 })
    expect(body.realPlayers).toBe(3)
  })

  it('même niveau qu’avant : ni journal ni rafraîchissement du guichet', async () => {
    stored('lively')

    const res = await patch({ setting: 'lively' })

    expect(res.status).toBe(200)
    expect(logMock).not.toHaveBeenCalled()
    expect(invalidateMock).not.toHaveBeenCalled()
  })

  it('refuse un corps mal formé ou un niveau inconnu : invalid_action 400', async () => {
    const bodies = [{}, { setting: 'on' }, { setting: 'OFF' }, { setting: 1 }, { setting: null }, { level: 'off' }, null, [], 'off']
    for (const body of bodies) {
      const res = await patch(JSON.stringify(body))
      expect(res.status, JSON.stringify(body)).toBe(400)
      expect((await res.json()).error).toBe('invalid_action')
    }
    expect(db.settingUpsert).not.toHaveBeenCalled()
    expect(logMock).not.toHaveBeenCalled()
  })

  it('JSON illisible : invalid_json 400 ; corps trop gros : payload_too_large 413', async () => {
    const bad = await patch('{pas du json')
    expect(bad.status).toBe(400)
    expect((await bad.json()).error).toBe('invalid_json')

    const big = await patch(JSON.stringify({ setting: 'off', pad: 'x'.repeat(2000) }))
    expect(big.status).toBe(413)
    expect((await big.json()).error).toBe('payload_too_large')
    expect(db.settingUpsert).not.toHaveBeenCalled()
  })

  it('une panne d’écriture sort en server_error 500, sans journal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db.settingUpsert.mockRejectedValue(new Error('locked'))

    const res = await patch({ setting: 'off' })

    expect(res.status).toBe(500)
    expect((await res.json()).error).toBe('server_error')
    expect(logMock).not.toHaveBeenCalled()
    expect(invalidateMock).not.toHaveBeenCalled()
  })
})
