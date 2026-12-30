import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PrismaClient } from '@prisma/client'
import { readRafaleBoard, recordRafaleScore } from './leaderboard-server'

/** Classement de La Rafale : base simulée, déjà triée comme le demande la requête (points, puis date). */

const score = { findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() }
const user = { findMany: vi.fn() }
const client = { rafaleScore: score, user } as unknown as PrismaClient

const NOW = Date.parse('2026-12-23T20:00:00Z')
const account = (id: string, extra = {}) => ({
  id,
  displayName: `Compte ${id}`,
  onlineDisplayName: null,
  onlinePreferencesJson: null,
  ...extra,
})

beforeEach(() => {
  vi.resetAllMocks()
  user.findMany.mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.map((id) => account(id)))
})

describe('readRafaleBoard', () => {
  const scores = Array.from({ length: 14 }, (_, i) => ({ userId: `u${i + 1}`, points: 700 - i * 20 }))

  it('rend les dix premiers et ma ligne avec sa vraie position', async () => {
    score.findMany.mockResolvedValue(scores)
    const board = await readRafaleBoard(client, { period: 'week', viewerId: 'u13', now: NOW })
    expect(board).toMatchObject({ period: 'week', week: '2026-12-17', total: 14, signedIn: true })
    expect(board.top.map((row) => row.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(board.top[0]).toMatchObject({ name: 'Compte u1', points: 700, me: false })
    expect(board.top[0].pawn?.shape).toBeTruthy()
    expect(board.me).toMatchObject({ position: 13, points: 460, name: 'Compte u13', me: true })
  })

  it('ne lit que la semaine en cours, sans les comptes suspendus', async () => {
    score.findMany.mockResolvedValue([])
    await readRafaleBoard(client, { period: 'week', viewerId: null, now: NOW })
    const { where, orderBy } = score.findMany.mock.calls[0][0]
    expect(where.week).toBe('2026-12-17')
    expect(where.user).toEqual({
      OR: [{ banType: null }, { banType: 'temporary', OR: [{ bannedUntil: null }, { bannedUntil: { lte: new Date(NOW) } }] }],
    })
    expect(orderBy).toEqual([{ points: 'desc' }, { achievedAt: 'asc' }, { id: 'asc' }])
  })

  it('toutes séries confondues, ne garde que le record de chacun', async () => {
    score.findMany.mockResolvedValue([
      { userId: 'a', points: 720 },
      { userId: 'b', points: 700 },
      { userId: 'a', points: 690 },
      { userId: 'c', points: 500 },
      { userId: 'b', points: 400 },
    ])
    const board = await readRafaleBoard(client, { period: 'all', viewerId: 'c', now: NOW })
    expect(score.findMany.mock.calls[0][0].where).not.toHaveProperty('week')
    expect(board.top.map((row) => [row.position, row.name, row.points])).toEqual([
      [1, 'Compte a', 720],
      [2, 'Compte b', 700],
      [3, 'Compte c', 500],
    ])
    expect(board.me).toMatchObject({ position: 3, me: true })
  })

  it('ne donne aux visiteurs que des rangs et des points, sans lire un seul compte', async () => {
    score.findMany.mockResolvedValue(scores)
    const board = await readRafaleBoard(client, { period: 'week', viewerId: null, now: NOW })
    expect(user.findMany).not.toHaveBeenCalled()
    expect(board).toMatchObject({ signedIn: false, me: null, total: 14 })
    expect(board.top[0]).toEqual({ position: 1, points: 700, userId: null, name: null, pawn: null, me: false })
    expect(JSON.stringify(board)).not.toMatch(/u1\b|Compte/)
  })

  it('dit à un joueur connecté chez qui mène chaque ligne ; jamais à un visiteur', async () => {
    score.findMany.mockResolvedValue([{ userId: 'nora-id', points: 10 }])
    user.findMany.mockResolvedValue([account('nora-id', { displayName: 'Nora', onlineDisplayName: 'Nono' })])
    const board = await readRafaleBoard(client, { period: 'week', viewerId: 'moi', now: NOW })
    expect(board.top[0]).toMatchObject({ userId: 'nora-id', name: 'Nono' })
    expect(JSON.stringify(await readRafaleBoard(client, { period: 'week', viewerId: null, now: NOW }))).not.toContain('nora-id')
  })
})

describe('recordRafaleScore', () => {
  const args = { userId: 'u1', week: '2026-12-17', points: 500, at: new Date(NOW) }

  it('relève un score moins bon', async () => {
    score.updateMany.mockResolvedValue({ count: 1 })
    expect(await recordRafaleScore(client, args)).toEqual({ best: 500, improved: true })
    expect(score.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', week: '2026-12-17', points: { lt: 500 } },
      data: { points: 500, achievedAt: new Date(NOW) },
    })
    expect(score.create).not.toHaveBeenCalled()
  })

  it('garde le meilleur score déjà fait', async () => {
    score.updateMany.mockResolvedValue({ count: 0 })
    score.findUnique.mockResolvedValue({ points: 640 })
    expect(await recordRafaleScore(client, args)).toEqual({ best: 640, improved: false })
    expect(score.create).not.toHaveBeenCalled()
  })

  it('crée la ligne du premier essai', async () => {
    score.updateMany.mockResolvedValue({ count: 0 })
    score.findUnique.mockResolvedValue(null)
    score.create.mockResolvedValue({})
    expect(await recordRafaleScore(client, args)).toEqual({ best: 500, improved: true })
  })

  it('retombe sur ses pieds quand un autre envoi vient de créer la ligne', async () => {
    score.create.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }))
    score.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ points: 610 })
    score.updateMany.mockResolvedValue({ count: 0 })
    expect(await recordRafaleScore(client, args)).toEqual({ best: 610, improved: false })

    score.findUnique.mockReset().mockResolvedValue(null)
    score.updateMany.mockReset().mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 })
    expect(await recordRafaleScore(client, args)).toEqual({ best: 500, improved: true })
  })

  it('laisse remonter une vraie panne', async () => {
    score.updateMany.mockResolvedValue({ count: 0 })
    score.findUnique.mockResolvedValue(null)
    score.create.mockRejectedValue(new Error('disque plein'))
    await expect(recordRafaleScore(client, args)).rejects.toThrow('disque plein')
  })
})
