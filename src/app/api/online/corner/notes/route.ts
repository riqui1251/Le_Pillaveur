import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-server'
import { apiError, readApiJson, withApiRoute } from '@/lib/api-route'
import { checkRateLimit, userRateLimitKey } from '@/lib/rate-limit'
import { isNoteCode } from '@/lib/corner/notes'
import { canVisit, leaveNote } from '@/lib/corner/server'

const NOTE_LIMIT = 30
const NOTE_WINDOW_MS = 60_000

/** Laisse un petit mot tout prêt sur le comptoir d'un joueur qu'on peut visiter. */
export const POST = withApiRoute('online/corner/notes POST', async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) return apiError('auth_required', 401)

  const rate = checkRateLimit(userRateLimitKey('corner-note', user.id), NOTE_LIMIT, NOTE_WINDOW_MS)
  if (!rate.ok) return apiError('rate_limited', 429, { retryAfterSec: rate.retryAfterSec })

  const parsed = await readApiJson<{ userId?: unknown; code?: unknown }>(request)
  if (!parsed.ok) return parsed.response
  const { userId, code } = parsed.body ?? {}
  if (typeof userId !== 'string' || !isNoteCode(code)) return apiError('invalid_json', 400)
  if (!(await canVisit(user.id, userId))) return apiError('not_found', 404)

  await leaveNote(user.id, userId, code)
  return NextResponse.json({ ok: true })
})
