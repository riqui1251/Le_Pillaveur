"use client"

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { homePickHref } from '@/components/home/home-choice'
import { Button } from '@/components/ui/button'
import { RankingHeading } from '@/components/ranking/RankingRow'
import { RafaleLeaderboard } from './RafaleLeaderboard'

/** Onglet « La Rafale » de /classement : ce que c'est, le classement, et de quoi jouer. */
export function RafaleRanking() {
  const t = useTranslations('ranking.rafale')
  return (
    <section aria-labelledby="ranking-rafale" className="space-y-5 pt-6">
      <RankingHeading id="ranking-rafale" title={t('title')} lead={t('lead')} />
      <RafaleLeaderboard />
      <div className="flex justify-center pt-2">
        <Button variant="primary" size="game" asChild>
          <Link href={homePickHref('rafale')}>{t('play')}</Link>
        </Button>
      </div>
    </section>
  )
}
