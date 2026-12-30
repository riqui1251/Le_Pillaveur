import type { Prisma } from '@prisma/client'

/** Les comptes qui ne sont pas suspendus, en filtre Prisma ; une suspension échue ne compte plus. */
export function notBanned(now: Date): Prisma.UserWhereInput {
  return { OR: [{ banType: null }, { banType: 'temporary', OR: [{ bannedUntil: null }, { bannedUntil: { lte: now } }] }] }
}
