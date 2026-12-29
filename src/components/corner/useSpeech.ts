"use client"

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import type { Reaction } from '@/lib/corner/reactions'
import { speechOf, type Moment, type Temper, type Tone, type Voice } from '@/lib/corner/temperaments'

/** Ce qui se dit : des codes, écrits dans la langue de celui qui lit, et sans alcool s'il joue ainsi. */
export function useSpeech() {
  const t = useTranslations('corner')
  const soft = useAmbianceMode().mode === 'soft'
  return useMemo(() => {
    const say = (key: string) => t(soft && t.has(`${key}Soft`) ? `${key}Soft` : key)
    return {
      moment: (moment: Moment) => say(`moments.${moment}`),
      line: (voice: Voice, moment: Moment) => say(`lines.${moment}.${speechOf(voice, moment).line}`),
      reaction: (reaction: Reaction) => say(`reactions.${reaction}`),
      answer: (temper: Temper, tone: Tone) => say(`answers.${temper}.${tone}`),
      /** Quand quelqu'un passe chez lui. */
      welcome: (temper: Temper) => say(`welcomes.${temper}`),
      /** Quand un autre vient de dire la même chose. */
      echo: (temper: Temper) => say(`echoes.${temper}`),
    }
  }, [t, soft])
}
