import { getCurrentUser } from '@/lib/auth-server'
import { subscribeLobbiesChanged } from '@/lib/online/lobbies-cache'
import { sseEvent, sseResponse } from '@/lib/online/sse'
import { acquireStream, STREAM_RETRY_AFTER_SEC } from '@/lib/online/stream-registry'
import { rateLimitResponse } from '@/lib/rate-limit'
import { STREAM_HEARTBEAT_MS } from '@/hooks/online-room-polling'

export const dynamic = 'force-dynamic'

/**
 * Flux SSE des tables ouvertes : un événement `changed` sans contenu dès qu'une
 * table s'ouvre, se remplit, part en jeu ou se ferme. L'écran relit alors
 * GET /api/online/lobbies. Même contrat que le flux d'une salle : `ready` à
 * l'ouverture, puis un `ping` régulier que le client surveille.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return new Response('Unauthorized', { status: 401 })

  const release = acquireStream(user.id)
  if (!release) return rateLimitResponse(STREAM_RETRY_AFTER_SEC)

  return sseResponse(request, ({ write, onClose }) => {
    onClose(release)
    write(sseEvent('ready'))
    onClose(subscribeLobbiesChanged(() => write(sseEvent('changed'))))
    const heartbeat = setInterval(() => write(sseEvent('ping')), STREAM_HEARTBEAT_MS)
    onClose(() => clearInterval(heartbeat))
  })
}
