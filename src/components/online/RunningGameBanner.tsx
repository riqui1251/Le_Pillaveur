"use client"

import dynamic from 'next/dynamic'
import { onDemandPiece } from '@/components/layout/on-demand'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { usePathname } from '@/i18n/navigation'

/** Monté sur toutes les pages, affiché sur presque aucune : le reste se télécharge au besoin. */
const RunningGameCard = onDemandPiece(() =>
  dynamic(() => import('./RunningGameCard').then((m) => m.RunningGameCard), { ssr: false })
)

/**
 * Assis à une table qui joue, mais ailleurs sur le site : page rouverte par
 * l'accueil après une coupure, détour par le classement… Les autres l'attendent,
 * et rien d'autre ici ne lui dirait par où revenir. Les pages de jeu ont leur
 * propre renvoi vers la table (GameOnlineLobby), la TV n'a personne à ramener.
 */
export function RunningGameBanner() {
  const { room } = useOnlineRoom()
  const pathname = usePathname()
  if (room?.status !== 'playing' || !room.gameId || /^\/(games|tv)(\/|$)/.test(pathname)) return null
  return <RunningGameCard gameId={room.gameId} stateJson={room.gameStateJson} />
}
