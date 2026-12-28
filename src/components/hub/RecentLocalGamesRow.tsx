"use client"

import { useEffect, useId, useState } from 'react'
import { GameBadge } from '@/components/game/GameBadge'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { useLocalizedGames, type LocalizedGameMeta } from '@/lib/games-i18n'
import { readRecentLocalGames } from '@/lib/recent-local-games'
import { isGameInCatalog } from '@/lib/game-catalog'
import { gameTableHref } from '@/lib/moods/view'
import { useGameCatalog } from '@/hooks/useGameCatalog'

/**
 * « Vos derniers jeux » : les 3 derniers jeux ouverts sur CET appareil avec
 * une table. Pendant de RecentGamesRow (en ligne), même allure — carte
 * compacte icône + titre — mais sans serveur : la liste vit en localStorage
 * (src/lib/recent-local-games.ts, alimentée par useRecordRecentLocalGame
 * depuis le layout des pages de jeu). « Rejouer » mène à « Qui joue ? », la
 * table de la dernière fois déjà assise : un toucher si elle est la même.
 *
 * Ne rend RIEN tant que la liste est vide (premier passage, navigation
 * privée) — ni titre, ni place réservée.
 */
export function RecentLocalGamesRow() {
  const t = useTranslations('hub.recentLocal')
  const games = useLocalizedGames()
  const { hiddenIds } = useGameCatalog()
  const [recentIds, setRecentIds] = useState<string[]>([])
  const titleId = useId()

  // Lu après l'hydratation : le HTML du hub est le même pour tous (rendu au
  // build), la rangée n'apparaît qu'une fois le stockage de l'appareil lu.
  useEffect(() => {
    setRecentIds(readRecentLocalGames())
  }, [])

  const entries = recentIds
    .map((id) => games.find((g) => g.id === id))
    .filter((g): g is LocalizedGameMeta => Boolean(g) && isGameInCatalog(g as LocalizedGameMeta, hiddenIds))

  if (entries.length === 0) return null

  return (
    // Le titre de la rangée est lu au lecteur d'écran seulement : chaque
    // puce dit déjà « Rejouer », et sa ligne de 24 px repoussait la grille.
    <section aria-labelledby={titleId} className="mb-3">
      <h2 id={titleId} className="sr-only">
        {t('title')}
      </h2>
      <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {entries.map((game) => (
          <Link
            key={game.id}
            href={gameTableHref(game.id)}
            prefetch={false}
            className="flex min-h-[56px] shrink-0 items-center gap-2.5 rounded-2xl border-[2.5px] border-line bg-sheet py-1.5 pl-1.5 pr-4 text-left touch-manipulation transition-colors hover:bg-gold/40"
          >
            <GameBadge gameId={game.id} size="sm" />
            <span className="min-w-0">
              <span className="block max-w-[9rem] truncate font-poster text-[22px] leading-[1.05]">
                {game.title}
              </span>
              <span className="block text-[15px] font-bold leading-tight text-pop">{t('replay')}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
