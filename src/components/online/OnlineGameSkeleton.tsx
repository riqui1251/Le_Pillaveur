"use client"

import { useTranslations } from 'next-intl'
import { GameHeading } from '@/components/game/GameHeading'
import { BackLink } from '@/components/layout/BackLink'

/**
 * Ce que montre une page de jeu tant que son morceau de code n'est pas arrivé
 * (composant en ligne, et jeu local pour 1220, Petit Buveur et Purple).
 *
 * L'en-tête est RÉEL, pas un rectangle gris : indexable, et déjà à sa place
 * quand l'écran final prend le relais. Seule la zone du dessous pulse.
 */
export function OnlineGameSkeleton({ gameId }: { gameId: string }) {
  const tCommon = useTranslations('common')
  return (
    <div className="mx-auto w-full max-w-lg px-[var(--stage-x,0px)] pb-10 pt-[var(--stage-x,0px)]">
      <BackLink href="/jeux">{tCommon('backToGames')}</BackLink>
      <div className="mt-1">
        <GameHeading gameId={gameId} />
      </div>
      {/* La place du bouton principal : le doigt sait déjà où viser. */}
      <div role="status" aria-busy="true" className="mt-6 space-y-3 motion-safe:animate-pulse">
        <div className="h-16 w-full rounded-2xl border-2 border-dashed border-line/50" />
        <p className="text-center text-[15px] font-semibold">{tCommon('loading')}</p>
      </div>
    </div>
  )
}
