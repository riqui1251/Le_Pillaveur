"use client"

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { RankingPage } from '@/components/ranking/RankingPage'
import { Button } from '@/components/ui/button'
import { DrinkStatsSections } from './DrinkStatsSections'

/**
 * « Quel jeu fait le plus boire ? » — d'abord tout le site (compteurs anonymes
 * lus sur le serveur), puis « Chez vous » : calculé sur ce téléphone, rien
 * de cette partie ne part au serveur.
 */
export function SoireeStatsView() {
  const t = useTranslations('soiree.stats')

  return (
    <RankingPage title={t('title')}>
      <DrinkStatsSections />
      <Button variant="primary" size="gameLg" className="mt-8 w-full" asChild>
        <Link href="/">{t('cta')}</Link>
      </Button>
    </RankingPage>
  )
}
