import { prisma } from '@/lib/prisma'
import { ACHIEVEMENT_TYPES, type AchievementType } from '@/lib/online/achievements'
import { levelForXp } from '@/lib/online/cosmetics'
import { loadGrantedKeys } from '@/lib/online/progression-server'
import { buildMyGameStats } from '@/lib/online/rankings'
import { streakThisWeek } from '@/lib/online/streak'
import { parseOnlinePreferences } from '@/lib/online-preferences'
import { isBlockedBetween, listBlockedCounterpartIds } from '@/lib/moderation/blocks'
import { accountPawn } from '@/lib/pawns/players'
import { defaultPawnLook } from '@/lib/pawns/look'
import { withVoice, type CornerLook } from './characters'
import { cornerLookOf, framesOf, isRetouched, lookOf, parseCorner, shelfOf } from './corner'
import { NOTES_PER_CORNER, NOTE_TTL_MS, isNoteCode, type NoteCode } from './notes'
import { togetherOf, type CornerNoteView, type CornerRecord, type OwnCornerView, type VisitCornerView } from './view'

/** Lecture des coins et des petits mots, côté serveur. */

const OWNER_SELECT = {
  id: true,
  displayName: true,
  onlinePreferencesJson: true,
  cornerJson: true,
  onlineXp: true,
  role: true,
  streakCount: true,
  streakLastDay: true,
} as const

type OwnerRow = {
  id: string
  displayName: string
  onlinePreferencesJson: string | null
  cornerJson: string | null
  onlineXp: number
  role: string
  streakCount: number
  streakLastDay: string | null
}

/** Assez pour des années de parties entre deux joueurs, sans lire une table sans fin. */
const SHARED_ROWS_MAX = 3000

/** Ce que porte un compte ; sans pion choisi, celui que les tables lui tirent de son nom. `who` : le personnage à son comptoir. */
export function wornLook(account: { id: string; displayName: string; onlinePreferencesJson: string | null }, who?: string): CornerLook {
  const preferences = parseOnlinePreferences(account.onlinePreferencesJson)
  return withVoice(cornerLookOf(preferences, accountPawn(preferences) ?? defaultPawnLook(account.displayName)), account.id, who)
}

export async function listEarned(userId: string): Promise<AchievementType[]> {
  const rows = await prisma.achievement.findMany({
    where: { userId },
    orderBy: { unlockedAt: 'desc' },
    select: { type: true },
  })
  return rows.map((row) => row.type).filter((type): type is AchievementType => (ACHIEVEMENT_TYPES as readonly string[]).includes(type))
}

async function recordOf(owner: OwnerRow): Promise<CornerRecord> {
  const stats = await buildMyGameStats(prisma, owner.id)
  const favorite = stats[0]
  return {
    games: stats.reduce((sum, line) => sum + line.games, 0),
    wins: stats.reduce((sum, line) => sum + line.wins, 0),
    streak: streakThisWeek({ streakCount: owner.streakCount, streakLastDay: owner.streakLastDay }),
    favorite: favorite ? { gameId: favorite.gameId, games: favorite.games, wins: favorite.wins } : null,
  }
}

/** Les mots posés sur un comptoir, le dernier d'abord, sans ceux d'un joueur bloqué (dans un sens ou l'autre). */
async function listNotes(ownerId: string): Promise<CornerNoteView[]> {
  const [rows, blocked] = await Promise.all([
    prisma.cornerNote.findMany({
      where: { ownerId, createdAt: { gte: new Date(Date.now() - NOTE_TTL_MS) } },
      orderBy: { createdAt: 'desc' },
      take: NOTES_PER_CORNER,
      select: { code: true, createdAt: true, author: { select: { id: true, displayName: true, onlinePreferencesJson: true } } },
    }),
    listBlockedCounterpartIds(ownerId),
  ])
  const notes: CornerNoteView[] = []
  for (const { code, createdAt, author } of rows) {
    if (!isNoteCode(code) || blocked.has(author.id)) continue
    notes.push({ authorId: author.id, name: author.displayName, look: wornLook(author), code, at: createdAt.toISOString() })
  }
  return notes
}

export async function readOwnCorner(userId: string): Promise<OwnCornerView | null> {
  const owner = await prisma.user.findUnique({ where: { id: userId }, select: OWNER_SELECT })
  if (!owner) return null
  const [earned, record, notes, grantedKeys] = await Promise.all([
    listEarned(userId),
    recordOf(owner),
    listNotes(userId),
    loadGrantedKeys(userId),
  ])
  const corner = parseCorner(owner.cornerJson)
  const looks = Object.fromEntries(Object.entries(corner.looks).map(([id, look]) => [id, withVoice(look, userId, id)]))
  return {
    mine: true,
    userId,
    name: owner.displayName,
    role: owner.role,
    xp: owner.onlineXp,
    grantedKeys: [...grantedKeys],
    look: wornLook(owner, corner.who),
    corner: { ...corner, looks },
    earned,
    record,
    notes,
  }
}

/**
 * Peut-on passer voir quelqu'un ? À la même table, entre amis, ou en réponse à
 * un mot qu'il a laissé chez soi ; jamais si l'un a bloqué l'autre.
 */
export async function canVisit(visitorId: string, ownerId: string): Promise<boolean> {
  if (visitorId === ownerId) return false
  if (await isBlockedBetween(visitorId, ownerId)) return false

  const table = await prisma.onlineRoomMember.findFirst({
    where: { userId: visitorId, room: { members: { some: { userId: ownerId } } } },
    select: { id: true },
  })
  if (table) return true

  const friendship = await prisma.friendship.findFirst({
    where: {
      status: 'accepted',
      OR: [
        { requesterId: visitorId, addresseeId: ownerId },
        { requesterId: ownerId, addresseeId: visitorId },
      ],
    },
    select: { id: true },
  })
  if (friendship) return true

  const note = await prisma.cornerNote.findUnique({
    where: { ownerId_authorId: { ownerId: visitorId, authorId: ownerId } },
    select: { id: true },
  })
  return note !== null
}

/** Le coin d'un autre, tel qu'on le voit en passant. `canVisit` est l'affaire de l'appelant. */
export async function readCornerFor(visitorId: string, ownerId: string): Promise<VisitCornerView | null> {
  const owner = await prisma.user.findUnique({ where: { id: ownerId }, select: OWNER_SELECT })
  if (!owner) return null
  const [earned, record, shared, left] = await Promise.all([
    listEarned(ownerId),
    recordOf(owner),
    prisma.onlineMatchResult.findMany({
      where: { userId: { in: [visitorId, ownerId] } },
      orderBy: { finishedAt: 'desc' },
      take: SHARED_ROWS_MAX,
      select: { roomId: true, gameId: true, userId: true, outcome: true, finishedAt: true },
    }),
    prisma.cornerNote.findUnique({
      where: { ownerId_authorId: { ownerId, authorId: visitorId } },
      select: { code: true, createdAt: true },
    }),
  ])

  const corner = parseCorner(owner.cornerJson)
  const look = wornLook(owner, corner.who)
  const ctx = { xp: owner.onlineXp, role: owner.role }
  const fresh = left && left.createdAt.getTime() >= Date.now() - NOTE_TTL_MS && isNoteCode(left.code)
  return {
    mine: false,
    userId: owner.id,
    name: owner.displayName,
    role: owner.role,
    level: levelForXp(owner.onlineXp),
    look,
    who: corner.who,
    retouched: isRetouched(corner, corner.who, look),
    wall: corner.wall,
    lampOff: corner.lampOff,
    shelf: shelfOf(corner, ctx).map((id) => ({ id, look: withVoice(lookOf(corner, id, look), owner.id, id) })),
    frames: framesOf(corner, earned),
    record,
    together: togetherOf(shared, visitorId, ownerId),
    leftNote: fresh ? (left.code as NoteCode) : null,
  }
}

/** Pose un mot sur le comptoir de quelqu'un : le dernier remplace le précédent, et les plus vieux s'en vont. */
export async function leaveNote(authorId: string, ownerId: string, code: NoteCode): Promise<void> {
  const now = new Date()
  await prisma.cornerNote.upsert({
    where: { ownerId_authorId: { ownerId, authorId } },
    create: { ownerId, authorId, code, createdAt: now },
    update: { code, createdAt: now },
  })
  const surplus = await prisma.cornerNote.findMany({
    where: { ownerId },
    orderBy: { createdAt: 'desc' },
    skip: NOTES_PER_CORNER,
    select: { id: true },
  })
  if (surplus.length > 0) await prisma.cornerNote.deleteMany({ where: { id: { in: surplus.map((note) => note.id) } } })
}
