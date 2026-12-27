"use client"

import type { ReactNode } from 'react'
import { AlertTriangle, Check, RotateCcw } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { textWidth } from '@/lib/moods/lettering'
import {
  pbcContestThreshold,
  PBC_WRITE_MS,
  type PbcClientView,
  type PbcRevealCell,
  type PbcState,
} from '@/lib/petit-bac/engine'
import { useDeadline } from '@/hooks/useDeadline'
import { cn } from '@/lib/utils'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { TvPodium } from './TvPodium'
import { TvClock, TvCountdown, TvNotice, TvSeats, tvFit } from './tv-shared'

type Player = PbcClientView['players'][number]

/**
 * PETIT BAC sur grand écran : la lettre en géant et la progression des copies
 * pendant l'écriture (jamais les réponses : la vue spectateur ne les porte
 * qu'au reveal), puis la grille de comptage joueur × catégorie et le classement.
 */
export function TvPetitBac({ room, state }: { room: TvRoomDto; state: PbcClientView }) {
  const t = useTranslations('games.petit-bac.game')
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const stopUnlocked = useDeadline(state.stopAt)
  // Même bandeau que les téléphones, limité à la fenêtre de retour probable.
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const returnWindowClosed = useDeadline(leftPlayer?.leftAt ? leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS : null)
  const leftBanner =
    leftPlayer && state.phase !== 'finished' && !returnWindowClosed ? (
      <TvNotice className="self-center">{t('leftTable', { name: leftPlayer.name })}</TvNotice>
    ) : null

  if (state.phase === 'finished') return <Finished room={room} state={state} iconOf={iconOf} />

  if (state.phase === 'countdown') {
    return (
      <TvCountdown
        kicker={t('round', { n: state.round + 1, total: state.totalRounds })}
        title={t('countdown.title')}
        hint={t('countdown.hint')}
        endsAt={state.phaseEndsAt}
      />
    )
  }

  if (state.phase === 'reveal' && state.revealGrid) {
    return <Reveal state={state} iconOf={iconOf} banner={leftBanner} />
  }

  const active = state.players.filter((p) => !p.leftAt)
  const submittedCount = active.filter((p) => p.hasSubmitted).length
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—'
  const labels = state.categories.map((cat) => t(`categories.${cat}`))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 px-6 pb-5 pt-3">
      <div className="flex shrink-0 items-center gap-6">
        <p className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
          {t('round', { n: state.round + 1, total: state.totalRounds })}
        </p>
        <TvClock endsAt={state.phase === 'write' ? state.phaseEndsAt : null} totalMs={PBC_WRITE_MS} dangerMs={15_000} />
      </div>
      {leftBanner}

      <div className="flex min-h-0 flex-1 items-center justify-center gap-10">
        <span
          className={cn(
            'flex shrink-0 items-center justify-center rounded-[2.5rem] border-[0.25rem] border-coal bg-gold font-poster text-coal',
            // Au-delà de 12, la bande des joueurs passe sur trois rangées : la lettre lui laisse la hauteur.
            active.length > 12 ? 'h-[17rem] w-[17rem] text-[16rem]' : 'h-[20rem] w-[20rem] text-[19rem]',
            'leading-[0.8]'
          )}
        >
          {state.letter}
        </span>
        <div className="flex min-w-0 max-w-[50rem] flex-1 flex-col gap-4">
          <ul className="rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-7 py-1.5">
            {labels.map((label, i) => (
              <li
                key={state.categories[i]}
                className="truncate border-t-[0.125rem] border-dashed border-line/40 py-1.5 font-poster leading-[1.05] first:border-t-0"
                style={{ fontSize: `${tvFit(labels, 44, 2.75, 1.75)}rem` }}
              >
                {label}
              </li>
            ))}
          </ul>
          <div className="flex min-w-0 items-center gap-5">
            {state.phase === 'flush' ? (
              <>
                <span className="line-clamp-2 min-w-0 flex-1 text-balance font-poster text-[2.75rem] leading-[0.95] text-pop">
                  {state.stopperId ? t('stopBy', { name: nameOf(state.stopperId) }) : t('flushHint')}
                </span>
                <span className="flex shrink-0 items-center gap-2 font-poster text-[2.75rem] leading-none tabular-nums text-emerald-600">
                  <Check className="h-9 w-9" strokeWidth={3.5} aria-hidden />
                  {submittedCount}/{active.length}
                </span>
              </>
            ) : state.stopAt !== null && !stopUnlocked ? (
              <span className="min-w-0 font-poster text-[2.75rem] leading-none">
                <PhaseCountdown endsAt={state.stopAt}>{({ seconds }) => t('stopLocked', { seconds })}</PhaseCountdown>
              </span>
            ) : (
              <span className="line-clamp-2 min-w-0 flex-1 text-balance text-3xl font-bold leading-tight">{t('countdown.hint')}</span>
            )}
          </div>
        </div>
      </div>

      <TvSeats
        // L'avis de départ prend la hauteur des noms : au-delà d'une rangée, ils cèdent leur place aux icônes.
        compact={leftBanner !== null && active.length > 6}
        seats={active.map((p) => ({
          id: p.id,
          name: p.name,
          icon: <PlayerAvatarGlyph value={iconOf(p)} />,
          done: state.phase === 'flush' && p.hasSubmitted,
        }))}
      />
    </div>
  )
}

/** Marges de la grille, en rem : le reste de la toile (77) se partage entre les catégories. */
const SCORE_W = 8.5
const CELL_PAD = 1.5

/**
 * Corps d'une réponse de la grille : le mot le plus long doit tenir dans sa
 * colonne, sinon il se couperait en plein milieu (« Madagas / car »), les télés
 * n'ayant pas de césure. Deux lignes quand la rangée est assez haute.
 */
function answerRem(answer: string, room: number, rowRem: number): number {
  const oneLine = room / Math.max(0.1, textWidth(answer))
  const single = Math.min(2.25, rowRem * 0.74, oneLine)
  if (rowRem < 3) return Math.max(1.25, single)
  const longest = Math.max(0.1, ...answer.split(/\s+/).map(textWidth))
  return Math.max(1.25, single, Math.min(rowRem * 0.42, room / longest))
}

function Reveal({
  state,
  iconOf,
  banner,
}: {
  state: PbcClientView
  iconOf: (p: Player) => string
  banner: ReactNode
}) {
  const t = useTranslations('games.petit-bac.game')
  const grid = state.revealGrid ?? []
  const rowIds = grid[0]?.map((c) => c.playerId) ?? []
  const rows = rowIds
    .map((id, r) => ({ player: state.players.find((p) => p.id === id), cells: grid.map((col) => col[r]) }))
    .filter((row): row is { player: Player; cells: PbcRevealCell[] } => Boolean(row.player))
  // La grille du moteur ne garde que les joueurs actifs : un parti garde sa ligne
  // de score en bas, comme dans les totaux des téléphones.
  const absent = state.players.filter((p) => !rowIds.includes(p.id))
  // Le seuil de la vue spectateur compte TOUS les joueurs (personne n'est
  // exclu du vote) : celui d'une case exclut son propriétaire, comme sur les téléphones.
  const thresholdFor = (targetId: string) =>
    pbcContestThreshold({ players: state.players } as unknown as PbcState, targetId)
  const tooFewToContest = rowIds.length > 0 && rowIds.every((id) => thresholdFor(id) === null)
  const totalOf = (p: Player) => p.total + (state.roundTotals?.[p.id] ?? 0)
  const best = Math.max(0, ...state.players.map(totalOf))

  const rowCount = rows.length + absent.length
  const compact = rowCount > 8
  const rowRem = Math.min(4.5, (32 - (banner ? 3.5 : 0) - (tooFewToContest ? 3 : 0)) / rowCount)
  const nameW = compact ? 12.5 : 15
  const columnRem = (77 - 2.375 - nameW - SCORE_W) / Math.max(1, state.categories.length) - CELL_PAD
  const nameRem = tvFit(state.players.map((p) => p.name), nameW - 3.25, Math.min(2.125, rowRem * 0.74), 1.25)
  const labels = state.categories.map((cat) => t(`categories.${cat}`))
  const labelRem = tvFit(labels.flatMap((label) => label.split(/\s+/)), columnRem + 0.5, 1.875, 1.25)
  const line = 'border-t-[0.125rem] border-dashed border-line/40'

  const nameCell = (player: Player, dim: boolean) => (
    <div key={`${player.id}-name`} className={cn('flex min-w-0 items-center gap-2.5 pr-3 font-poster leading-none', line, dim && 'text-ink/60')}>
      <span aria-hidden className="w-7 shrink-0 text-center text-2xl"><PlayerAvatarGlyph value={iconOf(player)} /></span>
      <span className="min-w-0 truncate py-[0.08em]" style={{ fontSize: `${nameRem}rem` }}>{player.name}</span>
    </div>
  )
  const scoreCell = (player: Player) => {
    const total = totalOf(player)
    return (
      <div key={`${player.id}-score`} className={cn('flex min-w-0 items-center justify-end gap-3 font-poster leading-none tabular-nums', line)}>
        <span className="text-[1.5rem]">+{state.roundTotals?.[player.id] ?? 0}</span>
        <span
          className={cn('min-w-[3rem] text-right', total === best && best > 0 && 'text-pop')}
          style={{ fontSize: `${Math.min(2.75, rowRem * 0.92)}rem` }}
        >
          {total}
        </span>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-4 px-6 pb-5 pt-3">
      {banner}
      <div
        className="grid min-h-0 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-4 pb-1"
        style={{
          gridTemplateColumns: `${nameW}rem repeat(${labels.length}, minmax(0, 1fr)) ${SCORE_W}rem`,
          gridTemplateRows: `auto repeat(${rowCount}, minmax(0, ${rowRem}rem))`,
        }}
      >
        <div className="flex min-w-0 items-center gap-3 py-2">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-[0.1875rem] border-coal bg-gold font-poster text-[3rem] leading-none text-coal">
            {state.letter}
          </span>
          <span className="min-w-0 truncate text-xl font-bold">
            {t('round', { n: state.round + 1, total: state.totalRounds })}
          </span>
        </div>
        {labels.map((label, i) => (
          <p
            key={state.categories[i]}
            className="line-clamp-2 self-center text-balance pl-3 pr-1 font-poster leading-[0.95] text-pop"
            style={{ fontSize: `${labelRem}rem` }}
          >
            {label}
          </p>
        ))}
        <span aria-hidden />

        {rows.map(({ player, cells }) => {
          const threshold = thresholdFor(player.id)
          return [
            nameCell(player, false),
            ...cells.map((cell, c) => {
              const answer = cell.answer.trim()
              const contested = cell.contestCount > 0 && !cell.rejected
              const marks = 2.25 + (contested ? 3.5 : cell.rejected ? 2 : 0)
              return (
                <div key={`${player.id}-${c}`} className={cn('flex min-w-0 items-center gap-1.5 overflow-hidden pl-3 pr-1', line)}>
                  <span
                    className={cn(
                      'min-w-0 flex-1',
                      !answer
                        ? 'truncate text-xl font-medium'
                        : cn('py-[0.08em] font-poster leading-[0.95]', compact ? 'truncate' : 'line-clamp-2 break-words'),
                      cell.rejected && 'line-through decoration-suit-red decoration-[0.1875rem]'
                    )}
                    style={answer ? { fontSize: `${answerRem(answer, columnRem - marks, rowRem)}rem` } : undefined}
                  >
                    {answer || t('empty')}
                  </span>
                  {cell.rejected ? (
                    <AlertTriangle className="h-6 w-6 shrink-0 text-suit-red" strokeWidth={2.4} aria-hidden />
                  ) : (
                    contested && (
                      <span className="flex shrink-0 items-center gap-1 rounded-full border-[0.125rem] border-line px-2 text-xl font-bold leading-snug tabular-nums">
                        {threshold !== null ? `${cell.contestCount}/${threshold}` : cell.contestCount}
                      </span>
                    )
                  )}
                  <span
                    className={cn(
                      'flex shrink-0 items-center justify-center rounded-full border-[0.125rem] font-poster leading-none tabular-nums',
                      compact ? 'h-6 w-6 text-xl' : 'h-9 w-9 text-[1.625rem]',
                      cell.points === 2 && 'border-coal bg-gold text-coal',
                      cell.points === 1 && 'border-coal bg-chip-blue text-cream',
                      cell.points === 0 && 'border-transparent'
                    )}
                  >
                    {cell.points}
                  </span>
                </div>
              )
            }),
            scoreCell(player),
          ]
        })}

        {absent.map((player) => [
          nameCell(player, true),
          <div
            key={`${player.id}-absent`}
            aria-hidden
            className={cn('flex min-w-0 items-center pl-3 text-xl', line)}
            style={{ gridColumn: `span ${labels.length}` }}
          >
            —
          </div>,
          scoreCell(player),
        ])}
      </div>
      {tooFewToContest && (
        <p className="shrink-0 text-balance text-center text-2xl font-bold">{t('contestTooFewPlayers')}</p>
      )}
    </div>
  )
}

function Finished({ room, state, iconOf }: { room: TvRoomDto; state: PbcClientView; iconOf: (p: Player) => string }) {
  const t = useTranslations('games.petit-bac.game')
  const tTv = useTranslations('tv')
  const ranking = [...state.players].sort((a, b) => b.total - a.total)
  // Le DTO de la TV ne dit pas qui est encore à la table (pas de `present`) : un
  // total « x/y » différerait de celui des téléphones. La TV montre QUI veut rejouer.
  const votes = new Set(state.rematchVotes ?? [])
  const voterCount = state.players.filter((p) => votes.has(p.id)).length

  return (
    <TvPodium
      room={room}
      title={t('finished.title')}
      subtitle={t('finished.subtitle')}
      rows={ranking.map((p) => ({
        id: p.id,
        position: ranking.findIndex((q) => q.total === p.total) + 1,
        icon: <PlayerAvatarGlyph value={iconOf(p)} />,
        name: p.name,
        note: votes.has(p.id) ? <RotateCcw className="h-6 w-6" strokeWidth={2.6} aria-hidden /> : undefined,
        value: p.total,
      }))}
      rematch={
        voterCount > 0 ? (
          <p className="flex shrink-0 items-center gap-3 text-2xl font-bold">
            <RotateCcw className="h-7 w-7 shrink-0" strokeWidth={2.6} aria-hidden />
            {tTv('rematchPending')} <span className="tabular-nums">{voterCount}</span>
          </p>
        ) : null
      }
    />
  )
}
