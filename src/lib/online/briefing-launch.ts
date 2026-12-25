import { prisma } from '@/lib/prisma'
import { launchOnlineRoom, resetRoomToWaitingLobby } from '@/lib/online-room-launch'
import { publishRoomChanged } from '@/lib/online/room-bus'
import { armRoomTicker } from '@/lib/online/room-ticker'
import { getGameAdapter } from '@/lib/online/game-adapters'
import { BRIEFING_TIMEOUT_MS, parseBriefing } from '@/lib/online/briefing'
import { launchRosterRefusal } from '@/lib/online/launch-roster'

/**
 * Parti PENDANT le lancement : sa sortie n'a trouvé aucun état de partie où le
 * marquer « parti ». Il resterait assis sans jamais jouer ni être remplacé, et
 * la table l'attendrait à chaque tour — le cas de deux amis qui s'en vont
 * ensemble, dont le dernier lecteur.
 */
async function markLeftDuringLaunch(roomId: string, launchedIds: string[]): Promise<void> {
  const room = await prisma.onlineRoom.findUnique({
    where: { id: roomId },
    select: {
      gameId: true,
      gameStateJson: true,
      stateVersion: true,
      members: { select: { userId: true } },
    },
  })
  if (!room) return
  const leftIds = launchedIds.filter((userId) => !room.members.some((m) => m.userId === userId))
  const adapter = getGameAdapter(room.gameId)
  let state = adapter?.parse(room.gameStateJson)
  if (leftIds.length === 0 || !adapter || !state) return
  for (const userId of leftIds) state = adapter.markLeft(state, userId, Date.now()) ?? state
  await prisma.onlineRoom.updateMany({
    where: { id: roomId, stateVersion: room.stateVersion },
    data: {
      gameStateJson: adapter.serialize(state),
      stateVersion: room.stateVersion + 1,
      currentTurnUserId: adapter.isFinished(state) ? null : adapter.currentActorId(state),
    },
  })
  await armRoomTicker(roomId)
}

/**
 * Clôt le tuto s'il est fini : la partie démarre quand TOUS les joueurs encore
 * à table ont validé, ou à l'échéance (`timeoutTick`). À appeler après chaque
 * écriture qui peut le finir : un « J'ai compris » (/briefing-ack), mais aussi
 * un DÉPART (DELETE /rooms/[roomId], leaveOtherRooms) — le dernier à lire parti,
 * plus personne ne validera, et la table attendait la fin des 90 s.
 *
 * Relit la salle elle-même, APRÈS l'écriture de l'appelant : une validation et
 * un départ simultanés se croisent, et chacun, sur ce qu'il avait lu avant
 * d'écrire, croirait qu'il manque encore quelqu'un. Le second à écrire voit
 * forcément les deux ; s'ils les voient tous deux, la réclamation atomique n'en
 * laisse passer qu'un.
 *
 * Rend `true` si la table a changé d'état : l'événement est alors déjà publié.
 */
export async function settleBriefing(
  roomId: string,
  { timeoutTick = false }: { timeoutTick?: boolean } = {}
): Promise<boolean> {
  const room = await prisma.onlineRoom.findUnique({
    where: { id: roomId },
    include: {
      // Le lancement ne lit du joueur que son pseudo (RoomWithMembers) : pas
      // de ligne User entière (passwordHash, e-mail…) sortie de la base pour rien.
      members: {
        include: { user: { select: { displayName: true } } },
        orderBy: { joinedAt: 'asc' },
      },
    },
  })
  const briefing = parseBriefing(room?.briefingJson)
  // Sans membres, la table est en train d'être supprimée par le dernier parti.
  if (!room || room.status !== 'briefing' || !briefing || room.members.length === 0) return false

  const allAcked = room.members.every((m) => briefing.acks.includes(m.userId))
  const timedOut = timeoutTick && Date.now() - briefing.startedAt >= BRIEFING_TIMEOUT_MS
  if (!allAcked && !timedOut) return false

  // Un départ pendant le briefing peut faire repasser la table sous les bornes
  // que /launch avait validées : le lanceur lèverait, la table revient donc au
  // lobby, qui affiche la règle.
  const memberIds = room.members.map((m) => m.userId)
  if (launchRosterRefusal(room, memberIds, { afterBriefing: true })) {
    const reset = await prisma.onlineRoom.updateMany({
      where: { id: roomId, status: 'briefing' },
      data: { status: 'waiting', briefingJson: null },
    })
    if (reset.count === 0) return false
    await resetRoomToWaitingLobby(roomId)
    publishRoomChanged(roomId, { type: 'lobby' })
    return true
  }

  // Garde atomique anti-double-lancement : seul le PREMIER passage
  // briefing → playing initialise l'état (les concurrents font no-op).
  const claimed = await prisma.onlineRoom.updateMany({
    where: { id: roomId, status: 'briefing' },
    data: { status: 'playing', briefingJson: null },
  })
  if (claimed.count === 0) return false
  try {
    await launchOnlineRoom(roomId, room)
    await markLeftDuringLaunch(roomId, memberIds)
    publishRoomChanged(roomId, { type: 'changed' })
  } catch (error) {
    console.error('settleBriefing: launchOnlineRoom failed', error)
    // Sans ce retour en arrière la salle restait « playing » sans état ni
    // version : ni action, ni retour au lobby, ni Rejouer n'aboutissaient.
    // Gardé sur la version lue : un lanceur qui a écrit son état avant de
    // lever laisse une partie jouable, qu'on ne détruit pas.
    const rolledBack = await prisma.onlineRoom.updateMany({
      where: { id: roomId, status: 'playing', stateVersion: room.stateVersion },
      data: { status: 'waiting', gameStateJson: null, stateVersion: 0, currentTurnUserId: null },
    })
    if (rolledBack.count === 1) {
      await resetRoomToWaitingLobby(roomId)
      publishRoomChanged(roomId, { type: 'lobby' })
    } else {
      publishRoomChanged(roomId, { type: 'changed' })
    }
  }
  return true
}
