import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * /api/online/corner : son coin et celui des autres. Vraies routes, base et
 * session simulées. Ce qu'on vérifie surtout : qui peut entrer chez qui, ce
 * qu'un visiteur n'apprend pas, et qu'aucune pièce verrouillée ne s'enregistre.
 */

const { db, currentUserMock } = vi.hoisted(() => ({
  db: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    achievement: { findMany: vi.fn() },
    cosmeticGrant: { findMany: vi.fn() },
    cornerNote: { findMany: vi.fn(), findUnique: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() },
    userBlock: { findFirst: vi.fn(), findMany: vi.fn() },
    onlineMatchResult: { findMany: vi.fn(), groupBy: vi.fn() },
  },
  currentUserMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: db }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: currentUserMock }))

import { GET, PATCH } from './route'
import { POST } from './notes/route'
import { DELETE } from './notes/[authorId]/route'
import { xpForLevel } from '@/lib/online/cosmetics'
import { DEFAULT_PAWN_LOOK } from '@/lib/pawns/look'
import { REACTIONS } from '@/lib/corner/reactions'
import { TEMPERS } from '@/lib/corner/temperaments'

let nth = 0
/** Un compte neuf à chaque essai : la limite de fréquence compte par compte. */
const me = (level = 1, role = 'user') => ({ id: `moi-${++nth}`, onlineXp: xpForLevel(level), role })

const row = (over: Record<string, unknown> = {}) => ({
  id: 'lina',
  displayName: 'Lina',
  onlinePreferencesJson: null,
  cornerJson: null,
  onlineXp: xpForLevel(9),
  role: 'user',
  streakCount: 0,
  streakLastDay: null,
  ...over,
})

const LOOK = { pawn: { ...DEFAULT_PAWN_LOOK, shape: 'boule', finish: 'vert' }, icon: 'chope', specialEffect: 'red', iconFrame: null, voice: { temper: 'raleur' } }

const get = (query = '') => GET(new Request(`http://localhost/api/online/corner${query}`))
const patch = (body: unknown) =>
  PATCH(new Request('http://localhost/api/online/corner', { method: 'PATCH', body: JSON.stringify(body) }))
const post = (body: unknown) =>
  POST(new Request('http://localhost/api/online/corner/notes', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => {
  vi.clearAllMocks()
  db.user.findUnique.mockResolvedValue(row())
  db.user.update.mockResolvedValue({})
  db.achievement.findMany.mockResolvedValue([])
  db.cosmeticGrant.findMany.mockResolvedValue([])
  db.cornerNote.findMany.mockResolvedValue([])
  db.cornerNote.findUnique.mockResolvedValue(null)
  db.userBlock.findFirst.mockResolvedValue(null)
  db.userBlock.findMany.mockResolvedValue([])
  db.onlineMatchResult.findMany.mockResolvedValue([])
  db.onlineMatchResult.groupBy.mockResolvedValue([])
})

describe('GET : son coin', () => {
  it('sans compte → 401', async () => {
    currentUserMock.mockResolvedValue(null)
    expect((await get()).status).toBe(401)
  })

  it('jamais réglé : le coin par défaut, le pion tiré du nom, les parties comptées', async () => {
    currentUserMock.mockResolvedValue({ ...me(3), id: 'lina' })
    db.onlineMatchResult.groupBy.mockResolvedValue([
      { gameId: 'quiz', outcome: 'win', _count: { _all: 2 } },
      { gameId: 'quiz', outcome: 'loss', _count: { _all: 3 } },
      { gameId: 'espion', outcome: 'win', _count: { _all: 1 } },
    ])
    db.achievement.findMany.mockResolvedValue([{ type: 'first_win' }, { type: 'retiré_du_jeu' }])
    const { corner } = await (await get()).json()
    expect(corner).toMatchObject({
      mine: true,
      name: 'Lina',
      earned: ['first_win'],
      record: { games: 6, wins: 3, streak: 0, favorite: { gameId: 'quiz', games: 5, wins: 2 } },
      corner: { who: 'soi', wall: 'rayures', seenLevel: null },
    })
    expect(corner.look.pawn.shape).toBeTruthy()
  })

  it('les mots d’un joueur bloqué, ou d’un code disparu, ne se montrent pas', async () => {
    currentUserMock.mockResolvedValue({ ...me(3), id: 'lina' })
    const author = (id: string) => ({ id, displayName: id, onlinePreferencesJson: null })
    db.cornerNote.findMany.mockResolvedValue([
      { code: 'deco', createdAt: new Date(), author: author('zoe') },
      { code: 'sante', createdAt: new Date(), author: author('medhi') },
      { code: 'supprimé', createdAt: new Date(), author: author('tom') },
    ])
    db.userBlock.findMany.mockResolvedValue([{ blockerId: 'medhi', blockedId: 'lina' }])
    const { corner } = await (await get()).json()
    expect(corner.notes.map((note: { authorId: string }) => note.authorId)).toEqual(['zoe'])
  })
})

describe('GET ?user : passer chez quelqu’un', () => {
  it('sans compte → 401, sans rien lire', async () => {
    currentUserMock.mockResolvedValue(null)
    expect((await get('?user=lina')).status).toBe(401)
    expect(db.user.findUnique).not.toHaveBeenCalled()
  })

  it('tout joueur connecté y entre, sans être de la table ni de ses amis', async () => {
    currentUserMock.mockResolvedValue(me())
    expect((await get('?user=lina')).status).toBe(200)
  })

  it('bloqué ou inconnu : la même réponse, qui n’apprend rien', async () => {
    currentUserMock.mockResolvedValue(me())
    db.userBlock.findFirst.mockResolvedValue({ id: 'b' })
    const blocked = await get('?user=lina')
    db.userBlock.findFirst.mockResolvedValue(null)
    db.user.findUnique.mockResolvedValue(null)
    const unknown = await get('?user=personne')
    expect([blocked.status, unknown.status]).toEqual([404, 404])
    expect(await blocked.json()).toEqual(await unknown.json())
  })

  it('une soixantaine de visites par minute, pas plus ; son propre coin reste ouvert', async () => {
    currentUserMock.mockResolvedValue({ ...me(), id: 'curieux' })
    for (let i = 0; i < 60; i += 1) expect((await get('?user=lina')).status).toBe(200)
    expect((await get('?user=lina')).status).toBe(429)
    expect((await get()).status).toBe(200)
  })

  it('ne dit que ce qui se voit : ni XP, ni cadeaux, ni tenues rangées, ni mots des autres', async () => {
    currentUserMock.mockResolvedValue(me())
    db.user.findUnique.mockResolvedValue(
      row({ cornerJson: JSON.stringify({ who: 'loup', looks: { soi: LOOK }, shelf: ['soi', 'videur'], wall: 'pois', seenLevel: 9 }) })
    )
    const { corner } = await (await get('?user=lina')).json()
    expect(corner).toMatchObject({ mine: false, name: 'Lina', level: 9, who: 'loup', wall: 'pois', leftNote: null })
    expect(corner.shelf.slice(0, 2)).toEqual([{ id: 'soi', look: LOOK }, expect.objectContaining({ id: 'videur' })])
    for (const secret of ['xp', 'grantedKeys', 'corner', 'notes', 'earned', 'email', 'accountCode']) expect(corner).not.toHaveProperty(secret)
    for (const [{ select }] of db.user.findUnique.mock.calls) expect(select).not.toHaveProperty('email')
  })
})

describe('PATCH : ranger son coin', () => {
  const saved = () => {
    const { data } = db.user.update.mock.calls[0][0]
    return { look: JSON.parse(data.onlinePreferencesJson), corner: JSON.parse(data.cornerJson) }
  }

  it('sans compte → 401 ; corps incomplet → 400, rien d’écrit', async () => {
    currentUserMock.mockResolvedValue(null)
    expect((await patch({ look: LOOK, corner: {} })).status).toBe(401)
    currentUserMock.mockResolvedValue(me())
    for (const body of [null, [], {}, { look: LOOK }, { corner: {} }, { look: 'x', corner: {} }]) expect((await patch(body)).status).toBe(400)
    expect(db.user.update).not.toHaveBeenCalled()
  })

  it('enregistre la tenue là où tout le site la lit, et le coin à part', async () => {
    currentUserMock.mockResolvedValue(me(5))
    const res = await patch({ look: LOOK, corner: { who: 'videur', wall: 'carreaux', shelf: ['soi'], lampOff: true } })
    expect(res.status).toBe(200)
    expect(saved().look).toEqual({ color: 'bg-gold', ...LOOK })
    expect(saved().corner).toMatchObject({ who: 'videur', wall: 'carreaux', shelf: ['soi'], lampOff: true, seenLevel: 5 })
  })

  it('rabote ce qui n’est pas débloqué, sans refuser le reste', async () => {
    currentUserMock.mockResolvedValue(me(1))
    const res = await patch({
      look: { ...LOOK, pawn: { ...LOOK.pawn, hat: 'couronne' }, specialEffect: 'toast', iconFrame: 'crown' },
      corner: { who: 'roi', wall: 'feuilles', frames: ['first_win'] },
    })
    const body = await res.json()
    expect(body.look.pawn).toMatchObject({ shape: 'boule', hat: 'none' })
    expect(body.look).toMatchObject({ specialEffect: null, iconFrame: null })
    expect(body.corner).toMatchObject({ who: 'soi', wall: 'rayures', frames: [] })
    expect(saved().corner).toEqual(body.corner)
  })
})

describe('le caractère', () => {
  const saved = () => JSON.parse(db.user.update.mock.calls[0][0].data.onlinePreferencesJson).voice

  it('jamais choisi : le coin en montre un, et la table reçoit le même', async () => {
    currentUserMock.mockResolvedValue({ ...me(3), id: 'lina' })
    const { corner } = await (await get()).json()
    expect(TEMPERS).toContain(corner.look.voice.temper)
    await patch({ look: { ...LOOK, voice: undefined }, corner: {} })
    expect(saved()).toEqual(corner.look.voice)
  })

  it('celui d’un personnage vient avec lui, quel que soit le niveau', async () => {
    currentUserMock.mockResolvedValue(me(1))
    await patch({ look: { ...LOOK, voice: { temper: 'dormeur' } }, corner: { who: 'croupier' } })
    expect(saved()).toEqual({ temper: 'dormeur' })
  })

  it('trop haut, il reste celui d’avant ; ses répliques sont des codes, jamais du texte', async () => {
    currentUserMock.mockResolvedValue(me(1))
    db.user.findUnique.mockResolvedValue(row({ onlinePreferencesJson: JSON.stringify(LOOK) }))
    await patch({ look: { ...LOOK, voice: { temper: 'hurleur', lines: { perd: 'du texte libre', gagne: 'sage' } } }, corner: {} })
    expect(saved()).toEqual({ temper: 'raleur', lines: { gagne: 'sage' } })
  })
})

describe('les petits mots', () => {
  it('se laissent chez quelqu’un qu’on peut visiter', async () => {
    currentUserMock.mockResolvedValue({ ...me(), id: 'zoe' })
    expect((await post({ userId: 'lina', code: 'deco' })).status).toBe(200)
    expect(db.cornerNote.upsert.mock.calls[0][0]).toMatchObject({
      where: { ownerId_authorId: { ownerId: 'lina', authorId: 'zoe' } },
      create: { ownerId: 'lina', authorId: 'zoe', code: 'deco' },
      update: { code: 'deco' },
    })
  })

  it('les réactions de la table et les anciens mots passent tous', async () => {
    currentUserMock.mockResolvedValue({ ...me(), id: 'zoe' })
    for (const code of [...REACTIONS, 'deco', 'verre']) expect((await post({ userId: 'lina', code })).status, code).toBe(200)
  })

  it('jamais de texte libre, ni chez soi, ni chez un compte disparu, ni entre joueurs bloqués', async () => {
    currentUserMock.mockResolvedValue({ ...me(), id: 'zoe' })
    expect((await post({ userId: 'lina', code: 'bonjour <b>' })).status).toBe(400)
    expect((await post({ userId: 'zoe', code: 'deco' })).status).toBe(404)
    db.user.findUnique.mockResolvedValue(null)
    expect((await post({ userId: 'parti', code: 'deco' })).status).toBe(404)
    db.user.findUnique.mockResolvedValue(row())
    db.userBlock.findFirst.mockResolvedValue({ id: 'b' })
    expect((await post({ userId: 'lina', code: 'deco' })).status).toBe(404)
    expect(db.cornerNote.upsert).not.toHaveBeenCalled()
  })

  it('on ne range que ceux de son propre comptoir', async () => {
    currentUserMock.mockResolvedValue({ ...me(), id: 'lina' })
    const res = await DELETE(new Request('http://localhost/x', { method: 'DELETE' }), { params: Promise.resolve({ authorId: 'zoe' }) })
    expect(res.status).toBe(200)
    expect(db.cornerNote.deleteMany).toHaveBeenCalledWith({ where: { ownerId: 'lina', authorId: 'zoe' } })
  })
})
