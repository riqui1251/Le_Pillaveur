"use client"

import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { DIL_VOTE_MS, type DilClientView, type DilPlayerView } from '@/lib/dilemmes/engine'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { typeset } from '@/i18n/typography'
import { cn } from '@/lib/utils'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { TvClock, TvCountdown, TvNotice, TvPill, TvRematch, TvSeats, tvFit } from './tv-shared'

/** À partir de là, le libellé d'un « Tu préfères » révélé rétrécit : la place va aux pseudos (16 votants max). */
const CROWDED_SIDE = 7

/** Corps d'un choix pendant le vote : ~36 rem de large sur trois lignes au plus. */
function choiceSize(length: number): string {
  if (length <= 24) return 'text-[5rem]'
  if (length <= 48) return 'text-[4rem]'
  if (length <= 80) return 'text-[3.25rem]'
  return 'text-[2.75rem]'
}

/** Corps de la question : 74 rem de large, trois lignes au plus ; plus bas au bilan et sur une grande table à désigner. */
function promptSize(length: number, small: boolean): string {
  if (small) return length <= 70 ? 'text-[3.25rem]' : 'text-[2.75rem]'
  if (length <= 50) return 'text-[5.5rem]'
  if (length <= 90) return 'text-[4.25rem]'
  return 'text-[3.5rem]'
}

/**
 * DILEMMES sur grand écran : ce que tous les téléphones montrent — carte,
 * manche, chrono, qui a déjà voté (jamais QUOI avant la révélation, la vue TV
 * n'a que `hasVoted`), puis les camps révélés avec les pseudos, et la consigne
 * à boire hors mode Soft.
 */
export function TvDilemmes({ room, state }: { room: TvRoomDto; state: DilClientView }) {
  const t = useTranslations('games.dilemmes.game')
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const card = state.card
  const reveal = state.phase === 'reveal' ? state.lastReveal ?? [] : []
  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: DilPlayerView) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const active = state.players.filter((p) => !p.leftAt)
  const votedCount = active.filter((p) => p.hasVoted).length

  if (state.phase === 'countdown') {
    return <TvCountdown title={t('countdown.title')} hint={t('countdown.hint')} endsAt={state.phaseEndsAt} />
  }

  if (state.phase === 'finished') {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-12 text-center">
        <h2 className="text-balance font-poster text-[7rem] leading-[0.88]">{t('finished.title')}</h2>
        <p className="max-w-[60rem] text-balance text-3xl font-bold leading-snug">{t('finished.subtitle')}</p>
        <TvRematch room={room} votes={state.rematchVotes} />
      </div>
    )
  }

  const isReveal = state.phase === 'reveal'
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const votersOf = (choice: string) => reveal.filter((r) => r.choice === choice)
  // Les deux camps gardent le même corps, même quand un seul est bondé.
  const crowded = card?.kind === 'prefer' && Math.max(votersOf('A').length, votersOf('B').length) >= CROWDED_SIDE
  const bigTable = active.length > 12

  const choiceCard = (choice: 'A' | 'B', label: string) => {
    const voters = votersOf(choice)
    const pct = Math.round((voters.length / (reveal.length || 1)) * 100)
    return (
      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-col items-center justify-center rounded-[1.75rem] border-[0.1875rem] border-coal px-6 text-center text-cream',
          choice === 'A' ? 'bg-suit-red' : 'bg-chip-blue',
          isReveal ? 'gap-3 py-4' : 'min-h-[13rem] py-6'
        )}
      >
        {isReveal && <span className={cn('font-poster', crowded ? 'text-[5rem]' : 'text-[7rem]', 'leading-[0.8] tabular-nums')}>{pct} %</span>}
        <p
          className={cn(
            'max-w-full text-balance break-words font-poster',
            !isReveal ? choiceSize(label.length) : crowded ? 'text-[2.125rem]' : 'text-[2.75rem]',
            'leading-[0.95]'
          )}
        >
          {label}
        </p>
        {isReveal && voters.length > 0 && (
          <ul className="flex max-w-full flex-wrap justify-center gap-2">
            {voters.map((r) => (
              <li
                key={r.voterId}
                className="min-w-0 max-w-full truncate rounded-full border-[0.125rem] border-coal bg-carton px-3.5 py-0.5 text-xl font-bold leading-snug text-coal"
              >
                {nameOf(r.voterId)}
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  const whoCols = active.length <= 4 ? 2 : active.length <= 9 ? 3 : 4
  const whoTiles = () => {
    const tiles = active.map((p) => ({ p, votes: votersOf(p.id).length }))
    if (isReveal) tiles.sort((a, b) => b.votes - a.votes)
    const top = tiles.reduce((m, x) => Math.max(m, x.votes), 0)
    const nameRem = tvFit(active.map((p) => p.name), 74 / whoCols - 6, 2.75)
    return (
      <ul className={cn('grid gap-x-4', bigTable ? 'gap-y-4' : 'gap-y-5')} style={{ gridTemplateColumns: `repeat(${whoCols}, minmax(0, 1fr))` }}>
        {tiles.map(({ p, votes }) => {
          const designated = isReveal && top > 0 && votes === top
          return (
            <li
              key={p.id}
              className={cn(
                'relative flex min-w-0 items-center gap-3 rounded-2xl border-[0.1875rem] px-4',
                bigTable ? 'h-[4.25rem]' : 'h-[4.75rem]',
                designated
                  ? 'border-coal bg-suit-red text-cream'
                  : !isReveal && p.hasVoted
                    ? 'border-coal bg-gold text-coal'
                    : isReveal && votes === 0
                      ? 'border-line/40 text-ink/70'
                      : 'border-line bg-sheet'
              )}
            >
              <span aria-hidden className="w-11 shrink-0 text-center text-[2.25rem] leading-none">
                <PlayerAvatarGlyph value={iconOf(p)} />
              </span>
              <span className="min-w-0 flex-1 truncate py-[0.08em] font-poster leading-none" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
              {/* Pastilles en coin, hors du flux : le pseudo garde toute la largeur de la tuile (4 colonnes à 16). */}
              {isReveal ? (
                votes > 0 && (
                  <span className="absolute -right-2 -top-3 flex h-12 min-w-[3rem] items-center justify-center rounded-full border-[0.1875rem] border-coal bg-gold px-2 font-poster text-[2rem] leading-none text-coal tabular-nums">
                    {votes}
                  </span>
                )
              ) : (
                p.hasVoted && (
                  <span className="absolute -right-2 -top-3 flex h-10 w-10 items-center justify-center rounded-full border-[0.1875rem] border-coal bg-emerald-600 text-cream">
                    <Check aria-hidden className="h-6 w-6" strokeWidth={4} />
                  </span>
                )
              )}
            </li>
          )
        })}
      </ul>
    )
  }

  const prompt = !card
    ? ''
    : card.kind === 'prefer'
      ? t('preferPrompt')
      : `${card.kind === 'never' ? t('neverPrompt') : t('whoPrompt')} ${typeset(card.text)}`

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
      <div className="flex shrink-0 items-center gap-5">
        <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
          {t('round', { n: state.round + 1, total: state.totalRounds })}
        </span>
        {card && <TvPill>{t(`kinds.${card.kind}`)}</TvPill>}
        {state.phase === 'vote' ? (
          <>
            <TvClock endsAt={state.phaseEndsAt} totalMs={DIL_VOTE_MS} dangerMs={8_000} />
            <span className="flex shrink-0 items-center gap-2 font-poster text-[2.5rem] leading-none tabular-nums text-emerald-600">
              <Check aria-hidden className="h-8 w-8" strokeWidth={4} />
              {votedCount}/{active.length}
            </span>
          </>
        ) : (
          <span className="flex-1 text-right font-poster text-[3rem] leading-none text-pop">{t('phaseReveal')}</span>
        )}
      </div>

      {leftPlayer?.leftAt && (
        <TvNotice className="self-center">
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </TvNotice>
      )}

      <div className="flex min-h-0 flex-1 flex-col justify-center gap-6">
        {/* Au reveal d'un « Tu préfères », l'invite (déjà dans le bandeau) cède sa place aux pseudos des deux camps. */}
        {card && !(isReveal && card.kind === 'prefer') && (
          <p className={cn('line-clamp-3 shrink-0 text-balance text-center font-poster', promptSize(prompt.length, isReveal || (card.kind === 'who' && bigTable)), 'leading-[0.95]')}>
            {prompt}
          </p>
        )}
        {card?.kind === 'prefer' && (
          <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-5">
            {choiceCard('A', typeset(card.a))}
            <span aria-hidden className="self-center font-poster text-[2.75rem] leading-none text-pop">
              {t('or')}
            </span>
            {choiceCard('B', typeset(card.b))}
          </div>
        )}
        {card?.kind === 'never' && (
          <div className="grid min-h-0 grid-cols-2 items-stretch gap-6">
            {choiceCard('A', t('neverDid'))}
            {choiceCard('B', t('neverNever'))}
          </div>
        )}
        {card?.kind === 'who' && whoTiles()}
      </div>

      {state.phase === 'vote' && card?.kind !== 'who' && (
        <TvSeats
          seats={state.players.map((p) => ({
            id: p.id,
            name: p.name,
            icon: <PlayerAvatarGlyph value={iconOf(p)} />,
            done: p.hasVoted,
            away: Boolean(p.leftAt),
          }))}
        />
      )}
      {state.phase === 'vote' && card?.kind === 'who' && (
        <p className="shrink-0 text-center text-2xl font-bold">{t('votePrompt')}</p>
      )}
      {isReveal && !soft && (
        <p className="shrink-0 text-center font-poster text-[3rem] leading-none text-pop">
          {card?.kind === 'who' ? t('whoDrinks') : t('minorityDrinks')}
        </p>
      )}
    </div>
  )
}
