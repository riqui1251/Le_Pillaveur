'use client'

import { Link } from '@/i18n/navigation'
import { GameBadge } from '@/components/game/GameBadge'
import { useGameCatalog } from '@/hooks/useGameCatalog'
import { isGameListed } from '@/lib/game-catalog'

export type OfflineGameItem = { id: string; path: string; title: string }

/**
 * Jeux jouables sans réseau, sans ceux que l'équipe a cachés. La page serveur
 * rend la liste complète (rien n'est lu tant que le JS n'est pas là) ; la copie
 * du catalogue gardée sur l'appareil, lisible hors ligne, écarte ensuite les
 * jeux cachés. Les titres arrivent déjà traduits : le composant ne lit aucun message.
 */
export function OfflineGameList({ games }: { games: OfflineGameItem[] }) {
  const { hiddenIds } = useGameCatalog()

  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {games
        .filter((game) => isGameListed({ id: game.id, hidden: false }, hiddenIds))
        .map((game) => (
          <li key={game.id}>
            <Link
              href={game.path}
              prefetch={false}
              className="flex min-h-[64px] items-center gap-2.5 rounded-2xl border-[2.5px] border-line bg-sheet p-2 transition-colors hover:bg-gold/40 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <GameBadge gameId={game.id} size="sm" />
              <span className="min-w-0 text-balance font-poster text-[21px] leading-[0.95]">{game.title}</span>
            </Link>
          </li>
        ))}
    </ul>
  )
}
