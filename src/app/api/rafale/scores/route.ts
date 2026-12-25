import { NextResponse } from 'next/server'
import { apiError, readApiJson, withApiRoute } from '@/lib/api-route'
import { getCurrentUser } from '@/lib/auth-server'
import { prisma } from '@/lib/prisma'
import type { RafaleScoreResponse } from '@/lib/rafale/leaderboard'
import { readRafaleBoard, recordRafaleScore } from '@/lib/rafale/leaderboard-server'
import { soloPlans } from '@/lib/rafale/rounds'
import { claimRun, openRun } from '@/lib/rafale/run-server'
import { minimumSoloMs, parseRafaleMeasures, soloTotal } from '@/lib/rafale/solo'
import { checkRateLimit, rateLimitResponse, userRateLimitKey } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

const SCORE_WINDOW_MS = 60 * 60 * 1000
/** Une série dure plus d'une minute : soixante envois par heure laissent de la marge au plus acharné. */
const SCORE_LIMIT = 60
/** Écart toléré entre l'horloge du téléphone et celle du serveur sur la durée d'une série. */
const CLOCK_SLACK_MS = 500

/**
 * Fin d'une série solo : le téléphone rend ses mesures, le serveur refait le calcul depuis la
 * graine qu'il avait donnée et garde le meilleur score de la semaine.
 */
export const POST = withApiRoute('rafale/scores POST', async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) return apiError('auth_required', 401)
  const rate = checkRateLimit(userRateLimitKey('rafale-score', user.id), SCORE_LIMIT, SCORE_WINDOW_MS)
  if (!rate.ok) return rateLimitResponse(rate.retryAfterSec)

  const parsed = await readApiJson<{ token?: unknown; rounds?: unknown }>(request)
  if (!parsed.ok) return parsed.response

  const now = Date.now()
  const run = openRun(parsed.body?.token, now)
  if (!run) return apiError('rafale_run_invalid', 409)
  const plans = soloPlans(run.week, run.seed)
  const measures = parseRafaleMeasures(plans, parsed.body.rounds)
  if (!measures || now - run.startedAt < minimumSoloMs(plans, measures) - CLOCK_SLACK_MS) return apiError('rafale_run_invalid', 409)
  if (claimRun(run, user.id, now) === 'taken') return apiError('rafale_run_invalid', 409)

  const points = soloTotal(plans, measures)
  const { best, improved } = await recordRafaleScore(prisma, { userId: user.id, week: run.week, points, at: new Date(now) })
  const body: RafaleScoreResponse = {
    points,
    best,
    improved,
    board: await readRafaleBoard(prisma, { period: 'week', viewerId: user.id, now }),
  }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'private, no-store' } })
})
