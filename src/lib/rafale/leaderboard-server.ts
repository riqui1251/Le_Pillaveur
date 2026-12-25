import type { Prisma, PrismaClient } from '@prisma/client'
import { parseOnlinePreferences } from '@/lib/online-preferences'
import { defaultPawnLook } from '@/lib/pawns/look'
import { accountPawn } from '@/lib/pawns/players'
import { RAFALE_BOARD_TOP, type RafaleBoard, type RafaleBoardPeriod, type RafaleBoardRow } from './leaderboard'
import { rafaleWeekAt } from './week'

/**
 * Classement en ligne de La Rafale : une ligne par compte et par semaine (`RafaleScore`), son
 * meilleur score. À égalité, le premier à l'avoir atteint passe devant.
 */

/** Un compte suspendu disparaît du classement le temps de sa suspension, et y revient ensuite. */
function activeAccount(now: Date): Prisma.UserWhereInput {
  return { OR: [{ banType: null }, { banType: 'temporary', OR: [{ bannedUntil: null }, { bannedUntil: { lte: now } }] }] }
}

/**
 * Garde le meilleur score du compte pour la semaine. L'écriture est conditionnelle : deux envois
 * simultanés ne peuvent pas remplacer un meilleur score par un moins bon.
 */
export async function recordRafaleScore(
  client: PrismaClient,
  args: { userId: string; week: string; points: number; at: Date }
): Promise<{ best: number; improved: boolean }> {
  const { userId, week, points, at } = args
  const raise = () =>
    client.rafaleScore.updateMany({ where: { userId, week, points: { lt: points } }, data: { points, achievedAt: at } })
  const current = () => client.rafaleScore.findUnique({ where: { userId_week: { userId, week } }, select: { points: true } })

  if ((await raise()).count > 0) return { best: points, improved: true }
  const existing = await current()
  if (existing) return { best: existing.points, improved: false }
  try {
    await client.rafaleScore.create({ data: { userId, week, points, achievedAt: at } })
    return { best: points, improved: true }
  } catch (error) {
    // Un autre envoi du même compte vient de créer la ligne : on repasse par la mise à jour.
    if ((error as { code?: unknown } | null)?.code !== 'P2002') throw error
    if ((await raise()).count > 0) return { best: points, improved: true }
    return { best: (await current())?.points ?? points, improved: false }
  }
}

/** Les dix premiers et la ligne du lecteur. Sans session, les rangs et les points seulement. */
export async function readRafaleBoard(
  client: PrismaClient,
  args: { period: RafaleBoardPeriod; viewerId: string | null; now: number }
): Promise<RafaleBoard> {
  const { period, viewerId, now } = args
  const week = rafaleWeekAt(now)
  const scores = await client.rafaleScore.findMany({
    where: { ...(period === 'week' ? { week: week.key } : {}), user: activeAccount(new Date(now)) },
    orderBy: [{ points: 'desc' }, { achievedAt: 'asc' }, { id: 'asc' }],
    select: { userId: true, points: true },
  })
  // Toutes séries confondues, un compte a plusieurs lignes : la première rencontrée est son record.
  const seen = new Set<string>()
  const ranked = scores.filter(({ userId }) => !seen.has(userId) && Boolean(seen.add(userId)))

  const mine = viewerId ? ranked.findIndex((score) => score.userId === viewerId) : -1
  const shown = ranked.slice(0, RAFALE_BOARD_TOP)
  const users = viewerId
    ? await client.user.findMany({
        where: { id: { in: [...new Set([...shown.map((s) => s.userId), ...(mine >= 0 ? [viewerId] : [])])] } },
        select: { id: true, displayName: true, onlineDisplayName: true, onlinePreferencesJson: true },
      })
    : []
  const byId = new Map(users.map((user) => [user.id, user]))

  const toRow = (index: number): RafaleBoardRow => {
    const { userId, points } = ranked[index]
    const user = byId.get(userId)
    const name = user?.onlineDisplayName ?? user?.displayName ?? '—'
    return {
      position: index + 1,
      points,
      // Un pseudo en ligne n'est visible que des joueurs connectés (politique de confidentialité).
      name: viewerId ? name : null,
      // Sans pion choisi, celui que son pseudo lui donne aux tables en ligne (onlineTablePawns).
      pawn: viewerId ? (accountPawn(parseOnlinePreferences(user?.onlinePreferencesJson)) ?? defaultPawnLook(name)) : null,
      me: userId === viewerId,
    }
  }

  return {
    period,
    week: week.key,
    endsAt: week.endsAt,
    total: ranked.length,
    top: shown.map((_, i) => toRow(i)),
    me: mine >= 0 ? toRow(mine) : null,
    signedIn: viewerId !== null,
  }
}
