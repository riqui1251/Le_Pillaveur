import { prisma } from '@/lib/prisma'
import type { RoomWithMembers } from '@/lib/online-room-launch'
import { parseRoomSettings } from '@/lib/online-game-state'
import { buildRafaleOnlineState, serializeRafaleOnlineState } from './server-adapter'

/**
 * Lance (ou relance) une Rafale en ligne : huit manches tirées d'une graine
 * neuve, les mêmes pour toute la table. Aucun rapport avec la série de la
 * semaine, qui se joue seule en local et a son propre classement.
 */
export async function launchRafaleRoom(roomId: string, room: RoomWithMembers) {
  const settings = parseRoomSettings(room.settingsJson)
  const state = buildRafaleOnlineState(room.members, { botsCount: settings.botsCount ?? 0 })
  await prisma.onlineRoom.update({
    where: { id: roomId },
    data: {
      status: 'playing',
      gameStateJson: serializeRafaleOnlineState(state),
      stateVersion: 1,
      currentTurnUserId: null,
    },
  })
}
