"use client"

import { useCallback, useEffect, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { MedalDot } from '@/components/online/MedalDot'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { fetchRafaleBoard } from '@/lib/rafale/client'
import type { RafaleBoard, RafaleBoardPeriod, RafaleBoardRow } from '@/lib/rafale/leaderboard'
import { cn } from '@/lib/utils'

const PERIODS: readonly RafaleBoardPeriod[] = ['week', 'all']
const PAWN_HEIGHT = 36

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; board: RafaleBoard }

/**
 * Le classement en ligne de La Rafale : la série de la semaine, ou le record de chacun. Posé sur la
 * page du jeu et sur /classement. `initial` : classement que l'écran vient de recevoir avec un score.
 */
export function RafaleLeaderboard({ initial = null }: { initial?: RafaleBoard | null }) {
  const t = useTranslations('ranking.rafale')
  const tErrors = useTranslations('errors.page')
  const { user } = useAuth()
  const [period, setPeriod] = useState<RafaleBoardPeriod>(initial?.period ?? 'week')
  const [load, setLoad] = useState<Load>(initial ? { status: 'ready', board: initial } : { status: 'loading' })

  const read = useCallback(async (wanted: RafaleBoardPeriod, signal?: AbortSignal) => {
    setLoad((current) => (current.status === 'ready' && current.board.period === wanted ? current : { status: 'loading' }))
    const answer = await fetchRafaleBoard(wanted, signal)
    if (!signal?.aborted) setLoad(answer.ok ? { status: 'ready', board: answer.data } : { status: 'error' })
  }, [])

  // Relu quand la session change : les pseudos n'apparaissent qu'aux joueurs connectés.
  const userId = user?.id ?? null
  useEffect(() => {
    if (initial && initial.period === period && initial.signedIn === (userId !== null)) {
      setLoad({ status: 'ready', board: initial })
      return
    }
    const controller = new AbortController()
    void read(period, controller.signal)
    return () => controller.abort()
  }, [initial, period, userId, read])

  const board = load.status === 'ready' ? load.board : null
  const mine = board?.me ?? null
  const showMine = mine !== null && !board?.top.some((row) => row.me)

  return (
    <div className="space-y-3" aria-busy={load.status === 'loading'}>
      <div role="group" aria-label={t('period')} className="grid grid-cols-2 gap-1 rounded-xl bg-black/25 p-1">
        {PERIODS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={period === value}
            onClick={() => setPeriod(value)}
            className={cn(
              'min-h-[44px] rounded-lg px-2 text-sm font-semibold transition-colors',
              period === value ? 'bg-gold/20 text-cream' : 'text-cream/70 hover:text-cream'
            )}
          >
            {t(`periods.${value}`)}
          </button>
        ))}
      </div>

      <div aria-live="polite">
        {load.status === 'loading' && <BoardSkeleton label={t('loading')} />}

        {load.status === 'error' && (
          <div className="space-y-3 rounded-xl bg-black/20 p-4 text-center">
            <p className="text-sm text-cream/80">{t('error')}</p>
            <Button variant="quiet" size="game" onClick={() => void read(period)}>
              {tErrors('retry')}
            </Button>
          </div>
        )}

        {board && board.top.length === 0 && (
          <p className="[text-wrap:balance] rounded-xl bg-black/20 px-4 py-6 text-center text-sm text-cream/80">{t(`empty.${board.period}`)}</p>
        )}

        {board && board.top.length > 0 && (
          <>
            <ol className="space-y-1.5">
              {board.top.map((row, i) => (
                <BoardRow key={i} row={row} />
              ))}
              {showMine && (
                <>
                  <li aria-hidden className="text-center text-sm leading-none text-cream/60">
                    …
                  </li>
                  <BoardRow row={mine} />
                </>
              )}
            </ol>
            <p className="mt-3 px-1 text-xs leading-snug text-cream/70">
              {t(`total.${board.period}`, { count: board.total })}
              {!board.signedIn && ` ${t('guestHint')}`}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

function BoardRow({ row }: { row: RafaleBoardRow }) {
  const t = useTranslations('ranking.online')
  const format = useFormatter()
  return (
    <li
      className={cn(
        'flex min-h-[44px] items-center gap-2.5 rounded-xl border px-3 py-1',
        row.me ? 'border-gold/50 bg-gold/10' : 'border-transparent bg-black/20'
      )}
    >
      <span className="flex w-7 shrink-0 justify-center">
        {row.position <= 3 ? (
          <MedalDot position={row.position} />
        ) : (
          <span className="text-sm font-semibold tabular-nums text-cream/70">{format.number(row.position)}</span>
        )}
      </span>
      {row.pawn && <PlayerPawn look={row.pawn} height={PAWN_HEIGHT} />}
      <span className={cn('min-w-0 flex-1 truncate text-sm', row.name ? 'font-semibold' : 'text-cream/70')}>
        {row.name ?? t('hiddenName')}
        {row.me && <span className="ml-1.5 text-xs font-medium text-gold">({t('you')})</span>}
      </span>
      <span className="shrink-0 font-display text-lg font-bold lining-nums tabular-nums text-gold">{row.points}</span>
    </li>
  )
}

/** Mêmes hauteurs que les vraies lignes : le classement ne pousse rien en arrivant. */
function BoardSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-1.5">
      <span className="sr-only">{label}</span>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} aria-hidden className="h-[46px] animate-pulse rounded-xl bg-black/20" />
      ))}
    </div>
  )
}
