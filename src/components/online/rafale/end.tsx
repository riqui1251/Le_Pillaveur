"use client"

import { useTranslations } from 'next-intl'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { RankingRow } from '@/components/ranking/RankingRow'
import { useRafaleText } from '@/app/[locale]/games/rafale/components/use-rafale-text'
import { listed } from '@/lib/corner/end-stage'
import type { RafaleClientView } from '@/lib/rafale/online-view'
import type { RafaleTableSeat } from '@/lib/rafale/table-seats'
import { OnlineEndScreen } from '../OnlineEndScreen'
import { OnlinePlayerName, type MemberCosmetics } from '../OnlinePlayerTag'
import { XpGainBanner } from '../XpGainBanner'

/** Fin de partie : le podium, le classement complet, « Rejouer ». */
export function RafaleEnd({
  view,
  seats,
  userId,
  soft,
  cosmetics,
  onRematch,
  onLeave,
}: {
  view: RafaleClientView
  seats: readonly RafaleTableSeat[]
  userId: string
  soft: boolean
  cosmetics: ReadonlyMap<string, MemberCosmetics>
  onRematch: () => Promise<unknown>
  onLeave: () => Promise<unknown>
}) {
  const t = useTranslations('games.rafale')
  const tc = useTranslations('common')
  const text = useRafaleText()
  const seatOf = (id: string) => seats.find((seat) => seat.id === id)
  const winners = view.ranking.filter((row) => row.won)
  const names = winners.map((row) => seatOf(row.playerId)?.name ?? '—')
  const won = winners.some((row) => row.playerId === userId)
  const title =
    winners.length === 0 ? t('online.end.nobody') : t('online.end.winner', { names: text.names(names), count: winners.length })

  return (
    <OnlineEndScreen
      confetti={winners.length > 0}
      won={won}
      rematchVotes={view.rematchVotes}
      onRematch={onRematch}
      onLeave={onLeave}
      stage={listed(view.players, view.ranking)}
      header={
        <EndHeading title={title} className="soiree-pop">
          <p>{t('online.end.subtitle', { count: view.total })}</p>
        </EndHeading>
      }
      ranking={
        <EndScores title={t('solo.board')}>
          {view.ranking.map((row) => {
            const seat = seatOf(row.playerId)
            if (!seat) return null
            return (
              <RankingRow
                key={row.playerId}
                position={row.rank}
                figure={<PlayerPawn look={seat.look} height={52} ringColor={seat.color} />}
                name={<OnlinePlayerName name={seat.name} cosmetics={cosmetics.get(row.playerId)} />}
                mark={row.playerId === userId ? t('online.you') : undefined}
                value={row.score}
                note={[t('online.end.best', { count: row.best }), !soft && tc('sipsCount', { count: row.sips })].filter(Boolean).join(', ')}
                mine={row.playerId === userId}
                lead={row.won}
              />
            )
          })}
        </EndScores>
      }
      xp={<XpGainBanner won={won} playerIds={view.players.map((p) => p.id)} className="w-full max-w-md" />}
    />
  )
}
