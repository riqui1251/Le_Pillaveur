"use client"

import type { ReactNode } from 'react'
import { KeyRound, Skull } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import {
  MC_CLUE_MS,
  MC_COUNTDOWN_MS,
  MC_GUESS_MS,
  type MCClientView,
  type MCPlayerView,
  type MCTeam,
  type MCTileView,
} from '@/lib/mots-codes/engine'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { cn } from '@/lib/utils'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { TvClock, TvCountdown, TvNotice, TvRematch, tvFit } from './tv-shared'

/**
 * MOTS CODÉS sur grand écran : la grille en géant, l'indice courant, et de
 * part et d'autre les deux équipes (mots restants, Maître-mot, joueurs).
 * La vue reçue est la vue SPECTATEUR : la couleur d'une tuile n'y figure
 * qu'une fois révélée (ou en fin de partie), jamais la carte clé.
 */

const TEAM: Record<MCTeam, string> = { gold: 'bg-gold text-coal', red: 'bg-suit-red text-cream' }

/** La forme double la couleur, comme sur les téléphones : l'or et le rouge se confondent pour un daltonien. */
const TEAM_GLYPH: Record<MCTeam, string> = { gold: '◆', red: '♥\ufe0e' }

function tileFace(tile: MCTileView, showKind: boolean): string {
  if (!tile.revealed && !showKind) return 'border-coal bg-carton text-coal'
  if (tile.kind === 'gold') return 'border-coal bg-gold text-coal'
  if (tile.kind === 'red') return 'border-coal bg-suit-red text-cream'
  if (tile.kind === 'assassin') return 'border-coal bg-coal text-cream'
  return 'border-dashed border-line/40 text-ink/70'
}

function TeamColumn({
  team,
  players,
  remaining,
  highlighted,
  compact,
}: {
  team: MCTeam
  players: MCPlayerView[]
  /** null pendant le décompte : 9 contre 8 trahirait l'équipe qui commence avant les téléphones. */
  remaining: number | null
  highlighted: boolean
  /** En-tête plus bas quand une équipe dépasse 9 joueurs : 14 noms tiennent dans la colonne. */
  compact: boolean
}) {
  const t = useTranslations('games.mots-codes')
  const row = compact ? 1.95 : 2.75
  const nameRem = tvFit(players.map((p) => p.name), 9.5, compact ? 1.375 : 1.875, 1.25)
  return (
    <aside
      className={cn(
        'mt-3 flex w-[14rem] shrink-0 flex-col self-start overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-coal bg-sheet',
        highlighted && 'ring-[0.375rem] ring-chip-blue'
      )}
    >
      <div className={cn('border-b-[0.1875rem] border-coal px-4 text-center', compact ? 'pb-1.5 pt-2.5' : 'pb-3 pt-4', TEAM[team])}>
        <p className="truncate py-0.5 font-poster text-[2rem] leading-none">
          <span aria-hidden className="mr-1.5 text-[1.5rem]">{TEAM_GLYPH[team]}</span>
          {team === 'gold' ? t('lobby.teamGold') : t('lobby.teamRed')}
        </p>
        {remaining !== null && (
          <>
            <p className={cn('font-poster tabular-nums', compact ? 'text-[4rem]' : 'text-[7rem]', 'leading-[0.85]')}>{remaining}</p>
            <p className="mt-1 text-xl font-bold leading-tight">{t('game.tvRemaining')}</p>
          </>
        )}
      </div>
      <ul className="flex flex-col px-3 py-1">
        {players.map((p) => (
          <li
            key={p.id}
            className={cn('flex min-w-0 items-center gap-2 font-poster', p.leftAt && 'text-ink/60')}
            style={{ height: `${row}rem` }}
          >
            <span className="flex w-6 shrink-0 justify-center" aria-hidden>
              {p.isSpymaster && <KeyRound className="h-6 w-6" strokeWidth={2.6} />}
            </span>
            <span className="min-w-0 truncate py-[0.08em] leading-none" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
          </li>
        ))}
      </ul>
    </aside>
  )
}

export function TvMotsCodes({ room, state }: { room: TvRoomDto; state: MCClientView }) {
  const t = useTranslations('games.mots-codes.game')
  const finished = state.phase === 'finished'
  const playing = state.phase === 'clue' || state.phase === 'guess'
  const totalPhaseMs = state.phase === 'clue' ? MC_CLUE_MS : MC_GUESS_MS
  const teamName = (team: MCTeam) => (team === 'gold' ? t('teamGold') : t('teamRed'))
  const activeMaster = state.players.find((p) => p.team === state.activeTeam && p.isSpymaster)
  const leftPlayer = playing ? state.players.find((p) => !p.isBot && p.leftAt) : undefined
  const compact = (['gold', 'red'] as const).some((team) => state.players.filter((p) => p.team === team).length > 9)

  const column = (team: MCTeam) => (
    <TeamColumn
      team={team}
      players={state.players.filter((p) => p.team === team)}
      remaining={state.phase === 'countdown' ? null : state.remaining[team]}
      highlighted={(playing && state.activeTeam === team) || (finished && state.winnerTeam === team)}
      compact={compact}
    />
  )

  let banner: ReactNode
  if (finished) {
    banner = (
      <div className="flex shrink-0 flex-col items-center gap-1 text-center">
        <h2 className="font-poster text-[5rem] leading-[0.95]">
          {state.winnerTeam ? t('victory.teamWins', { team: teamName(state.winnerTeam) }) : t('victory.tie')}
        </h2>
        {state.loseReason === 'assassin' && <p className="text-2xl font-bold text-pop">{t('victory.assassin')}</p>}
        <TvRematch room={room} votes={state.rematchVotes} />
      </div>
    )
  } else {
    const clueRem = state.clue ? tvFit(state.clue.word.toUpperCase(), 25, 5, 2.5) : 5
    banner = (
      <div className="flex shrink-0 flex-col gap-2.5 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-4 pt-3">
        <div className="flex items-center gap-5">
          <p className={cn('shrink-0 rounded-full border-[0.1875rem] border-coal px-4 py-0.5 text-xl font-bold', TEAM[state.activeTeam])}>
            {state.phase === 'clue'
              ? t('phaseClue', { team: teamName(state.activeTeam) })
              : t('phaseGuess', { team: teamName(state.activeTeam) })}
          </p>
          <TvClock endsAt={state.phaseEndsAt} totalMs={totalPhaseMs} dangerMs={15_000} />
        </div>
        {state.phase === 'guess' && state.clue ? (
          <div className="flex min-w-0 items-center justify-center gap-5">
            <span className="min-w-0 truncate py-[0.06em] font-poster uppercase leading-none" style={{ fontSize: `${clueRem}rem` }}>
              {state.clue.word}
            </span>
            <span
              className={cn(
                'grid h-[4.5rem] min-w-[4.5rem] shrink-0 place-items-center rounded-full border-[0.1875rem] border-coal px-3 font-poster text-[3.25rem] leading-none tabular-nums',
                TEAM[state.activeTeam]
              )}
            >
              {state.clue.count}
            </span>
            <span className="shrink-0 text-2xl font-bold">{t('guessesLeft', { count: state.guessesLeft })}</span>
          </div>
        ) : (
          <p className="text-balance text-center font-poster text-[3rem] leading-none">
            {state.phase === 'guess'
              ? t('waitingGuess', { team: teamName(state.activeTeam) })
              : t('waitingClue', { name: activeMaster?.name ?? '—', team: teamName(state.activeTeam) })}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 gap-5 px-6 pb-5 pt-3">
      {column('gold')}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        {state.phase === 'countdown' ? (
          <TvCountdown title={t('countdown.title')} endsAt={state.phaseEndsAt} max={Math.ceil(MC_COUNTDOWN_MS / 1000)} />
        ) : (
          <>
            {banner}
            {leftPlayer?.leftAt && (
              <TvNotice className="self-center">
                <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
                  {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
                </PhaseCountdown>
              </TvNotice>
            )}
            <div className="grid min-h-0 flex-1 grid-cols-5 grid-rows-5 gap-2.5">
              {state.tiles.map((tile, i) => {
                const known = tile.revealed || finished
                return (
                  <div
                    key={i}
                    className={cn(
                      'relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-2xl border-[0.1875rem] px-2 text-center font-poster uppercase leading-none',
                      tileFace(tile, finished)
                    )}
                    // 7,4 rem utiles par tuile : la césure n'existe pas sur les télés, le mot doit tenir entier.
                    style={{ fontSize: `${tvFit(tile.word.toUpperCase(), 6.4, 2.5, 1.125)}rem` }}
                  >
                    {known && tile.kind === 'assassin' && <Skull aria-hidden className="absolute left-1.5 top-1.5 h-5 w-5" />}
                    {known && (tile.kind === 'gold' || tile.kind === 'red') && (
                      <span aria-hidden className="absolute left-2 top-1.5 text-xl leading-none">{TEAM_GLYPH[tile.kind]}</span>
                    )}
                    {tile.word}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
      {column('red')}
    </div>
  )
}
