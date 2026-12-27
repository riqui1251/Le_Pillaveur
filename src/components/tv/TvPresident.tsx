"use client"

import { ChevronDown, ChevronsDown, Crown, Medal, type LucideIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName, type SpeechGenre } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { genreOf, genreOfId } from '@/components/online/bot-speech/bot-speech-feed'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import {
  preIsJoker,
  preRankOf,
  preSuitOf,
  PRE_RANKS,
  PRE_SUITS,
  PRE_TURN_MS,
  type PreClientView,
  type PrePlayerView,
  type PreTrickEntry,
} from '@/lib/president/engine'
import { cn } from '@/lib/utils'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { JokerFace } from '@/components/president/JokerFace'
import { TvPodium } from './TvPodium'
import { TvClock, TvCountdown, TvNotice, tvFit } from './tv-shared'

/**
 * PRÉSIDENT sur grand écran. Vue SPECTATEUR : les mains (et les cartes
 * échangées) n'y figurent pas — seulement les comptes, comme sur chaque
 * téléphone pour les mains adverses. Le tapis (dernier combo) au centre, la
 * table en colonne à droite, les plis précédents en bandeau.
 */

const ROLE_ICONS: Record<string, LucideIcon> = {
  president: Crown,
  vicePresident: Medal,
  viceTrou: ChevronDown,
  trou: ChevronsDown,
}

/** Plis précédents affichés : un bandeau d'une ligne, le reste est sur les téléphones. */
const HISTORY_SHOWN = 3

function isRed(card: number): boolean {
  if (preIsJoker(card)) return false
  const suit = PRE_SUITS[preSuitOf(card)]
  return suit === '♥' || suit === '♦'
}

function RoleIcon({ role, label, className }: { role: string; label?: string; className?: string }) {
  const Icon = ROLE_ICONS[role]
  if (!Icon) return null
  return <Icon className={cn('shrink-0', className)} strokeWidth={2.4} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}

/** Les cartes du dernier combo : jusqu'à quatre, à la taille d'une vraie table vue du canapé. */
function BigCard({ card }: { card: number }) {
  const joker = preIsJoker(card)
  const ink = isRed(card) ? 'text-suit-red' : 'text-coal'
  return (
    <div
      className="flex h-[13rem] w-[8.75rem] shrink-0 flex-col items-center justify-center rounded-[1.25rem] border-[0.1875rem] border-coal bg-carton"
    >
      {joker ? (
        <JokerFace className="h-[7.5rem] w-[7.5rem]" />
      ) : (
        <>
          <span className={cn('font-poster text-[6.5rem] leading-[0.9]', ink)}>{PRE_RANKS[preRankOf(card)]}</span>
          <span className={cn('text-[4rem] leading-none', ink)} aria-hidden>
            {PRE_SUITS[preSuitOf(card)]}
          </span>
        </>
      )}
    </div>
  )
}

/** Carte en ligne (historique) : petite plaque de carton, lisible à distance. */
function MiniCard({ card }: { card: number }) {
  return (
    <span
      className={cn(
        'inline-flex h-10 min-w-[2.75rem] items-center justify-center rounded-lg border-[0.125rem] border-coal bg-carton px-1.5 font-poster text-[1.75rem] leading-none',
        isRed(card) ? 'text-suit-red' : 'text-coal'
      )}
    >
      {preIsJoker(card) ? <JokerFace className="h-8 w-8" /> : `${PRE_RANKS[preRankOf(card)]}${PRE_SUITS[preSuitOf(card)]}`}
    </span>
  )
}

export function TvPresident({ room, state }: { room: TvRoomDto; state: PreClientView }) {
  const t = useTranslations('games.president.game')
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const nameOf = (id: string | null) => state.players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const roleLabel = (role: string, genre: SpeechGenre) =>
    role === 'president'
      ? t('roles.president', { genre })
      : role === 'trou'
        ? t('roles.trou')
        : role === 'vicePresident'
          ? t('roles.vicePresident', { genre })
          : t('roles.viceTrou')

  if (state.phase === 'countdown') {
    return <TvCountdown title={t('countdown.title')} hint={t('countdown.hint')} endsAt={state.phaseEndsAt} />
  }

  if (state.phase === 'interlude' || state.phase === 'finished') {
    return <Ranking room={room} state={state} soft={soft} iconOf={iconOf} roleLabel={roleLabel} nameOf={nameOf} />
  }

  const lastPlay = state.lastPlay
  // « Ou rien » : la dernière pose a égalé la précédente → rang verrouillé.
  const lockedRank =
    lastPlay && state.trickRun && state.trickRun.count > lastPlay.cards.length ? state.trickRun.rank : null
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const history = state.trickHistory ?? []
  const shownHistory = history.slice(-HISTORY_SHOWN).reverse()
  const current = state.players.find((p) => p.id === state.currentTurnId)
  const turn = t('turnOf', { name: nameOf(state.currentTurnId) })
  const many = state.players.length > 5
  const nameRem = tvFit(state.players.map((p) => p.name), 13.5, many ? 2.25 : 2.75)

  return (
    <div className="flex min-h-0 flex-1 gap-6 px-6 pb-5 pt-3">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 items-center gap-6">
          <p className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
            {t('manche', { n: state.manche + 1, total: state.totalManches })}
          </p>
          <TvClock endsAt={state.phaseEndsAt} totalMs={PRE_TURN_MS} dangerMs={8_000} />
        </div>

        {leftPlayer?.leftAt && (
          <TvNotice className="self-center">
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </TvNotice>
        )}

        <p className="flex min-w-0 shrink-0 items-center justify-center gap-4 font-poster leading-none" style={{ fontSize: `${tvFit(turn, 40, 4, 2)}rem` }}>
          {current && <span className="shrink-0" aria-hidden><PlayerAvatarGlyph value={iconOf(current)} /></span>}
          <span className="min-w-0 truncate py-[0.08em]">{turn}</span>
        </p>

        <div className="on-felt flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-coal bg-felt px-6 py-4 text-cream">
          {lastPlay ? (
            <>
              <div className="flex gap-4">
                {lastPlay.cards.map((card) => (
                  <BigCard key={card} card={card} />
                ))}
              </div>
              <div className="flex max-w-full items-center gap-5">
                <p className="min-w-0 truncate text-3xl font-bold">{t('lastPlayBy', { name: nameOf(lastPlay.playerId) })}</p>
                {lockedRank !== null && (
                  <p className="shrink-0 rounded-full border-[0.1875rem] border-coal bg-gold px-6 pb-1.5 pt-1 font-poster text-[2.75rem] leading-none text-coal">
                    {t('ouRien', { rank: PRE_RANKS[lockedRank] })}
                  </p>
                )}
              </div>
            </>
          ) : (
            <p className="text-balance text-center font-poster text-[6rem] leading-[0.9]">{t('freeTrick')}</p>
          )}
        </div>

        {shownHistory.length > 0 && (
          <div className="flex min-w-0 shrink-0 items-center gap-4 overflow-hidden">
            <p className="shrink-0 text-xl font-bold">{t('history.title', { count: history.length })}</p>
            {shownHistory.map((entry, i) => (
              <TrickChip key={history.length - i} entry={entry} players={state.players} iconOf={iconOf} />
            ))}
          </div>
        )}
      </div>

      <ul className="mt-3 flex w-[27rem] shrink-0 flex-col self-center overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet">
        {state.players.map((p) => {
          const outIdx = state.outOrder.indexOf(p.id)
          const active = state.currentTurnId === p.id
          return (
            <li
              key={p.id}
              className={cn(
                'flex min-w-0 items-center gap-3 border-t-[0.125rem] border-dashed border-line/40 px-5 font-poster leading-none first:border-t-0',
                many ? 'h-16' : 'h-[5.5rem]',
                p.leftAt ? 'text-ink/60' : active && 'bg-gold text-coal'
              )}
            >
              <span className="w-9 shrink-0 text-center text-3xl" aria-hidden>
                <PlayerAvatarGlyph value={iconOf(p)} />
              </span>
              <span className="min-w-0 flex-1 truncate py-[0.08em]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
              {p.role && <RoleIcon role={p.role} label={roleLabel(p.role, genreOf(p))} className="h-8 w-8" />}
              {outIdx !== -1 ? (
                <span className="w-[4.25rem] shrink-0 text-right text-[2.25rem] tabular-nums text-emerald-600">#{outIdx + 1}</span>
              ) : (
                <span className="flex w-[4.25rem] shrink-0 items-center justify-end gap-2 text-[2.25rem] tabular-nums">
                  {p.handCount}
                  <span aria-hidden className="h-8 w-[1.4rem] rounded-[0.3rem] border-[0.125rem] border-coal bg-suit-red" />
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Un pli terminé, résumé : qui l'a remporté, et avec quoi. */
function TrickChip({
  entry,
  players,
  iconOf,
}: {
  entry: PreTrickEntry
  players: PrePlayerView[]
  iconOf: (p: PrePlayerView) => string
}) {
  const winningPlay =
    [...entry.plays].reverse().find((pl) => pl.playerId === entry.winnerId) ?? entry.plays[entry.plays.length - 1]
  const winner = players.find((p) => p.id === (entry.winnerId ?? winningPlay?.playerId))
  return (
    <div className="flex min-w-0 shrink-0 items-center gap-1.5">
      {winner && (
        <span className="text-[2rem] leading-none" role="img" aria-label={winner.name}>
          <PlayerAvatarGlyph value={iconOf(winner)} />
        </span>
      )}
      {winningPlay?.cards.map((card) => (
        <MiniCard key={card} card={card} />
      ))}
    </div>
  )
}

/** Fin de manche (classement + échange automatique à venir) et fin de partie. */
function Ranking({
  room,
  state,
  soft,
  iconOf,
  roleLabel,
  nameOf,
}: {
  room: TvRoomDto
  state: PreClientView
  soft: boolean
  iconOf: (p: PrePlayerView) => string
  roleLabel: (role: string, genre: SpeechGenre) => string
  nameOf: (id: string | null) => string
}) {
  const t = useTranslations('games.president.game')
  const finished = state.phase === 'finished'
  const ranking = (state.lastRanking ?? []).filter((id) => state.players.some((p) => p.id === id))
  const len = ranking.length
  const roleAt = (i: number): string | null => {
    if (i === 0) return 'president'
    if (i === len - 1) return 'trou'
    if (len >= 4 && i === 1) return 'vicePresident'
    if (len >= 4 && i === len - 2) return 'viceTrou'
    return null
  }

  return (
    <TvPodium
      room={room}
      votes={finished ? state.rematchVotes : null}
      title={finished ? t('finished.title') : t('mancheEnd', { n: state.manche + 1 })}
      subtitle={
        finished && ranking[0]
          ? t('finished.subtitle', { name: nameOf(ranking[0]), genre: genreOfId(state.players, ranking[0]) })
          : undefined
      }
      rows={ranking.map((id, i) => {
        const p = state.players.find((x) => x.id === id)!
        const role = roleAt(i)
        return {
          id,
          position: i + 1,
          icon: <PlayerAvatarGlyph value={iconOf(p)} />,
          name: p.name,
          value: role && (
            <>
              <span className="text-[1.75rem]">{roleLabel(role, genreOf(p))}</span>
              <RoleIcon role={role} className="h-8 w-8" />
            </>
          ),
        }
      })}
    >
      <div className="flex shrink-0 items-baseline justify-center gap-12">
        {!soft && len > 1 && <p className="font-poster text-[3rem] leading-none">{t('trouDrinks')}</p>}
        {!finished && state.phaseEndsAt !== null && (
          <p className="font-poster text-[3rem] leading-none">
            {t('nextManche')}
            <PhaseCountdown endsAt={state.phaseEndsAt}>
              {({ seconds }) => <span className="ml-3 tabular-nums text-pop">{seconds}</span>}
            </PhaseCountdown>
          </p>
        )}
      </div>
      {!finished && <p className="max-w-[66rem] text-balance text-center text-xl font-semibold leading-snug">{t('exchangeInfo')}</p>}
    </TvPodium>
  )
}
