import { NextResponse } from 'next/server'
import { withApiRoute } from '@/lib/api-route'

export const dynamic = 'force-dynamic'

/**
 * La version en ligne. Une page restée ouverte pendant un déploiement la
 * compare à la sienne (src/lib/version-refresh.ts). Rien de secret : ce sha
 * est déjà écrit dans le code servi à tous (src/lib/client-error-report.ts).
 */
export const GET = withApiRoute('version GET', () =>
  NextResponse.json({ build: process.env.NEXT_PUBLIC_BUILD_SHA ?? null }, { headers: { 'Cache-Control': 'no-store' } })
)
