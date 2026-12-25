"use client"

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Button } from '@/components/ui/button'
import { RankingSectionHeader } from '@/components/soiree/SiteDrinkRanking'
import { RafaleLeaderboard } from './RafaleLeaderboard'

/** Onglet « La Rafale » de /classement : ce que c'est, le classement, et de quoi jouer. */
export function RafaleRanking() {
  const t = useTranslations('ranking.rafale')
  return (
    <section aria-labelledby="ranking-rafale" className="mt-3 space-y-4">
      <RankingSectionHeader id="ranking-rafale" title={t('title')} lead={t('lead')} />
      <RafaleLeaderboard />
      <div className="flex justify-center pt-2">
        <Button variant="primary" size="game" asChild>
          <Link href="/games/rafale?solo=1">{t('play')}</Link>
        </Button>
      </div>
    </section>
  )
}
