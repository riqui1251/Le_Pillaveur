"use client"

import { useLocale, useTranslations } from 'next-intl'
import { hasContentIn } from '@/lib/games'
import type { HubGame, HubGames } from '@/hooks/useHubGames'

/** Ce qu'il faut savoir d'un jeu avant de le toucher, en deux ou trois mots — rien pour la plupart. */
export function useGameTags({ isUnplayable, needsOwnPhone, isBetterTogether, isFeatured }: HubGames) {
  const t = useTranslations('hub.jeux')
  const tMoods = useTranslations('hub.moods')
  const tOffline = useTranslations('offline')
  const locale = useLocale()
  return (game: HubGame): string[] =>
    [
      isUnplayable(game) && tOffline('title'),
      isFeatured(game) && `★ ${t('featuredRow')}`,
      needsOwnPhone(game) && tMoods('phoneEach'),
      isBetterTogether(game) && t('soloFit.groupBadge'),
      game.beta && t('betaBadge'),
      !hasContentIn(game, locale) && t('frOnlyHint'),
    ].filter((tag): tag is string => Boolean(tag))
}
