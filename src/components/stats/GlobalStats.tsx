"use client"

import { useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { SectionTitle } from '@/components/layout/PageTitle'
import { Spinner } from '@/components/ui/Spinner'

interface StatsData {
  totalGames: number
  totalPlayers: number
  bestPlayer: {
    name: string
    wins: number
  } | null
  recentGames: {
    gameType: string
    winner: string
    playedAt: string
  }[]
}

/** Une ligne de carte de bistrot : le libellé, les points, le chiffre. */
function StatLine({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return (
    <div className="font-poster text-[32px] leading-[1.15] sm:text-[40px]">
      <div className="flex items-baseline gap-2">
        <dt className="min-w-0 truncate">{label}</dt>
        <span aria-hidden className="dots-leader" />
        <dd className="shrink-0 text-pop">{value}</dd>
      </div>
      {detail && <p className="text-right font-sans text-[15px] font-semibold leading-tight text-ink/80">{detail}</p>}
    </div>
  )
}

export default function GlobalStats() {
  const t = useTranslations('stats')
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('errors')
  const locale = useLocale()
  const dateFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }),
    [locale]
  )
  const [stats, setStats] = useState<StatsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchStats() {
      try {
        const response = await fetch('/api/stats')
        const data = await response.json()
        setStats(data)
      } catch (error) {
        console.error(tErrors('loadStats'), error)
      } finally {
        setLoading(false)
      }
    }

    fetchStats()
  }, [tErrors])

  if (loading) return <Spinner label={tCommon('loading')} className="py-20" />

  if (!stats) return <p className="text-base font-medium">{t('noStats')}</p>

  return (
    <div className="max-w-2xl space-y-9">
      <dl>
        <StatLine label={t('gamesPlayed')} value={stats.totalGames} />
        <StatLine label={t('uniquePlayers')} value={stats.totalPlayers} />
        <StatLine
          label={t('bestPlayer')}
          value={stats.bestPlayer?.name || '-'}
          detail={stats.bestPlayer ? t('winsCount', { count: stats.bestPlayer.wins }) : t('noPlayer')}
        />
      </dl>

      <section>
        <SectionTitle>{t('recentGames')}</SectionTitle>
        <p className="mt-1.5 text-base font-medium leading-snug">{t('recentGamesDesc')}</p>
        <ul className="mt-3">
          {stats.recentGames.map((game, index) => (
            <li key={index} className="flex items-center justify-between gap-3 border-t-2 border-dashed border-line/40 py-3">
              <div className="min-w-0">
                <p className="text-[17px] font-bold leading-tight">{game.gameType}</p>
                <p className="truncate text-[15px] font-medium">{t('winner', { name: game.winner })}</p>
              </div>
              <time className="shrink-0 text-[15px] font-semibold text-ink/75">
                {dateFormatter.format(new Date(game.playedAt))}
              </time>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
