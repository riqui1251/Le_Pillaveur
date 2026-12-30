import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-server'
import { apiError, withApiRoute } from '@/lib/api-route'
import { checkRateLimit, userRateLimitKey } from '@/lib/rate-limit'
import { listNeighbours } from '@/lib/corner/neighbours'

export const dynamic = 'force-dynamic'

const LIMIT = 30
const WINDOW_MS = 60_000

/** Chez qui passer depuis son coin : la table, les amis, les dernières parties, le haut du classement. */
export const GET = withApiRoute('online/corner/neighbours GET', async () => {
  const user = await getCurrentUser()
  if (!user) return apiError('auth_required', 401)

  const rate = checkRateLimit(userRateLimitKey('corner-neighbours', user.id), LIMIT, WINDOW_MS)
  if (!rate.ok) return apiError('rate_limited', 429, { retryAfterSec: rate.retryAfterSec })

  return NextResponse.json({ neighbours: await listNeighbours(user.id) }, { headers: { 'Cache-Control': 'no-store' } })
})
