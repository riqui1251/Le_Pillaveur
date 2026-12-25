import { NextResponse } from 'next/server'
import { withApiRoute } from '@/lib/api-route'
import type { RafaleRun } from '@/lib/rafale/leaderboard'
import { issueRun } from '@/lib/rafale/run-server'
import { rafaleWeekAt } from '@/lib/rafale/week'
import { checkRateLimit, networkRateLimitKey, rateLimitResponse } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const START_WINDOW_MS = 60 * 60 * 1000
/** Une soirée entière derrière la même box : huit téléphones qui enchaînent les séries, abandons compris. */
const START_LIMIT = 400

/**
 * Départ d'une série solo. Ouvert aux visiteurs : on joue d'abord, on choisit un pseudo ensuite,
 * et le jeton reste valable pour le compte qui rendra la série. Rien n'est écrit en base.
 */
export const POST = withApiRoute('rafale/start POST', async (request: Request) => {
  const rate = checkRateLimit(networkRateLimitKey(request, 'rafale-start'), START_LIMIT, START_WINDOW_MS)
  if (!rate.ok) return rateLimitResponse(rate.retryAfterSec)
  const now = Date.now()
  const week = rafaleWeekAt(now)
  const body: RafaleRun = { week: week.key, endsAt: week.endsAt, ...issueRun(week.key, now) }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'private, no-store' } })
})
