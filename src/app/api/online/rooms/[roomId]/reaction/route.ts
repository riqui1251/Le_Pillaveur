import { NextResponse } from 'next/server'
import { apiError, readApiJson, withApiRoute } from '@/lib/api-route'
import { getCurrentUser } from '@/lib/auth-server'
import { isReaction } from '@/lib/corner/reactions'
import { publishReaction } from '@/lib/online/room-bus'
import { prisma } from '@/lib/prisma'
import { checkRateLimit, userRateLimitKey } from '@/lib/rate-limit'

type Params = { params: Promise<{ roomId: string }> }

/** L'écran en envoie une toutes les 700 ms au plus (src/hooks/table-reactions.ts) : ce plafond n'arrête qu'un script. */
const REACTION_LIMIT = 90
const REACTION_WINDOW_MS = 60_000

/** « Santé ! » à toute la table : relayé par le flux de la salle, jamais enregistré. */
export const POST = withApiRoute('online/rooms/[roomId]/reaction POST', async (request: Request, { params }: Params) => {
  const user = await getCurrentUser()
  if (!user) return apiError('auth_required', 401)

  const rate = checkRateLimit(userRateLimitKey('room-reaction', user.id), REACTION_LIMIT, REACTION_WINDOW_MS)
  if (!rate.ok) return apiError('rate_limited', 429, { retryAfterSec: rate.retryAfterSec })

  const parsed = await readApiJson<{ code?: unknown } | null>(request, 1024)
  if (!parsed.ok) return parsed.response
  const code = parsed.body?.code
  if (!isReaction(code)) return apiError('invalid_action', 400)

  const { roomId } = await params
  const member = await prisma.onlineRoomMember.findUnique({
    where: { roomId_userId: { roomId, userId: user.id } },
    select: { id: true },
  })
  if (!member) return apiError('forbidden', 403)

  publishReaction(roomId, { from: user.id, code })
  return NextResponse.json({ ok: true })
})
