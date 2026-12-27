"use client"

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/Spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { OnlineDrinkBoards } from '@/components/online/OnlineDrinkBoards'
import { OnlineRankingBoard, type OverviewResponse } from '@/components/online/OnlineRankingBoard'
import { useGameCatalogSnapshot } from '@/hooks/useGameCatalog'
import { cn } from '@/lib/utils'

/**
 * Chargé au premier clic sur « Gorgées » : « Chez vous » tire les joueurs
 * locaux, leur synchro et l'historique des soirées, du poids pour qui ne
 * regarde que le classement en ligne.
 */
const DrinkStatsSections = dynamic(
  () => import('@/components/soiree/DrinkStatsSections').then((m) => m.DrinkStatsSections),
  { loading: () => <Spinner /> }
)

/** Au premier clic aussi : le classement de La Rafale fait venir les dessins des pions. */
const RafaleRanking = dynamic(() => import('@/components/rafale/RafaleRanking').then((m) => m.RafaleRanking), {
  loading: () => <Spinner />,
})

type RankingTab = 'online' | 'drinks' | 'rafale'

const TAB_CLASS =
  'h-full rounded-none px-1 text-[16.5px] shadow-none hover:text-pop data-[state=active]:bg-transparent data-[state=active]:text-pop ' +
  'data-[state=active]:shadow-[inset_0_-4px_0_rgb(var(--pop-rgb))]'

const PANEL_CLASS = 'mt-0 data-[state=inactive]:hidden'

/**
 * Les classements de la page : les victoires en ligne (par défaut), les
 * gorgées, le même classement que le Mode Soirée (/soiree/stats), et la série
 * solo de La Rafale — absente si l'équipe a caché ce jeu. Un onglet ouvert
 * reste monté, caché : y revenir ne recharge rien et garde période et filtre
 * du classement en ligne.
 */
export function RankingTabs({ initialOverview }: { initialOverview: OverviewResponse | null }) {
  const t = useTranslations('ranking')
  const tStats = useTranslations('soiree.stats')
  const [tab, setTab] = useState<RankingTab>('online')
  const [drinksOpened, setDrinksOpened] = useState(false)
  const [rafaleOpened, setRafaleOpened] = useState(false)
  const { state: catalog } = useGameCatalogSnapshot()
  const hasRafale = !catalog.hiddenIds.includes('rafale')

  const select = (value: string) => {
    const next: RankingTab = value === 'drinks' || value === 'rafale' ? value : 'online'
    setTab(next)
    if (next === 'drinks') setDrinksOpened(true)
    if (next === 'rafale') setRafaleOpened(true)
  }

  return (
    <Tabs value={tab} onValueChange={select}>
      <TabsList
        aria-label={t('tabs.label')}
        className={cn(
          'mx-auto mt-3 grid h-[46px] w-full max-w-md rounded-none border-0 bg-transparent p-0',
          hasRafale ? 'grid-cols-3' : 'grid-cols-2'
        )}
      >
        <TabsTrigger value="online" className={TAB_CLASS}>
          {t('tabs.online')}
        </TabsTrigger>
        <TabsTrigger value="drinks" className={TAB_CLASS}>
          {t('tabs.drinks')}
        </TabsTrigger>
        {hasRafale && (
          <TabsTrigger value="rafale" className={TAB_CLASS}>
            {t('tabs.rafale')}
          </TabsTrigger>
        )}
      </TabsList>

      <TabsContent value="online" forceMount className={PANEL_CLASS}>
        <OnlineRankingBoard initialOverview={initialOverview} />
      </TabsContent>

      {drinksOpened && (
        <TabsContent value="drinks" forceMount className={PANEL_CLASS}>
          <DrinkStatsSections afterSite={<OnlineDrinkBoards />} />
          <div className="mt-8 flex justify-center">
            <Button variant="primary" size="game" asChild>
              <Link href="/">{tStats('cta')}</Link>
            </Button>
          </div>
        </TabsContent>
      )}

      {hasRafale && rafaleOpened && (
        <TabsContent value="rafale" forceMount className={PANEL_CLASS}>
          <RafaleRanking />
        </TabsContent>
      )}
    </Tabs>
  )
}
