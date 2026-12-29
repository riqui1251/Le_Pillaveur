"use client"

import { useCallback, useMemo } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { playerIconLabel } from '@/components/icons/PlayerIcons'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { SELF } from '@/lib/corner/characters'
import { isMoment, isPawnSection, type CornerSection } from '@/lib/corner/choices'
import { isReaction } from '@/lib/corner/reactions'
import type { NoteCode } from '@/lib/corner/notes'
import { MOMENTS, type Voice } from '@/lib/corner/temperaments'
import { ICON_SERIES } from '@/lib/online/cosmetics'
import { useSpeech } from './useSpeech'

const SERIES_OF = new Map(ICON_SERIES.flatMap((series) => series.icons.map((icon) => [icon, series.id] as const)))

/** Les noms, traduits, de tout ce qui se choisit dans un coin. */
export function useCornerNames() {
  const locale = useLocale()
  const t = useTranslations('corner')
  const tPawns = useTranslations('pawns')
  const tEffects = useTranslations('players.effects')
  const tFrames = useTranslations('players.frames')
  const tSeries = useTranslations('onlineCollection.seriesNames')
  const tAchievements = useTranslations('achievements.items')
  const soft = useAmbianceMode().mode === 'soft'
  const speech = useSpeech()

  const section = useCallback(
    (id: CornerSection): string => {
      if (isPawnSection(id)) return tPawns(`slots.${id}.label`)
      if (isMoment(id)) return speech.moment(id)
      return id === 'gens' ? t('tabs.gens') : t(`sections.${id}`)
    },
    [speech, t, tPawns]
  )

  const option = useCallback(
    (inSection: CornerSection, id: string | null): string => {
      if (isPawnSection(inSection)) {
        const piece = `pieces.${inSection}.${id}`
        return tPawns(soft && tPawns.has(`${piece}.nameSoft`) ? `${piece}.nameSoft` : `${piece}.name`)
      }
      if (isMoment(inSection)) return t(`tempers.${id}`)
      switch (inSection) {
        case 'gens':
          return t(`people.${id ?? SELF}`)
        case 'mur':
          return t(`walls.${id}`)
        case 'succes':
          return tAchievements(`${id}.title`)
        case 'enseigne':
          return tEffects(id ?? 'classic')
        case 'bord':
          return tFrames(id ?? 'none')
        // Le nom de chaque icône n'existe qu'en français ; ailleurs, sa série.
        case 'icone':
          return (locale === 'fr' && id && playerIconLabel(id)) || tSeries(SERIES_OF.get(id ?? '') ?? 'apero')
      }
    },
    [locale, soft, t, tAchievements, tEffects, tFrames, tPawns, tSeries]
  )

  return useMemo(
    () => ({
      section,
      option,
      /** « Le Loup », pour une phrase ; `option` rend « Loup », pour une étiquette. */
      person: (id: string) => t(`peopleThe.${id}`),
      /** Ce que dit ce caractère à ce moment-là. */
      line: speech.line,
      lines: (voice: Voice) => MOMENTS.map((moment) => ({ moment, name: speech.moment(moment), text: speech.line(voice, moment) })),
      note: (code: NoteCode) => (isReaction(code) ? speech.reaction(code) : t(`notes.${code}`)),
      howTo: (id: string) => t('howTo', { title: tAchievements(`${id}.title`), how: tAchievements(`${id}.description`) }),
    }),
    [option, section, speech, t, tAchievements]
  )
}
