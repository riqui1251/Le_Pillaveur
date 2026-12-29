import { NextResponse } from 'next/server'
import { apiError, readApiJson, withApiRoute } from '@/lib/api-route'
import { hearSeat } from '@/lib/online/reconnect-pause'

type Params = { params: Promise<{ roomId: string }> }

/** Un jeton et un mot : 1 Ko est déjà très large. */
const MAX_PRESENCE_BODY_BYTES = 1024

/**
 * Battement de présence d'une page en partie (src/hooks/table-presence.ts).
 * Sans session ni requête en base : toutes les 5 s et par joueur, seule la
 * mémoire répond.
 * Le jeton, remis par le flux authentifié de la salle, tient lieu d'identité et
 * ne donne droit qu'à ça. Inconnu (serveur redémarré) : `ok: false`, la page se
 * tait jusqu'au prochain flux.
 */
export const POST = withApiRoute('online/rooms/[roomId]/presence POST', async (request: Request, { params }: Params) => {
  const { roomId } = await params
  const parsed = await readApiJson<{ seat?: unknown; signal?: unknown } | null>(request, MAX_PRESENCE_BODY_BYTES)
  if (!parsed.ok) return parsed.response
  const { seat, signal } = parsed.body ?? {}
  if (typeof seat !== 'string' || (signal !== 'here' && signal !== 'away' && signal !== 'closing')) {
    return apiError('invalid_action', 400)
  }
  return NextResponse.json({ ok: hearSeat(roomId, seat, signal) })
})
