"use client"

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronRight } from 'lucide-react'
import { GameBadge } from '@/components/game/GameBadge'
import { Link } from '@/i18n/navigation'
import { getGameById } from '@/lib/games'
import { isOnlineGameFinished, parseOnlineGameState } from '@/lib/online-game-state'

/** « Tu as une partie en cours ! », et le chemin pour y retourner (cf. RunningGameBanner). */
export function RunningGameCard({ gameId, stateJson }: { gameId: string; stateJson: string | null }) {
  const t = useTranslations('onlineLobby.rejoin')
  const tCatalog = useTranslations('games.catalog')
  const game = getGameById(gameId)

  // Partie finie : plus personne n'attend, l'écran de fin n'est pas une urgence.
  const running = useMemo(() => {
    const state = parseOnlineGameState(gameId, stateJson)
    return state !== null && !isOnlineGameFinished(gameId, state)
  }, [gameId, stateJson])

  if (!game || !running) return null
  return (
    <Link
      href={game.path}
      className="relative z-10 mx-auto mt-[calc(var(--fringe-h)+0.75rem)] flex w-[calc(100%-2rem)] max-w-[560px] items-center gap-3 rounded-2xl border-[2.5px] border-line bg-gold px-4 py-2.5 text-coal transition-colors hover:bg-gold-strong"
    >
      <GameBadge gameId={gameId} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-balance font-poster text-[25px] leading-none">{t('title')}</span>
        <span className="mt-0.5 block truncate text-sm font-semibold">
          {t('cta')}
          {tCatalog.has(`${gameId}.title`) && ` · ${tCatalog(`${gameId}.title`)}`}
        </span>
      </span>
      <ChevronRight aria-hidden className="h-6 w-6 shrink-0" strokeWidth={3} />
    </Link>
  )
}
