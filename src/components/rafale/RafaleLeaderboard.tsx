"use client"

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { PlayerDoor } from '@/components/corner/PlayerDoor'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { RankingEmpty, RankingGap, RankingRow } from '@/components/ranking/RankingRow'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { useAuth } from '@/hooks/useAuth'
import { fetchRafaleBoard } from '@/lib/rafale/client'
import type { RafaleBoard, RafaleBoardPeriod, RafaleBoardRow } from '@/lib/rafale/leaderboard'

const PERIODS: readonly RafaleBoardPeriod[] = ['week', 'all']
const PAWN_HEIGHT = 52

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; board: RafaleBoard }

/**
 * Le classement en ligne de La Rafale : la série de la semaine, ou le record de chacun. Posé sur la
 * page du jeu et sur /classement. `initial` : classement que l'écran vient de recevoir avec un score.
 */
export function RafaleLeaderboard({ initial = null }: { initial?: RafaleBoard | null }) {
  const t = useTranslations('ranking.rafale')
  const tSeat = useTranslations('onlineLobby.seat')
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
    <div className="space-y-4" aria-busy={load.status === 'loading'}>
      <div role="group" aria-label={t('period')} className="flex justify-center gap-2">
        {PERIODS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={period === value}
            onClick={() => setPeriod(value)}
            className={chipClass(period === value, 'h-11')}
          >
            {t(`periods.${value}`)}
          </button>
        ))}
      </div>

      <div aria-live="polite">
        {load.status === 'loading' && <BoardSkeleton label={t('loading')} />}

        {load.status === 'error' && (
          <div className="flex flex-col items-center gap-3">
            <RankingEmpty className="pb-0">{t('error')}</RankingEmpty>
            <Button variant="quiet" size="game" onClick={() => void read(period)}>
              {tErrors('retry')}
            </Button>
          </div>
        )}

        {board && board.top.length === 0 && <RankingEmpty>{t(`empty.${board.period}`)}</RankingEmpty>}

        {board && board.top.length > 0 && (
          <>
            {board.signedIn && <p className="mb-2 text-balance text-center text-[15px] font-semibold leading-snug text-ink/80">{tSeat('visitHint')}</p>}
            <ol>
              {board.top.map((row, i) => (
                <BoardRow key={i} row={row} />
              ))}
              {showMine && (
                <>
                  <RankingGap />
                  <BoardRow row={mine} />
                </>
              )}
            </ol>
            <p className="mt-3 text-balance text-center text-[15px] leading-snug text-ink/80">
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
  const { userId, name, pawn } = row
  return (
    <RankingRow
      position={row.position}
      figure={pawn && <PlayerPawn look={pawn} height={PAWN_HEIGHT} />}
      name={
        <PlayerDoor row player={userId !== null && name !== null ? { userId, name, seen: pawn ?? undefined } : null} className="block max-w-full truncate">
          {name ?? t('hiddenName')}
        </PlayerDoor>
      }
      mark={row.me ? t('you') : undefined}
      value={row.points}
      mine={row.me}
    />
  )
}

/** Mêmes hauteurs que les vraies lignes : le classement ne pousse rien en arrivant. */
function BoardSkeleton({ label }: { label: string }) {
  return (
    <div>
      <span className="sr-only">{label}</span>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} aria-hidden className="flex h-[64px] items-center gap-4">
          <span className="h-8 w-6 animate-pulse rounded bg-ink/10" />
          <span className="h-7 flex-1 animate-pulse rounded bg-ink/10" />
        </div>
      ))}
    </div>
  )
}
