"use client"

import { Check, Pencil } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import {
  CROBARD_BOT_DRAWER_ROUND_MS,
  CROBARD_CHOOSING_MS,
  CROBARD_COUNTDOWN_MS,
  CROBARD_DRAWING_MS,
  type CrobardClientView,
  type CrobardPlayerView,
} from '@/lib/crobard/engine'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { PartyCanvas } from '@/components/online/PartyCanvas'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { cn } from '@/lib/utils'
import { TvPodium } from './TvPodium'
import { TvClock, TvCountdown, TvNotice, TvTimeBar, tvFit } from './tv-shared'

type RowTone = 'drawer' | 'found' | 'plain'

/**
 * Tableau des joueurs : une colonne jusqu'à 8, deux au-delà (16 au plus) —
 * hauteur comptée pour tenir sous la toile de 39 rem avec les noms longs.
 */
function PlayerBoard({
  players,
  toneOf,
  iconOf,
  wide = false,
}: {
  players: CrobardPlayerView[]
  toneOf: (p: CrobardPlayerView) => RowTone
  iconOf: (p: CrobardPlayerView) => string
  /** Au bilan, le tableau a l'écran pour lui : rangées plus hautes. */
  wide?: boolean
}) {
  const n = players.length
  const cols = n > 8 ? 2 : 1
  const rows = Math.ceil(n / cols)
  const height = Math.min(4, (wide ? 23 : 21.75) / rows)
  const tight = cols === 2 && !wide
  const nameRem = tvFit(players.map((p) => p.name), cols === 1 ? 17 : wide ? 9.4 : 7.9, Math.min(2.5, height * 0.6), 1.25)
  return (
    <ol
      className={cn('grid rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet py-2', tight ? 'gap-x-5 px-4' : 'gap-x-8 px-5')}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, ${height}rem)`, gridAutoFlow: 'column' }}
    >
      {players.map((p, i) => {
        const tone = toneOf(p)
        return (
          <li
            key={p.id}
            className={cn(
              'flex min-w-0 items-center border-line/30 font-poster',
              tight ? 'gap-2' : 'gap-3',
              i % rows > 0 && 'border-t-[0.125rem] border-dashed',
              tone === 'found' && 'text-emerald-600',
              p.leftAt && 'text-ink/60'
            )}
          >
            <span aria-hidden className={cn('flex shrink-0 justify-center', tight ? 'w-6 text-[1.5rem]' : 'w-8 text-[1.75rem]', 'leading-none')}>
              {tone === 'drawer' ? (
                <Pencil className={cn('text-pop', tight ? 'h-6 w-6' : 'h-7 w-7')} strokeWidth={2.6} />
              ) : tone === 'found' ? (
                <Check className={tight ? 'h-6 w-6' : 'h-7 w-7'} strokeWidth={4} />
              ) : (
                <PlayerAvatarGlyph value={iconOf(p)} />
              )}
            </span>
            <span className="min-w-0 flex-1 truncate py-[0.08em] leading-none" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
            <span className="shrink-0 leading-none tabular-nums" style={{ fontSize: `${Math.max(tight ? 1.5 : 1.75, nameRem)}rem` }}>{p.score}</span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * CROBARD sur grand écran. La vue reçue est celle du spectateur
 * (`toCrobardSpectatorView`) : jamais le mot ni les 3 choix, seulement les
 * traits (publics, le clou du spectacle), qui a trouvé, les scores et le mot
 * de la manche finie au bilan — comme sur chaque téléphone de devineur, qui
 * n'a aucune mise en scène : la TV suit l'état sans délai.
 */
export function TvCrobard({ room, state }: { room: TvRoomDto; state: CrobardClientView }) {
  const t = useTranslations('games.crobard.game')
  const players = state.players
  const ranking = [...players].sort((a, b) => b.score - a.score)
  const nameOf = (id: string | null | undefined) => players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const drawer = players.find((p) => p.id === state.drawerId)
  const roundLabel = t('round', { round: state.round, total: state.totalRounds })
  const toneOf = (p: CrobardPlayerView): RowTone =>
    p.id === state.drawerId ? 'drawer' : state.correctGuessers.includes(p.id) ? 'found' : 'plain'

  if (state.phase === 'finished') {
    return (
      <TvPodium
        room={room}
        votes={state.rematchVotes}
        title={t('victory.title', { name: nameOf(state.winnerId) })}
        rows={ranking.map((p, i) => ({
          id: p.id,
          position: i + 1,
          icon: <PlayerAvatarGlyph value={iconOf(p)} />,
          name: p.name,
          value: p.score,
        }))}
      />
    )
  }

  if (state.phase === 'countdown') {
    return (
      <TvCountdown title={t('countdown.title')} hint={t('countdown.hint')} endsAt={state.phaseEndsAt} max={CROBARD_COUNTDOWN_MS / 1000} />
    )
  }

  if (state.phase === 'roundEnd') {
    const word = state.lastRoundWord
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center gap-8 px-6 pb-5 pt-3">
        {state.strokes.length > 0 && (
          <div className="w-[38rem] shrink-0">
            <PartyCanvas strokes={state.strokes} readOnly className="w-full" />
          </div>
        )}
        <div className="flex min-w-0 max-w-[44rem] flex-1 flex-col justify-center gap-4">
          <div>
            <p className="font-poster text-[2.5rem] leading-none text-pop">{roundLabel}</p>
            {word && (
              <>
                <p className="mt-2 text-2xl font-bold">{t('roundEnd.wordLabel')}</p>
                <p className="break-words font-poster leading-[0.95]" style={{ fontSize: `${tvFit(word, state.strokes.length > 0 ? 32 : 42, 5.5, 3)}rem` }}>{word}</p>
              </>
            )}
          </div>
          <PlayerBoard players={ranking} toneOf={toneOf} iconOf={iconOf} wide />
        </div>
      </div>
    )
  }

  if (state.phase === 'choosing') {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-7 px-8 pb-5 pt-3 text-center">
        <p className="font-poster text-[3rem] leading-none text-pop">{roundLabel}</p>
        <p className="flex min-w-0 max-w-full flex-col items-center gap-3 text-3xl font-bold">
          {t.rich('choosing.waitingForName', {
            name: nameOf(state.drawerId),
            b: (chunks) => (
              <span className="flex min-w-0 max-w-full items-center gap-5 font-poster text-[6.5rem] leading-none">
                {drawer && (
                  <span aria-hidden className="shrink-0 text-[5rem]">
                    <PlayerAvatarGlyph value={iconOf(drawer)} />
                  </span>
                )}
                <span className="min-w-0 truncate py-[0.08em]">{chunks}</span>
              </span>
            ),
          })}
        </p>
        <div className="flex w-3/5 items-center">
          <TvClock endsAt={state.phaseEndsAt} totalMs={CROBARD_CHOOSING_MS} dangerMs={3_000} digits={false} />
        </div>
        <ul className="flex w-full flex-wrap justify-center gap-3">
          {ranking.map((p) => (
            <li
              key={p.id}
              className={cn(
                'flex min-w-0 items-center gap-2 rounded-full border-[0.1875rem] px-4 py-0.5 text-xl font-bold',
                p.leftAt ? 'border-line/40 text-ink/60' : p.id === state.drawerId ? 'border-coal bg-gold text-coal' : 'border-line bg-sheet'
              )}
            >
              <span aria-hidden className="shrink-0">
                <PlayerAvatarGlyph value={iconOf(p)} />
              </span>
              <span className="max-w-[12rem] truncate">{p.name}</span>
              <span className="shrink-0 font-poster text-[1.75rem] leading-none tabular-nums">{p.score}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  // La durée de la manche est fixée au départ (80 s, 5 s si un bot dessine) : un
  // dessinateur remplacé par un bot en cours de manche garde ses 80 s. La marge
  // absorbe le décalage d'horloge entre serveur et TV au départ d'une manche de bot.
  const roundTotalMs = (leftMs: number) =>
    drawer?.isBot && leftMs <= CROBARD_BOT_DRAWER_ROUND_MS + 2_000 ? CROBARD_BOT_DRAWER_ROUND_MS : CROBARD_DRAWING_MS
  const leftPlayer = players.find((p) => !p.isBot && p.leftAt)
  const guesserCount = players.filter((p) => p.id !== state.drawerId && !p.leftAt).length

  return (
    <div className="flex min-h-0 flex-1 gap-6 px-6 pb-5 pt-3">
      <div className="flex aspect-[4/3] h-full max-w-[60%] shrink-0 flex-col gap-3">
        {leftPlayer?.leftAt && (
          <TvNotice>
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </TvNotice>
        )}
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div className="flex aspect-[4/3] h-full max-w-full items-center">
            <PartyCanvas strokes={state.strokes} readOnly className="w-full" />
          </div>
        </div>
      </div>

      <aside className="mt-3 flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 items-end justify-between gap-3">
          <p className="truncate py-0.5 font-poster text-[2.5rem] leading-none">{roundLabel}</p>
          <p className="shrink-0 text-2xl font-bold text-emerald-600">
            {t('foundCount', { found: state.correctGuessers.length, total: guesserCount })}
          </p>
        </div>
        <div className="flex shrink-0 min-w-0 items-center gap-3 rounded-2xl border-[0.1875rem] border-coal bg-gold px-4 py-2.5 text-coal">
          <Pencil aria-hidden className="h-8 w-8 shrink-0" strokeWidth={2.6} />
          <span
            className="flex min-w-0 items-baseline gap-2 whitespace-nowrap font-poster leading-none"
            style={{ fontSize: `${tvFit(t.markup('drawerIs', { name: drawer?.name ?? '—', b: (chunks) => chunks }), 21, 2.75, 1.75)}rem` }}
          >
            {t.rich('drawerIs', {
              name: drawer?.name ?? '—',
              b: (chunks) => <span className="min-w-0 truncate py-[0.08em]">{chunks}</span>,
            })}
          </span>
        </div>
        {state.phaseEndsAt !== null && (
          <PhaseCountdown endsAt={state.phaseEndsAt} tickMs={400}>
            {({ leftMs }) => {
              const totalPhaseMs = roundTotalMs(leftMs)
              const ms = Math.min(totalPhaseMs, leftMs)
              return (
                <div className="flex shrink-0 items-center gap-4">
                  <TvTimeBar timeLeftMs={ms} totalMs={totalPhaseMs} dangerMs={15_000} />
                  <span className={cn('w-14 shrink-0 text-right font-poster text-[3.5rem] leading-[0.8] tabular-nums', ms < 15_000 && 'text-red-300')}>
                    {Math.ceil(ms / 1000)}
                  </span>
                </div>
              )
            }}
          </PhaseCountdown>
        )}
        <PlayerBoard players={ranking} toneOf={toneOf} iconOf={iconOf} />
      </aside>
    </div>
  )
}
