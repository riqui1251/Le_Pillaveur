import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-server'
import { buildLobbyOverview } from '@/lib/online-room'
import { RECENT_LAUNCHES_MAX, listRecentLaunches } from '@/lib/online/game-sessions'
import { readLobbiesCached, type LobbiesResponse } from '@/lib/online/lobbies-cache'
import { readAmbientSnapshot } from '@/lib/online/ambient-server'
import { mergeLiveGames, mergeRecentLaunches } from '@/lib/online/ambient-tables'
import { onlineErrorBody } from '@/lib/online-errors'

/**
 * Ce que le guichet affiche. `lobbies` reste en tête de la réponse : c'est le
 * contrat historique du guichet, et il ne porte QUE de vraies tables — on ne
 * s'assoit jamais à une table simulée. `liveGames`/`liveGamesTotal` s'y
 * ajoutent pour montrer que le site est vivant même quand aucune table
 * n'attend de joueurs, et `recentLaunches` (10 au plus) pour qu'il le reste
 * quand plus personne ne joue à l'instant. Ces deux-là mêlent le vrai, lu en
 * base, aux tables simulées que l'équipe allume en Supervision
 * (ambient-tables.ts) : rien ne les distingue à l'écran, c'est leur objet.
 */
async function loadLobbiesResponse(): Promise<LobbiesResponse> {
  const [{ lobbies, liveGames, liveGamesTotal }, recentLaunches, ambient] = await Promise.all([
    buildLobbyOverview(),
    listRecentLaunches(),
    readAmbientSnapshot(),
  ])
  return {
    lobbies,
    ...mergeLiveGames({ liveGames, liveGamesTotal }, ambient.liveGames),
    recentLaunches: mergeRecentLaunches(recentLaunches, ambient.recentLaunches, RECENT_LAUNCHES_MAX),
  }
}

export async function GET() {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json(onlineErrorBody('auth_required'), { status: 401 })
  }

  // La réponse est la même pour tout le monde et sondée toutes les 4 s par
  // chaque visiteur du guichet (15 s depuis le lobby d'un jeu) : elle se lit
  // en cache (TTL 3 s, un seul chargement partagé), invalidé par les écritures
  // de salle — voir lobbies-cache.ts. L'authentification, elle, reste par appel.
  return NextResponse.json(await readLobbiesCached(loadLobbiesResponse))
}
