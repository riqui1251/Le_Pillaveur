"use client"

import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import type { Player } from '@/lib/players'
import { RankingRow } from '@/components/ranking/RankingRow'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { PlayerName } from '@/components/ui/PlayerName'
import { cn } from '@/lib/utils'
import { roundKind, type DegaineMatch, type DegaineState } from '@/lib/degaine/engine'
import { matchLabel, stageRef } from '@/lib/degaine/display'
import type { DegaineText } from './use-degaine-text'

const SECTION_TITLE = 'font-poster text-[28px] leading-none text-pop'

function lookup(players: Player[]) {
  return (id: string | null) => (id ? players.find(p => p.id === id) : undefined)
}

/** Le duel à venir, en grand : qui affronte qui, et qui prend quelle moitié de l'écran. */
export function NextDuelCard({
  state,
  match,
  players,
  text,
}: {
  state: DegaineState
  match: DegaineMatch
  players: Player[]
  text: DegaineText
}) {
  const playerOf = lookup(players)
  const a = playerOf(match.a)
  const b = playerOf(match.b)
  // « au meilleur des 3 » se lit ici : en sous-titre de l'en-tête, il finissait tronqué.
  const label = [
    ...matchLabel(state, match.id).map(ref => text(ref.key, ref.values)),
    ...(state.settings.roundsPerDuel === 3 ? [text('board.subtitle.bestOf3')] : []),
  ]
  const started = match.wins.a + match.wins.b > 0

  // Deux prénoms côte à côte n'ont que ~100 px chacun à 360 px : un prénom long les fait passer l'un sous l'autre.
  const stacked = [a, b].some(player => player && player.name.length > 9)

  const badge = (player: Player | undefined) => (
    <div className={cn('flex min-w-0 items-center gap-2', stacked ? 'justify-center' : 'flex-col')}>
      {player && <PlayerCoaster player={player} className={stacked ? 'h-16 w-16 text-3xl' : 'h-24 w-24 text-5xl'} />}
      {player && (
        <span className="min-w-0 max-w-full break-words font-poster text-[40px] leading-[1.05]">
          <PlayerName player={player} />
        </span>
      )}
    </div>
  )

  return (
    <section className="rounded-[22px] border-[3px] border-line bg-sheet px-4 py-5 text-center">
      <h2 className="font-poster text-[40px] leading-none text-pop">{text('board.nextDuel')}</h2>
      <p className="mt-1.5 flex flex-wrap justify-center gap-x-3 text-[15px] font-bold text-ink/75">
        {label.map((part, index) => (
          <span key={index}>{part}</span>
        ))}
      </p>
      <div className={cn('mt-4 grid items-center gap-2', !stacked && 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]')}>
        {badge(a)}
        <span className="font-poster text-[30px] leading-none text-pop">{text('board.versus')}</span>
        {badge(b)}
      </div>
      {started && (
        <p className="mt-3 font-poster text-[52px] leading-[0.8] lining-nums tabular-nums text-pop">
          {text('board.score', { a: match.wins.a, b: match.wins.b })}
        </p>
      )}
      {a && b && (
        <p className="mt-4 border-t-2 border-dashed border-line/40 pt-3 text-pretty text-[15px] font-medium leading-snug">
          {text('board.seats', { top: a.name, bottom: b.name })}
        </p>
      )}
    </section>
  )
}

/** Le tableau, tour par tour : vainqueurs en or, exempts signalés, cases encore vides. */
export function BracketView({
  state,
  players,
  text,
}: {
  state: DegaineState
  players: Player[]
  text: DegaineText
}) {
  const playerOf = lookup(players)
  const bestOf3 = state.settings.roundsPerDuel === 3

  const slot = (id: string | null, match: DegaineMatch, end = false) => {
    const player = playerOf(id)
    const side = cn('flex min-w-0 flex-1 items-center gap-1.5', end && 'justify-end text-right')
    if (!player) {
      return (
        <span className={side}>
          <span className="truncate text-[15px] font-medium italic text-ink/75">{text('board.tbd')}</span>
        </span>
      )
    }
    const won = match.winner === player.id
    const lost = match.winner !== null && !won
    const current = match.id === state.currentMatch
    return (
      <span className={side}>
        <PlayerCoaster player={player} className="h-9 w-9 text-lg" />
        <span
          className={cn(
            'min-w-0 truncate font-poster text-[25px] leading-[1.1]',
            won && !current && 'text-pop',
            lost && 'text-ink/75 line-through'
          )}
        >
          <PlayerName player={player} />
        </span>
        {won && (
          <>
            <Check aria-hidden className="h-4 w-4 shrink-0" strokeWidth={3} />
            <span className="sr-only">{text('board.winner')}</span>
          </>
        )}
      </span>
    )
  }

  return (
    <div className="space-y-5 rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5">
      {state.bracket.map((round, index) => {
        const stage = stageRef(roundKind(state.bracket.length, index), index, true)
        return (
          <section key={index}>
            <h3 className={SECTION_TITLE}>{text(stage.key, stage.values)}</h3>
            <ul className="mt-2">
              {round.map(match => {
                const current = match.id === state.currentMatch
                return (
                  <li
                    key={match.id}
                    aria-current={current ? 'true' : undefined}
                    className={cn(
                      'flex min-h-[3.25rem] items-center gap-2 py-1.5',
                      current
                        ? '-mx-2 rounded-xl bg-gold px-2 text-coal'
                        : 'border-t-2 border-dashed border-line/40 first:border-t-0'
                    )}
                  >
                    {match.bye ? (
                      <>
                        {slot(match.a, { ...match, winner: null })}
                        <span className="shrink-0 rounded-full border-2 border-line px-2.5 py-0.5 text-sm font-semibold">
                          {text('board.bye')}
                        </span>
                      </>
                    ) : (
                      <>
                        {slot(match.a, match)}
                        <span className="shrink-0 text-sm font-semibold">{text('board.versus')}</span>
                        {slot(match.b, match, true)}
                        {bestOf3 && match.wins.a + match.wins.b > 0 && (
                          <span className="shrink-0 font-poster text-[25px] leading-none lining-nums tabular-nums">
                            {text('board.score', { a: match.wins.a, b: match.wins.b })}
                          </span>
                        )}
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

/** Duel libre : la table touche deux joueurs ; le premier prend le haut de l'écran. */
export function FreePicker({
  players,
  picked,
  seats,
  bestOf3,
  onToggle,
  text,
}: {
  players: Player[]
  picked: string[]
  /** Moitié d'écran de chaque duelliste retenu (le duel en cours garde la sienne). */
  seats: Record<string, 'top' | 'bottom'>
  /** Rappel du réglage « au meilleur des 3 », qui finissait tronqué en sous-titre de l'en-tête. */
  bestOf3: boolean
  onToggle: (id: string) => void
  text: DegaineText
}) {
  return (
    <section className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-balance font-poster text-[34px] leading-none text-pop">{text('board.free.title')}</h2>
        {bestOf3 && (
          <span className="rounded-full border-2 border-line px-3 py-1 text-[15px] font-semibold">
            {text('page.roundModes.bestOf3.label')}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-pretty text-[15px] font-medium leading-snug">{text('board.free.hint')}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {players.map(player => {
          const active = picked.includes(player.id)
          const seat = seats[player.id]
          return (
            <button
              key={player.id}
              type="button"
              aria-pressed={active}
              onClick={() => onToggle(player.id)}
              className={cn(
                'flex min-h-[4rem] w-full min-w-0 items-center gap-2 rounded-xl border-2 border-line px-2.5 py-2 text-left transition-colors',
                active ? 'bg-gold text-coal' : 'bg-sheet hover:bg-gold/40'
              )}
            >
              <PlayerCoaster player={player} className="h-11 w-11 text-xl" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span
                  className={cn('min-w-0 truncate font-poster', player.name.length > 8 ? 'text-[21px] leading-[1.15]' : 'text-[26px] leading-[1.1]')}
                >
                  <PlayerName player={player} />
                </span>
                {active && seat && (
                  <span className="text-sm font-semibold leading-tight">{text(seat === 'top' ? 'board.free.top' : 'board.free.bottom')}</span>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/**
 * Une ligne de bilan : rang, joueur et ce que la partie lui a coûté, puis le détail sous le nom et le
 * coût, sur toute la largeur : dans une colonne à lui seul, le meilleur temps finissait coupé.
 */
export function TallyRow({
  rank,
  player,
  detail,
  cost,
  highlight = false,
}: {
  rank: number
  player: Player
  detail: ReactNode
  cost: ReactNode
  highlight?: boolean
}) {
  return (
    <RankingRow
      position={rank}
      lead={highlight}
      figure={<PlayerCoaster player={player} className="h-11 w-11 text-xl" />}
      name={<PlayerName player={player} />}
      value={<span className="text-[23px]">{cost}</span>}
      note={detail}
    />
  )
}
