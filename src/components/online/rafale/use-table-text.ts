"use client"

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import type { RafaleText } from '@/app/[locale]/games/rafale/components/use-rafale-text'
import type { RafaleAnswer, RafaleRevealRow } from '@/lib/rafale/online-view'

/** Au-delà, une liste de noms ne se lit plus : on compte. */
const NAMES_MAX = 3

/** Les phrases des résultats, sur les téléphones et à la télé. `soft` : ambiance « Sans alcool ». */
export function useRafaleTableText(text: RafaleText, soft: boolean) {
  const t = useTranslations('games.rafale')
  return useMemo(() => {
    const who = (names: readonly string[]) => (names.length > NAMES_MAX ? t('online.several', { count: names.length }) : text.names(names))
    return {
      meLast: t(soft ? 'online.meLast' : 'online.meDrinks'),
      /** Les derniers de la manche ; personne si la table est ex æquo, tout le monde si elle est à zéro. */
      last(rows: readonly RafaleRevealRow[], nameOf: (id: string) => string): string {
        const out = rows.filter((row) => row.drinks)
        if (out.length === 0) return t(soft ? 'online.noLast' : 'online.noDrinks')
        if (out.length === rows.length) return t(soft ? 'online.allLast' : 'online.allDrink')
        return t(soft ? 'online.last' : 'online.drinks', { names: who(out.map((row) => nameOf(row.playerId))), count: out.length })
      },
      answer(answer: RafaleAnswer): string {
        switch (answer.t) {
          case 'glasses':
            return t('verdict.counted', { count: answer.n })
          case 'limit':
            return t('online.answer.limit', { count: answer.n })
          case 'target':
            return t('online.answer.target', { time: text.time(answer.seconds * 1000) })
          case 'card':
            return t(answer.up ? 'verdict.higher' : 'verdict.lower')
        }
      },
      lead: (names: readonly string[], score: number) =>
        t('online.lead', { names: who(names), points: t('solo.points', { points: score }) }),
    }
  }, [t, text, soft])
}
