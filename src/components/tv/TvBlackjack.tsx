"use client"

import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import type { BlackjackSyncedState } from '@/lib/online-game-state'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { useOnlineTablePawns } from '@/hooks/useTablePawns'
import { tablePawnOf } from '@/lib/table-pawns'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { BjTable } from '@/app/[locale]/games/blackjack/components/blackjack-table'
import { useBjUnits } from '@/app/[locale]/games/blackjack/components/blackjack-ui'
import { bjNetPoints, bjWinnerIds } from '@/app/[locale]/games/blackjack/components/blackjack-tally'
import { PawnFxLayer, WinPawn } from '@/components/game/PawnFxLayer'
import { TvPawn } from './TvPawn'
import { TvNotice, TvRematch, tvColor, tvFit } from './tv-shared'

const netLabel = (net: number) => (net > 0 ? `+${net}` : net < 0 ? `−${-net}` : '0')

/**
 * Black Jack sur grand écran : le croupier en haut, la table en dessous. La
 * vue spectateur cache la carte fermée du croupier comme celle des joueurs.
 */
export function TvBlackjack({ room, state }: { room: TvRoomDto; state: BlackjackSyncedState }) {
  const t = useTranslations('games.blackjack')
  const { soft } = useBjUnits()

  const pawns = useOnlineTablePawns(state.players, room.members)

  if (state.phase === 'finished') {
    const ranking = [...state.players].sort((a, b) =>
      soft
        ? bjNetPoints(state.totals[b.id]) - bjNetPoints(state.totals[a.id])
        : (state.totals[b.id]?.drunk ?? 0) - (state.totals[a.id]?.drunk ?? 0)
    )
    const winners = bjWinnerIds(state.players.map((p) => ({ id: p.id, tally: state.totals[p.id] })))
    const nameRem = tvFit(ranking.map((p) => p.name), 24, 2.75, 1.75)
    return (
      <PawnFxLayer tv>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-8 py-4">
          <div className="text-center">
            <h2 className="font-poster text-[5.5rem] leading-[0.95]">{t('finishedTitle')}</h2>
            <p className="text-3xl font-bold text-pop">{t('roundsPlayed', { count: state.round })}</p>
          </div>
          <section className="w-[62rem] rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-7 pb-2 pt-4">
            <h3 className="font-poster text-[2.25rem] leading-none text-pop">{t(soft ? 'soft.tallyTitle' : 'tallyTitle')}</h3>
            <ul>
              {ranking.map((p) => {
                const tally = state.totals[p.id]
                return (
                  <li key={p.id} className="flex h-[3.5rem] min-w-0 items-center gap-4 border-t-[0.125rem] border-dashed border-line/40 first:border-t-0">
                    <span className="flex w-9 shrink-0 justify-center">
                      <WinPawn win={winners.includes(p.id) ? tablePawnOf(pawns, p.id, p.name).look.win : null} soft={soft}>
                        <TvPawn
                          {...tablePawnOf(pawns, p.id, p.name)}
                          height={2.75}
                          ringColor={tvColor(state.players.findIndex((x) => x.id === p.id))}
                        />
                      </WinPawn>
                    </span>
                    <span className="min-w-0 flex-1 truncate font-poster leading-[1.15]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
                    <span className="shrink-0 text-xl font-semibold">
                      {soft
                        ? t('soft.tallyLine', { wins: tally?.wins ?? 0, hands: tally?.hands ?? 0 })
                        : t('tallyLine', { wins: tally?.wins ?? 0, hands: tally?.hands ?? 0, given: tally?.given ?? 0 })}
                    </span>
                    <span className="min-w-[8rem] shrink-0 text-right font-poster text-[2.75rem] leading-none tabular-nums text-pop">
                      {soft
                        ? t('soft.net', { value: netLabel(bjNetPoints(tally)) })
                        : t('drunk', { count: tally?.drunk ?? 0 })}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
          <TvRematch room={room} votes={state.rematchVotes} />
        </div>
      </PawnFxLayer>
    )
  }

  const turnOwner = state.phase === 'playing' && state.turn ? state.players[state.turn.player] : undefined
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)

  // À qui de jouer, ou ce que fait la table : jamais les deux.
  const headline = turnOwner ? t('turnOf', { name: turnOwner.name }) : t(`phase.${state.phase}`)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 pb-4 pt-3">
      <header className="flex shrink-0 items-center gap-6">
        <p className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">{t('round', { count: state.round })}</p>
        <p className="min-w-0 truncate py-[0.08em] font-poster text-[3rem] leading-none text-pop">{headline}</p>
        {leftPlayer?.leftAt && (
          <TvNotice className="ml-auto shrink">
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('online.waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </TvNotice>
        )}
      </header>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <BjTable
          variant="tv"
          className="shrink-0"
          dealer={state.dealer}
          dealerBlackjack={state.dealerBlackjack}
          showResults={state.phase === 'results'}
          seats={state.players.map((p, i) => ({
            id: p.id,
            name: p.name,
            pawn: tablePawnOf(pawns, p.id, p.name),
            stake: p.stake,
            hands: p.hands,
            results: p.results,
            activeHand: state.phase === 'playing' && state.turn?.player === i ? state.turn.hand : null,
            away: Boolean(p.leftAt),
          }))}
        />
      </div>
    </div>
  )
}
