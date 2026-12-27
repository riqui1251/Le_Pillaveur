"use client"

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Mascot } from '@/components/hub/moods/Mascot'
import { useLocalizedGames } from '@/lib/games-i18n'

/** Mes stats de jeux EN LIGNE (V/D/%/parties par jeu) — page compte. */

type GameStatLine = {
  gameId: string
  wins: number
  losses: number
  games: number
  winRate: number
}

export function MyOnlineStats() {
  const t = useTranslations('ranking.online')
  const games = useLocalizedGames()
  const [stats, setStats] = useState<GameStatLine[] | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch('/api/online/rankings/me', { credentials: 'include' })
        if (!res.ok) return
        const json = (await res.json()) as { stats: GameStatLine[] }
        if (!cancelled) setStats(json.stats)
      } catch {
        // Silencieux : le bloc reste en état vide.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section>
      <h2 className="mb-2 font-poster text-[30px] leading-none text-ink">{t('myTitle')}</h2>
      {!stats || stats.length === 0 ? (
        <p className="text-[15px] leading-snug text-ink/80">{t('myEmpty')}</p>
      ) : (
        <ul>
          {stats.map((s) => (
            <li key={s.gameId} className="flex items-center gap-3 py-1">
              <Mascot id={s.gameId} alone lazy className="h-12 w-12" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2 font-poster text-[26px] leading-[1.1]">
                  <span className="truncate">{games.find((g) => g.id === s.gameId)?.title ?? s.gameId}</span>
                  <span aria-hidden className="dots-leader" />
                  <span className="shrink-0 text-pop">{t('rate', { value: s.winRate })}</span>
                </span>
                <span className="block text-sm font-semibold text-ink/75">{t('record', { wins: s.wins, losses: s.losses })}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
