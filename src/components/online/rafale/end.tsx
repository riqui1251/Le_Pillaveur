"use client"

import { motion, useReducedMotion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { Trophy } from 'lucide-react'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { useRafaleText } from '@/app/[locale]/games/rafale/components/use-rafale-text'
import type { RafaleClientView } from '@/lib/rafale/online-view'
import type { RafaleTableSeat } from '@/lib/rafale/table-seats'
import { cn } from '@/lib/utils'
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
  const reduceMotion = useReducedMotion() ?? false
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
      header={
        <motion.div
          initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 18 }}
          className="flex flex-col items-center gap-2 text-center"
        >
          <Trophy aria-hidden className="h-14 w-14 text-gold" />
          <h2 className="font-display text-3xl font-bold text-gold">{title}</h2>
          <p className="text-sm text-cream/80">{t('online.end.subtitle', { count: view.total })}</p>
        </motion.div>
      }
      ranking={
        <section className="w-full max-w-sm rounded-2xl border border-gold/20 bg-felt-deep/70 p-3">
          <h3 className="mb-2 font-display text-xs font-semibold uppercase tracking-[0.18em] text-gold">{t('solo.board')}</h3>
          <ol className="space-y-2">
            {view.ranking.map((row) => {
              const seat = seatOf(row.playerId)
              if (!seat) return null
              return (
                <li
                  key={row.playerId}
                  className={cn('flex items-center gap-3 rounded-xl px-3 py-2', row.won ? 'bg-gold/[0.15] ring-1 ring-inset ring-gold/40' : 'bg-black/20')}
                >
                  <span className="w-6 shrink-0 text-center font-display text-lg font-bold tabular-nums text-gold">{row.rank}</span>
                  <PlayerPawn look={seat.look} height={44} ringColor={seat.color} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="min-w-0 truncate font-display text-base font-bold text-cream">
                        <OnlinePlayerName name={seat.name} cosmetics={cosmetics.get(row.playerId)} />
                        {row.playerId === userId && <span className="ml-1 text-sm font-semibold text-cream/70">{t('online.you')}</span>}
                      </p>
                      <span className="shrink-0 font-display text-base font-bold tabular-nums text-gold">{t('solo.points', { points: row.score })}</span>
                    </div>
                    <p className="text-xs text-cream/70">
                      {t('online.end.best', { count: row.best })}
                      {!soft && <> · {tc('sipsCount', { count: row.sips })}</>}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </section>
      }
      xp={<XpGainBanner won={won} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
    />
  )
}
