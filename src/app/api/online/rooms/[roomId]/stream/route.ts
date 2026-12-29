import { getCurrentUser } from '@/lib/auth-server'
import { prisma } from '@/lib/prisma'
import { subscribeReactions, subscribeRoom, subscribeRtc } from '@/lib/online/room-bus'
import { watchSeat } from '@/lib/online/reconnect-pause'
import { sseEvent, sseResponse } from '@/lib/online/sse'
import { acquireStream, STREAM_RETRY_AFTER_SEC } from '@/lib/online/stream-registry'
import { rateLimitResponse } from '@/lib/rate-limit'
import { STREAM_HEARTBEAT_MS } from '@/hooks/online-room-polling'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ roomId: string }> }

/**
 * Flux SSE des changements d'une salle. Pousse un événement `changed` à chaque
 * mutation d'état, plus un événement `ping` régulier — un VRAI événement, pas
 * un commentaire SSE : l'API EventSource ne remonte jamais un commentaire au
 * script, et le client s'en sert de chien de garde pour repérer un flux mort
 * en silence (cf. STREAM_WATCHDOG_MS, useOnlineRoom). Le client (EventSource)
 * se ré-abonne automatiquement en cas de coupure ; un polling de secours reste actif.
 */
export async function GET(request: Request, { params }: Params) {
  const user = await getCurrentUser()
  if (!user) {
    return new Response('Unauthorized', { status: 401 })
  }

  const { roomId } = await params
  const member = await prisma.onlineRoomMember.findUnique({
    where: { roomId_userId: { roomId, userId: user.id } },
    select: { id: true },
  })
  if (!member) {
    return new Response('Forbidden', { status: 403 })
  }

  // Une connexion ouverte en permanence par flux : c'est la ressource la plus
  // chère de la salle, et elle était offerte sans compteur (voir
  // stream-registry.ts pour le choix du plafond et du mode de comptage).
  const release = acquireStream(user.id)
  if (!release) {
    return rateLimitResponse(STREAM_RETRY_AFTER_SEC)
  }

  return sseResponse(request, ({ write, onClose }) => {
    onClose(release)
    // Évènement initial : le client sait qu'il est connecté, et reçoit le jeton
    // de ses battements de présence (route `presence`).
    const seat = watchSeat(roomId, user.id)
    onClose(seat.release)
    write(sseEvent('ready', { seat: seat.token }))
    onClose(subscribeRoom(roomId, (event) => write(sseEvent(event.type, event))))
    // Signalisation vocale : uniquement les messages ADRESSÉS à ce membre.
    onClose(subscribeRtc(roomId, user.id, (signal) => write(sseEvent('rtc', signal))))
    onClose(subscribeReactions(roomId, (reaction) => write(sseEvent('reaction', reaction))))
    const heartbeat = setInterval(() => write(sseEvent('ping')), STREAM_HEARTBEAT_MS)
    onClose(() => clearInterval(heartbeat))
  })
}
