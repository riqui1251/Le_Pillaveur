"use client"

import { DifficultyBadge } from '@/components/game/DifficultyBadge'
import { DrinkLevelBadge } from '@/components/game/DrinkLevelBadge'
import { GameBanner } from '@/components/game/GameBanner'
import { useGameDifficulty, useGameDrinkLevel } from '@/hooks/useGameCatalog'
import { useLocalizedGame } from '@/lib/games-i18n'

/**
 * La tête d'une page de jeu : son affiche, ses jauges et son accroche. La même
 * en vitrine, pendant le chargement et avant la partie : rien ne saute de l'une
 * à l'autre.
 */
export function GameHeading({
  gameId,
  description,
  drinks = true,
}: {
  gameId: string
  /** À la place de l'accroche du catalogue. */
  description?: string
  drinks?: boolean
}) {
  // Titre et accroche du catalogue, adoucis en mode Soft : le joueur retrouve
  // ce qu'il vient de lire sur l'affiche.
  const game = useLocalizedGame(gameId)
  const difficultyOf = useGameDifficulty()
  const drinkLevelOf = useGameDrinkLevel()
  return (
    <header>
      <GameBanner gameId={gameId} title={game?.title ?? gameId} />
      {game && (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <DifficultyBadge level={difficultyOf(game.id)} />
          {drinks && <DrinkLevelBadge level={drinkLevelOf(game.id)} />}
        </p>
      )}
      <p className="mt-2.5 text-pretty text-base font-medium leading-[1.38]">{description ?? game?.description}</p>
    </header>
  )
}
