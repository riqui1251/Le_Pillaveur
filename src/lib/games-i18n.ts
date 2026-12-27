'use client'

import { useTranslations } from 'next-intl'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { GAMES, type GameMeta } from '@/lib/games'

export type LocalizedGameMeta = GameMeta & {
  title: string
  description: string
  /** L'accroche de son affiche : quelques mots (la description en fait une phrase). */
  hook: string
}

export function useLocalizedGames(): LocalizedGameMeta[] {
  const t = useTranslations('games.catalog')
  // Le mode d'ambiance, pas le mode de jeu : une table locale qui joue sans
  // alcool doit lire les mêmes titres adoucis qu'une table en ligne, avec ou
  // sans compte (useAmbianceMode retombe sur le réglage de l'appareil).
  const { mode } = useAmbianceMode()
  const isSoft = mode === 'soft'

  return GAMES.map((game) => {
    const softTitleKey = `${game.id}.softTitle`
    const softDescriptionKey = `${game.id}.softDescription`
    const hookKey = `${game.id}.hook`
    const softHookKey = `${game.id}.softHook`
    const description = isSoft && t.has(softDescriptionKey) ? t(softDescriptionKey) : t(`${game.id}.description`)
    return {
      ...game,
      title: isSoft && t.has(softTitleKey) ? t(softTitleKey) : t(`${game.id}.title`),
      description,
      hook: isSoft && t.has(softHookKey) ? t(softHookKey) : t.has(hookKey) ? t(hookKey) : description,
    }
  })
}

export function useLocalizedGame(id: string): LocalizedGameMeta | undefined {
  const games = useLocalizedGames()
  return games.find((g) => g.id === id)
}
