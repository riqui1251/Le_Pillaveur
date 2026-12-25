import { NextResponse } from 'next/server'
import { withApiRoute } from '@/lib/api-route'
import { getCurrentUser } from '@/lib/auth-server'
import { prisma } from '@/lib/prisma'
import { readRafaleBoard } from '@/lib/rafale/leaderboard-server'

export const dynamic = 'force-dynamic'

/**
 * Classement de La Rafale : la série de la semaine, ou le record de chacun (`?period=all`).
 * Ouvert aux visiteurs, sans pseudo. `private, no-store` : la réponse dépend du cookie.
 */
export const GET = withApiRoute('rafale/leaderboard GET', async (request: Request) => {
  const user = await getCurrentUser()
  const period = new URL(request.url).searchParams.get('period') === 'all' ? 'all' : 'week'
  const board = await readRafaleBoard(prisma, { period, viewerId: user?.id ?? null, now: Date.now() })
  return NextResponse.json(board, { headers: { 'Cache-Control': 'private, no-store' } })
})
