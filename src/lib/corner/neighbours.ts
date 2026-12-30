import { notBanned } from '@/lib/ban-filter'
import { listBlockedCounterpartIds } from '@/lib/moderation/blocks'
import { levelForXp } from '@/lib/online/cosmetics'
import { listRecentTables } from '@/lib/online/match-history'
import { prisma } from '@/lib/prisma'
import { wornLook } from './server'
import { NEIGHBOUR_GROUPS, type Neighbour, type NeighbourGroup, type Neighbours } from './visit'

/** Au-delà, la rangée ne se parcourt plus au pouce. */
const MOST: Readonly<Record<NeighbourGroup, number>> = { table: 11, friends: 24, recent: 8, top: 8 }

/**
 * Chez qui un joueur peut passer depuis son propre coin : ceux de sa table, ses
 * amis (les derniers vus d'abord), ceux de ses dernières parties, puis les
 * comptes aux plus nombreuses victoires, pour qu'il y ait toujours quelqu'un.
 */
export async function listNeighbours(userId: string): Promise<Neighbours> {
  const [seats, friendships, tables, winners, blocked] = await Promise.all([
    prisma.onlineRoomMember.findMany({
      where: { userId: { not: userId }, room: { members: { some: { userId } } } },
      orderBy: { joinedAt: 'asc' },
      select: { userId: true },
    }),
    prisma.friendship.findMany({
      where: { status: 'accepted', OR: [{ requesterId: userId }, { addresseeId: userId }] },
      select: { requesterId: true, addresseeId: true },
    }),
    listRecentTables(userId),
    prisma.onlineMatchResult.groupBy({
      by: ['userId'],
      where: { outcome: 'win' },
      _count: { userId: true },
      orderBy: [{ _count: { userId: 'desc' } }, { userId: 'asc' }],
      // Des premiers sont souvent déjà amis, ou de la table : de quoi en garder huit autres.
      take: MOST.top * 4,
    }),
    listBlockedCounterpartIds(userId),
  ])

  const wanted: Record<NeighbourGroup, string[]> = {
    table: seats.map((seat) => seat.userId),
    friends: friendships.map((f) => (f.requesterId === userId ? f.addresseeId : f.requesterId)),
    recent: tables.flatMap((table) => table.partners.map((partner) => partner.userId)),
    top: winners.map((winner) => winner.userId),
  }
  const ids = [...new Set(NEIGHBOUR_GROUPS.flatMap((group) => wanted[group]))].filter((id) => id !== userId && !blocked.has(id))
  const accounts = await prisma.user.findMany({
    where: { id: { in: ids }, ...notBanned(new Date()) },
    select: { id: true, displayName: true, onlinePreferencesJson: true, onlineXp: true, lastSeenAt: true },
  })
  const byId = new Map(accounts.map((account) => [account.id, account]))
  const lastSeen = (id: string) => byId.get(id)?.lastSeenAt?.getTime() ?? 0
  wanted.friends.sort((a, b) => lastSeen(b) - lastSeen(a))

  const met = new Set<string>()
  const pick = (group: NeighbourGroup): Neighbour[] => {
    const people: Neighbour[] = []
    for (const id of wanted[group]) {
      const account = byId.get(id)
      if (!account || met.has(id) || people.length === MOST[group]) continue
      met.add(id)
      people.push({ userId: id, name: account.displayName, level: levelForXp(account.onlineXp), look: wornLook(account) })
    }
    return people
  }
  // Dans cet ordre : chacun reste dans le premier groupe où on le connaît.
  return { table: pick('table'), friends: pick('friends'), recent: pick('recent'), top: pick('top') }
}
