"use client"

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useAuth } from '@/components/providers/AuthProvider'
import { PlayerDoor } from '@/components/corner/PlayerDoor'
import { Mascot } from '@/components/hub/moods/Mascot'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { RankingEmpty, RankingGap, RankingHeading, RankingRow } from '@/components/ranking/RankingRow'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/Spinner'
import { useLocalizedGames } from '@/lib/games-i18n'
import type { DrinkRankingBoard, DrinkRankingRow, DrinkRankingsResponse } from '@/lib/online/drink-rankings'
import { defaultPawnLook } from '@/lib/pawns/look'
import { accountPawn } from '@/lib/pawns/players'
import { cn } from '@/lib/utils'

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: DrinkRankingsResponse }

function readResponse(json: unknown): DrinkRankingsResponse | null {
  if (!json || typeof json !== 'object') return null
  const { boards, signedIn, top } = json as Partial<DrinkRankingsResponse>
  if (!Array.isArray(boards) || typeof signedIn !== 'boolean' || typeof top !== 'number') return null
  return { boards, signedIn, top }
}

function DrinkRowCard({ row, isMe }: { row: DrinkRankingRow; isMe: boolean }) {
  const t = useTranslations('ranking.online')
  const tDrinks = useTranslations('ranking.drinks')
  const { userId, displayName, preferences } = row
  const look = useMemo(() => accountPawn(preferences) ?? defaultPawnLook(displayName ?? userId), [preferences, displayName, userId])
  return (
    <RankingRow
      position={row.position}
      figure={<PlayerPawn look={look} height={52} />}
      name={
        <PlayerDoor row player={displayName === null ? null : { userId, name: displayName, preferences }} className="block max-w-full truncate">
          {displayName ?? t('hiddenName')}
        </PlayerDoor>
      }
      mark={isMe ? t('you') : undefined}
      value={row.drinks}
      note={tDrinks('games', { count: row.games })}
      mine={isMe}
    />
  )
}

function DrinkBoardCard({ board, title, viewerId }: { board: DrinkRankingBoard; title: string; viewerId: string | undefined }) {
  const me = board.me
  const meInTop = Boolean(me && board.rows.some((r) => r.userId === me.userId))
  return (
    <section className="dots-top min-w-0 pt-6">
      <RankingHeading as="h3" figure={<Mascot id={board.gameId} lazy className="h-14 w-14" />} title={title} className="mb-2" />
      <ol>
        {board.rows.map((row) => (
          <DrinkRowCard key={row.userId} row={row} isMe={row.userId === viewerId} />
        ))}
        {me && !meInTop && (
          <>
            <RankingGap />
            <DrinkRowCard row={me} isMe />
          </>
        )}
      </ol>
    </section>
  )
}

/**
 * « Les plus gros buveurs en ligne » : par jeu en ligne, le top des comptes
 * aux gorgées bues, puis sa propre ligne si on est hors du top. Les
 * visiteurs voient les rangs et les chiffres, sans pseudo.
 */
export function OnlineDrinkBoards() {
  const t = useTranslations('ranking.drinks')
  const tSeat = useTranslations('onlineLobby.seat')
  const tCommon = useTranslations('common')
  const tErrors = useTranslations('errors.page')
  const { user } = useAuth()
  const games = useLocalizedGames()
  const [load, setLoad] = useState<Load>({ status: 'loading' })

  const fetchBoards = useCallback(async (signal?: AbortSignal) => {
    setLoad({ status: 'loading' })
    try {
      const response = await fetch('/api/online/rankings/drinks', { credentials: 'include', signal })
      const data = response.ok ? readResponse(await response.json()) : null
      if (!signal?.aborted) setLoad(data ? { status: 'ready', data } : { status: 'error' })
    } catch {
      if (!signal?.aborted) setLoad({ status: 'error' })
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void fetchBoards(controller.signal)
    return () => controller.abort()
  }, [fetchBoards])

  const data = load.status === 'ready' ? load.data : null

  return (
    <section className="space-y-3" aria-labelledby="stats-players" aria-busy={load.status === 'loading'}>
      <RankingHeading id="stats-players" title={t('playersTitle')} lead={t('playersLead')} />

      <div aria-live="polite" className="space-y-5">
        {load.status === 'loading' && <Spinner label={tCommon('loading')} />}

        {load.status === 'error' && (
          <div className="flex flex-col items-center gap-3">
            <RankingEmpty className="pb-0">{t('error')}</RankingEmpty>
            <Button variant="quiet" size="game" onClick={() => void fetchBoards()}>
              {tErrors('retry')}
            </Button>
          </div>
        )}

        {data && data.boards.length === 0 && <RankingEmpty>{t('empty')}</RankingEmpty>}

        {data && data.boards.length > 0 && (
          <>
            <p className="text-balance text-center text-[15px] font-semibold text-ink/80">{data.signedIn ? tSeat('visitHint') : t('loginForNames')}</p>
            <div className={cn('grid gap-x-10 gap-y-7', data.boards.length > 1 && 'lg:grid-cols-2')}>
              {data.boards.map((board) => (
                <DrinkBoardCard
                  key={board.gameId}
                  board={board}
                  title={games.find((g) => g.id === board.gameId)?.title ?? board.gameId}
                  viewerId={data.signedIn ? user?.id : undefined}
                />
              ))}
            </div>
            <p className="text-balance text-center text-sm text-ink/75">{t('legend')}</p>
          </>
        )}
      </div>
    </section>
  )
}
