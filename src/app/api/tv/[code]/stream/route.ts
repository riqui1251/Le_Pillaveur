import { prisma } from '@/lib/prisma'
import { subscribeRoom, subscribeCastFrame } from '@/lib/online/room-bus'
import { sseEvent, sseResponse } from '@/lib/online/sse'
import { checkRateLimit, rateLimitKey, rateLimitResponse } from '@/lib/rate-limit'

/**
 * Flux SSE des changements d'une salle pour l'écran TV — PUBLIC, indexé par CODE
 * (pas de check membre). Pousse un événement à chaque mutation d'état + un
 * keep-alive régulier. PAS d'abonnement RTC : la TV n'est qu'un afficheur.
 */
export const dynamic = 'force-dynamic'

const HEARTBEAT_MS = 25_000

/**
 * Chaque connexion mobilise une requête ouverte en permanence : c'est la
 * ressource la plus chère de l'écran TV, et elle était offerte sans compteur.
 * Le plafond reste large parce qu'un EventSource se reconnecte tout seul
 * toutes les ~3 s en cas de coupure (Wi-Fi capricieux de salon) : trop serré,
 * on transformerait une micro-coupure en écran mort.
 */
const RATE_LIMIT = 60
const RATE_WINDOW_MS = 60_000

type Params = { params: Promise<{ code: string }> }

export async function GET(request: Request, { params }: Params) {
  const { code } = await params
  const normalized = code.trim().toUpperCase()
  if (!/^[A-Z0-9]{6}$/.test(normalized)) {
    return new Response('Not found', { status: 404 })
  }

  const limit = checkRateLimit(rateLimitKey(request, 'tv-stream'), RATE_LIMIT, RATE_WINDOW_MS)
  if (!limit.ok) {
    return rateLimitResponse(limit.retryAfterSec)
  }

  const room = await prisma.onlineRoom.findUnique({
    where: { code: normalized },
    select: { id: true },
  })
  if (!room) {
    return new Response('Not found', { status: 404 })
  }

  return sseResponse(request, ({ write, onClose }) => {
    write(sseEvent('ready'))
    onClose(subscribeRoom(room.id, (event) => write(sseEvent(event.type, event))))
    // Trames de bille (cast d'un jeu local) : relayées telles quelles.
    onClose(subscribeCastFrame(room.id, (frame) => write(sseEvent('castframe', frame))))
    const heartbeat = setInterval(() => write(`: ping ${Date.now()}\n\n`), HEARTBEAT_MS)
    onClose(() => clearInterval(heartbeat))
  })
}
