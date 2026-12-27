import { NextResponse } from 'next/server'
import { readAmbientSnapshot } from '@/lib/online/ambient-server'
import { readOnlinePlayersCount } from '@/lib/presence-count-server'

export const dynamic = 'force-dynamic'

/**
 * Nombre de joueurs en ligne affiché par la barre et la vitrine — public.
 * Les vrais joueurs actifs (presence-count-server.ts, cache de 15 s), plus
 * ceux des tables simulées quand l'équipe les a allumées (ambient-server.ts) :
 * le compteur doit dire la même chose que les parties en cours du guichet.
 */
export async function GET() {
  const now = Date.now()
  const [players, ambient] = await Promise.all([readOnlinePlayersCount(now), readAmbientSnapshot(now)])
  return NextResponse.json({ count: players + ambient.players })
}
