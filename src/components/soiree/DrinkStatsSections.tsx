"use client"

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { RankingEmpty, RankingHeading, RankingRow } from '@/components/ranking/RankingRow'
import { usePlayers } from '@/hooks/usePlayers'
import { SOIREE_CANDIDATE_IDS } from '@/lib/soiree/catalog'
import { useLocalizedGames } from '@/lib/games-i18n'
import { defaultPawnLook } from '@/lib/pawns/look'
import { localPlayerPawn } from '@/lib/pawns/players'
import { gameDrinkStats, historyDrinks, historyStats, topDrinkers } from '@/lib/soiree/device-stats'
import { readHistory } from '@/lib/soiree/storage'
import type { SoireeHistoryEntry } from '@/lib/soiree/summary'
import { DrinkRankingList, SiteDrinkRanking } from './SiteDrinkRanking'

/**
 * Le classement des gorgées sans habillage de page, le même sur /soiree/stats
 * et dans l'onglet « Gorgées » de /classement : tout le site d'abord
 * (compteurs anonymes lus sur le serveur), puis « Chez vous », calculé sur ce
 * téléphone — rien de cette partie ne part au serveur.
 *
 * Ne lit que `soiree.stats` : la page Classement ne reçoit que cette tranche
 * du Mode Soirée (rankingSlice, src/i18n/messages-slices.ts).
 *
 * `afterSite` se glisse juste après le classement du site : /classement y met
 * le classement des comptes en ligne, /soiree/stats rien.
 */
export function DrinkStatsSections({ afterSite }: { afterSite?: ReactNode }) {
  const t = useTranslations('soiree.stats')
  const locale = useLocale()
  const { players, loading } = usePlayers()
  const games = useLocalizedGames()
  const [history, setHistory] = useState<SoireeHistoryEntry[]>([])
  useEffect(() => setHistory(readHistory()), [])

  const title = (id: string) => games.find((g) => g.id === id)?.title ?? id
  const playerName = (id: string | null) => players.find((p) => p.id === id)?.name ?? '?'
  const decimal = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale])
  const rows = useMemo(() => gameDrinkStats(players, SOIREE_CANDIDATE_IDS), [players])
  const drinkers = useMemo(() => topDrinkers(players), [players])
  const soirees = useMemo(() => historyStats(history), [history])

  return (
    <div className="space-y-9 pt-5">
      <p className="mx-auto -mb-3 max-w-md text-balance text-center text-[15px] font-semibold leading-snug text-ink/80">{t('pageLead')}</p>

      <SiteDrinkRanking />

      {afterSite}

      <section className="space-y-3" aria-labelledby="stats-home">
        <RankingHeading id="stats-home" title={t('home.title')} lead={t('home.lead')} />

        {!loading && rows.length === 0 && <RankingEmpty className="py-4">{t('empty')}</RankingEmpty>}

        {rows.length > 0 && (
          <DrinkRankingList
            rows={rows}
            label={t('rankingLabel')}
            detail={(row) =>
              t('rowDetail', { drinks: row.drinks, plays: row.plays }) +
              (row.topPlayerId && row.topDrinks > 0 ? `, ${t('rowTop', { name: playerName(row.topPlayerId), count: row.topDrinks })}` : '')
            }
          />
        )}
      </section>

      {drinkers.length > 0 && (
        <section className="space-y-2" aria-labelledby="stats-drinkers">
          <RankingHeading id="stats-drinkers" as="h3" title={t('drinkersTitle')} />
          <ol>
            {drinkers.map((d, i) => {
              const player = players.find((p) => p.id === d.playerId)
              return (
                <RankingRow
                  key={d.playerId}
                  position={i + 1}
                  figure={player && <PlayerPawn look={localPlayerPawn(player.preferences, 'as-is') ?? defaultPawnLook(player.id)} height={52} />}
                  name={player?.name ?? '?'}
                  value={d.drinks}
                  note={t('drinkerDetail', { drinks: d.drinks, plays: d.plays })}
                />
              )
            })}
          </ol>
        </section>
      )}

      {soirees.count > 0 && (
        <section className="space-y-2 text-center" aria-labelledby="stats-soirees">
          <RankingHeading id="stats-soirees" as="h3" title={t('soireesTitle')} />
          <p className="font-semibold">{t('soireesCount', { count: soirees.count })}</p>
          {soirees.drinkingCount > 0 && <p>{t('soireesAverage', { value: decimal.format(soirees.averageDrinks) })}</p>}
          {soirees.record && (
            <p>
              {t('soireesRecord', {
                count: historyDrinks(soirees.record),
                date: new Date(soirees.record.date).toLocaleDateString(locale, { day: 'numeric', month: 'long' }),
              })}
            </p>
          )}
          {soirees.favoriteGameId && <p>{t('soireesFavorite', { game: title(soirees.favoriteGameId), count: soirees.favoriteGameRounds })}</p>}
        </section>
      )}

      <div className="dots-top space-y-2 pt-5 text-center text-sm leading-snug text-ink/75">
        <p>{t('footnoteSite')}</p>
        <p>{t('footnoteHome')}</p>
      </div>
    </div>
  )
}
