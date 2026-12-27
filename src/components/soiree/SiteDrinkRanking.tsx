"use client"

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { useLocalizedGames } from '@/lib/games-i18n'
import { parseSiteDrinkRanking, type SiteDrinkRanking as Ranking } from '@/lib/game-drinks'
import { Mascot } from '@/components/hub/moods/Mascot'
import { RankingEmpty, RankingHeading, RankingRow } from '@/components/ranking/RankingRow'
import { Spinner } from '@/components/ui/Spinner'

type RankedGame = { gameId: string; perPlay: number }

/** Les jeux classés du plus arrosé au moins arrosé : le personnage du jeu, sa moyenne par joueur et le détail. */
export function DrinkRankingList<Row extends RankedGame>({
  rows,
  label,
  detail,
}: {
  rows: readonly Row[]
  label: string
  detail: (row: Row) => string
}) {
  const locale = useLocale()
  const games = useLocalizedGames()
  const decimal = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale])

  return (
    <ol aria-label={label}>
      {rows.map((row, i) => (
        <RankingRow
          key={row.gameId}
          position={i + 1}
          figure={<Mascot id={row.gameId} lazy className="h-[50px] w-[50px]" />}
          name={games.find((g) => g.id === row.gameId)?.title ?? row.gameId}
          value={decimal.format(row.perPlay)}
          note={detail(row)}
          className="soiree-deal"
          style={{ animationDelay: `${Math.min(i, 10) * 45}ms` }}
        />
      ))}
    </ol>
  )
}

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; ranking: Ranking }

/**
 * « Sur tout Le Pillaveur » : le classement de tous les joueurs, lu sur
 * GET /api/stats/game-drinks (compteurs anonymes, local et en ligne).
 */
export function SiteDrinkRanking() {
  const t = useTranslations('soiree.stats')
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('errors.page')
  const [load, setLoad] = useState<Load>({ status: 'loading' })

  const fetchRanking = useCallback(async (signal?: AbortSignal) => {
    setLoad({ status: 'loading' })
    try {
      const response = await fetch('/api/stats/game-drinks', { signal })
      const ranking = response.ok ? parseSiteDrinkRanking(await response.json()) : null
      if (!signal?.aborted) setLoad(ranking ? { status: 'ready', ranking } : { status: 'error' })
    } catch {
      if (!signal?.aborted) setLoad({ status: 'error' })
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void fetchRanking(controller.signal)
    return () => controller.abort()
  }, [fetchRanking])

  const ranked = load.status === 'ready' && load.ranking.games.length > 0 ? load.ranking : null

  return (
    <section className="space-y-3" aria-labelledby="stats-site" aria-busy={load.status === 'loading'}>
      <RankingHeading id="stats-site" title={t('site.title')} lead={ranked ? t('site.lead', { days: ranked.days }) : undefined} />

      <div aria-live="polite">
        {load.status === 'loading' && <Spinner label={tCommon('loading')} />}

        {load.status === 'error' && (
          <div className="flex flex-col items-center gap-3">
            <RankingEmpty className="pb-0">{t('site.error')}</RankingEmpty>
            <Button variant="quiet" size="game" onClick={() => void fetchRanking()}>
              {tErrors('retry')}
            </Button>
          </div>
        )}

        {load.status === 'ready' && !ranked && (
          <RankingEmpty>{t('site.empty', { minPlays: load.ranking.minPlays, days: load.ranking.days })}</RankingEmpty>
        )}

        {ranked && (
          <DrinkRankingList
            rows={ranked.games}
            label={t('site.label')}
            detail={(row) =>
              t('rowDetail', { drinks: row.drinks, plays: row.plays }) +
              (row.onlinePlays > 0 ? `, ${t('site.online', { percent: Math.round((row.onlinePlays / row.plays) * 100) })}` : '')
            }
          />
        )}
      </div>
    </section>
  )
}
