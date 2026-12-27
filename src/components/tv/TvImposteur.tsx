"use client"

import { useEffect, useState } from 'react'
import { Check, Pencil, Skull } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { textWidth } from '@/lib/moods/lettering'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import {
  IMPOSTEUR_CLUE_MS,
  IMPOSTEUR_REVEAL_MS,
  IMPOSTEUR_VOTE_MS,
  imposteurCitedClue,
  type ImposteurClientView,
  type ImposteurPlayerView,
  type ImposteurSpeech,
} from '@/lib/imposteur/engine'
import { cn } from '@/lib/utils'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { BotSpeechFeed } from '@/components/online/bot-speech/BotSpeechFeed'
import { genreOf, genreOfId, type LineTranslator } from '@/components/online/bot-speech/bot-speech-feed'
import { TvClock, TvCountdown, TvNotice, TvPill, TvRematch, tvFit, tvFitBox } from './tv-shared'

/** Au-delà, la liste des indices passe sur deux colonnes pour tenir en hauteur (16 joueurs max). */
const ONE_COLUMN_MAX = 8
/** Même seuil que l'avertissement anti-AFK des téléphones (ImposteurOnline). */
const AFK_WARN_AFTER_MS = ONLINE_REPLACE_GRACE_MS - 60_000

type Afk = { name: string; endsAt: number }

/**
 * Avertissement anti-AFK des téléphones : le joueur humain au tour n'a pas
 * donné son indice depuis le dernier changement de version. Compté depuis
 * l'horloge de l'écran, comme chaque téléphone le compte depuis la sienne.
 */
function useAfkWarning(room: TvRoomDto, state: ImposteurClientView): Afk | null {
  const target = state.players.find((p) => p.id === room.currentTurnUserId)
  const watchable = Boolean(
    state.phase === 'clue' &&
      target &&
      !target.isBot &&
      !target.leftAt &&
      state.players.some((p) => !p.isBot && !p.leftAt && p.id !== target.id)
  )
  const [endsAt, setEndsAt] = useState<number | null>(null)
  useEffect(() => {
    setEndsAt(null)
    if (!watchable) return
    const startedAt = Date.now()
    const timer = setTimeout(() => setEndsAt(startedAt + ONLINE_REPLACE_GRACE_MS), AFK_WARN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [room.stateVersion, watchable])
  return watchable && target && endsAt !== null ? { name: target.name, endsAt } : null
}

/**
 * L'IMPOSTEUR sur grand écran : ce que tous les téléphones montrent — manche,
 * phase et chrono, indices de la manche (et ceux des manches passées), qui a
 * voté, paroles, révélation avec le décompte — JAMAIS les mots des vivants (la
 * vue TV est neutre). Révélation complète à la fin de partie seulement.
 */
export function TvImposteur({ room, state }: { room: TvRoomDto; state: ImposteurClientView }) {
  const t = useTranslations('games.imposteur.game')
  const { mode } = useAmbianceMode()
  const afk = useAfkWarning(room, state)
  const soft = mode === 'soft'
  const nameOf = (id: string | null | undefined) =>
    state.players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'

  if (state.phase === 'finished') {
    return <Finished room={room} state={state} soft={soft} iconOf={iconOf} />
  }

  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const banners = <Banners leftPlayer={leftPlayer} afk={afk} />

  if (state.phase === 'countdown') {
    return (
      <TvCountdown title={t('countdown.title')} hint={t('countdown.hint')} endsAt={state.phaseEndsAt}>
        {banners}
      </TvCountdown>
    )
  }

  const reveal = state.lastReveal
  const activeId = state.phase === 'clue' ? state.clueOrder[state.clueTurnIdx] ?? null : null
  const active = state.players.find((p) => p.id === activeId)
  const totalPhaseMs =
    state.phase === 'clue' ? IMPOSTEUR_CLUE_MS : state.phase === 'vote' ? IMPOSTEUR_VOTE_MS : IMPOSTEUR_REVEAL_MS
  const alive = state.players.filter((p) => !p.eliminated)
  const votedCount = alive.filter((p) => p.hasVoted).length
  // À 9 joueurs et plus, la consigne passe en tête de la colonne des paroles :
  // la hauteur qu'elle libère sert aux lignes sur deux niveaux (nom, indice).
  const twoCols = state.clueOrder.length > ONE_COLUMN_MAX
  const tr: LineTranslator = {
    has: (key) => t.has(key),
    format: (key, values) => t(key, values),
  }
  const speechValues = (sp: ImposteurSpeech) => ({
    clue: imposteurCitedClue(state.clues, sp.targetId, sp.round),
  })
  const prompt = state.phase === 'vote' ? t('votePrompt') : t('turnOf', { name: nameOf(activeId) })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
      {/* Manche + phase + chrono */}
      <div className="flex shrink-0 items-center gap-5">
        <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">{t('round', { n: state.round })}</span>
        <TvPill>
          {state.phase === 'clue' && t('phaseClue')}
          {state.phase === 'vote' && t('phaseVote')}
          {state.phase === 'reveal' && t('phaseReveal')}
        </TvPill>
        <TvClock endsAt={state.phaseEndsAt} totalMs={totalPhaseMs} dangerMs={10_000} />
        {state.phase === 'vote' && (
          <span className="flex shrink-0 items-center gap-2 font-poster text-[2.5rem] leading-none tabular-nums text-emerald-600">
            <Check aria-hidden className="h-8 w-8" strokeWidth={4} />
            {votedCount}/{alive.length}
          </span>
        )}
      </div>

      {state.phase === 'reveal' && reveal ? (
        <>
          {banners}
          <RevealHero state={state} soft={soft} nameOf={nameOf} />
        </>
      ) : (
        <>
          {/* La seule chose à lire d'un coup d'œil : qui parle, ou le vote en cours. */}
          {!twoCols && (
            <p className="flex shrink-0 items-center justify-center gap-4 text-center font-poster leading-none" style={{ fontSize: `${tvFit(prompt, 68, 4.5, 2.5)}rem` }}>
              {active && <span className="shrink-0" aria-hidden><PlayerAvatarGlyph value={iconOf(active)} /></span>}
              <span className="min-w-0">{prompt}</span>
            </p>
          )}

          <div className="flex min-h-0 flex-1 gap-6">
            <ClueBoard state={state} activeId={activeId} iconOf={iconOf} twoCols={twoCols} />
            <aside className="flex min-h-0 w-[26rem] shrink-0 flex-col gap-4">
              {twoCols && (
                <p className="shrink-0 text-balance break-words font-poster leading-[0.95]" style={{ fontSize: `${tvFitBox(prompt, 26, 8, 3.5, 2, 0.95)}rem` }}>
                  {prompt}
                </p>
              )}
              {banners}
              {state.phase === 'vote' && <p className="shrink-0 text-center text-2xl font-bold">{t('spectatorVote')}</p>}
              {/* Seul le fil est rogné, par le haut : les plus vieilles bulles partent d'abord. */}
              <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
                <BotSpeechFeed
                  speeches={state.speech ?? []}
                  round={state.round}
                  players={state.players}
                  iconOf={iconOf}
                  variant="tv"
                  tr={tr}
                  feedAria={t('feedAria')}
                  valuesOf={speechValues}
                />
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}

/** Bandeaux « joueur parti » et « joueur inactif », comme sur les téléphones. */
function Banners({
  leftPlayer,
  afk,
}: {
  leftPlayer: ImposteurPlayerView | undefined
  afk: Afk | null
}) {
  const t = useTranslations('games.imposteur.game')
  if (!leftPlayer?.leftAt && !afk) return null
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      {leftPlayer?.leftAt && (
        <TvNotice>
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </TvNotice>
      )}
      {afk && (
        <TvNotice>
          <PhaseCountdown endsAt={afk.endsAt}>
            {({ seconds }) => t('afkWarning', { name: afk.name, seconds })}
          </PhaseCountdown>
        </TvNotice>
      )}
    </div>
  )
}

/** Indices de la manche dans l'ordre de parole, avec ceux des manches passées et le « a voté ». */
function ClueBoard({
  state,
  activeId,
  iconOf,
  twoCols,
}: {
  state: ImposteurClientView
  activeId: string | null
  iconOf: (p: ImposteurPlayerView) => string
  twoCols: boolean
}) {
  const rows = state.clueOrder
    .map((pid) => state.players.find((p) => p.id === pid))
    .filter((p): p is ImposteurPlayerView => Boolean(p))
  const rowCount = twoCols ? Math.ceil(rows.length / 2) : rows.length
  const currentClues = state.clues.filter((c) => c.round === state.round)
  const nameRem = tvFit(rows.map((p) => p.name), 13, 2.25, 1.5)

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col justify-center">
      <ul
        className={cn(
          'grid grid-flow-col rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-4 py-2',
          twoCols ? 'grid-cols-2 gap-x-6' : 'grid-cols-1'
        )}
        // Remplissage par colonne : l'ordre de parole se lit de haut en bas.
        style={{ gridTemplateRows: `repeat(${rowCount}, auto)` }}
      >
        {rows.map((p, idx) => {
          const clue = currentClues.find((c) => c.playerId === p.id)
          const past = twoCols
            ? []
            : state.clues.filter((c) => c.playerId === p.id && c.round < state.round)
          const isActive = p.id === activeId
          const voted = state.phase === 'vote' && p.hasVoted
          const text = clue ? `« ${clue.text} »` : ''
          const memo = past.map((c) => `« ${c.text} »`).join(', ')
          const clueContent = clue ? (
            text
          ) : isActive ? (
            <Pencil aria-hidden className="inline h-7 w-7 motion-safe:animate-pulse" strokeWidth={2.6} />
          ) : (
            ' '
          )
          return (
            <li
              key={p.id}
              className={cn(
                'flex min-w-0 items-center',
                twoCols ? 'h-[3.6rem] gap-3 px-2' : 'h-[3.4rem] gap-4 px-3',
                isActive
                  ? 'rounded-xl bg-gold text-coal'
                  : idx % rowCount > 0 && 'border-t-[0.125rem] border-dashed border-line/40',
                p.eliminated && 'text-ink/60'
              )}
            >
              <span className="w-9 shrink-0 text-center text-3xl leading-none" aria-hidden>
                <PlayerAvatarGlyph value={iconOf(p)} />
              </span>
              {twoCols ? (
                // Nom au-dessus de l'indice : l'indice garde toute la largeur de la carte.
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xl font-semibold leading-[1.15]">{p.name}</p>
                  <p className="truncate font-poster leading-[1.1]" style={{ fontSize: `${tvFit(text, 17, 1.875, 1.375)}rem` }}>{clueContent}</p>
                </div>
              ) : (
                <>
                  <span className="w-[13rem] shrink-0 truncate font-poster leading-[1.1]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
                  {/* L'aide-mémoire ne s'affiche qu'entier : trois lettres et « … » n'aident personne. */}
                  <span className={cn('min-w-0 truncate font-poster text-[2.25rem] leading-[1.1]', !isActive && 'text-pop')}>{clueContent}</span>
                  {memo && textWidth(text) * 2.25 + memo.length * 0.62 <= 27 && (
                    <span className="min-w-0 truncate text-xl font-medium">{memo}</span>
                  )}
                </>
              )}
              {voted && <Check aria-hidden className="ml-auto h-8 w-8 shrink-0 text-emerald-600" strokeWidth={4} />}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Révélation du voté : nom, mot, camp, gorgées et décompte public. */
function RevealHero({
  state,
  soft,
  nameOf,
}: {
  state: ImposteurClientView
  soft: boolean
  nameOf: (id: string | null | undefined) => string
}) {
  const t = useTranslations('games.imposteur.game')
  const reveal = state.lastReveal
  if (!reveal) return null
  const genre = genreOfId(state.players, reveal.eliminatedId)
  const tally = Object.entries(reveal.tally).sort((a, b) => b[1] - a[1])
  const title = reveal.eliminatedId
    ? t('reveal.outTitle', { name: nameOf(reveal.eliminatedId), genre })
    : reveal.tie
      ? t('reveal.tieTitle')
      : t('reveal.noVote')

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 text-center">
      <h2 className="text-balance break-words font-poster leading-[0.9]" style={{ fontSize: `${tvFitBox(title, 74, 11, 6.5, 3, 0.9)}rem` }}>
        {title}
      </h2>
      {reveal.eliminatedId ? (
        <>
          <p className="max-w-full truncate text-4xl font-bold">
            {t('reveal.outWord', { word: reveal.word ?? '—', genre })}
          </p>
          <p
            className={cn(
              'max-w-full text-balance rounded-[1.75rem] border-[0.1875rem] px-9 pb-3.5 pt-2.5 font-poster text-[3.5rem] leading-none',
              reveal.team === 'imposteur' ? 'border-coal bg-emerald-600 text-cream' : 'border-line bg-sheet'
            )}
          >
            {reveal.team === 'imposteur' ? t('reveal.wasImposteur', { genre }) : t('reveal.wasCivil', { genre })}
          </p>
          {!soft && reveal.sips > 0 && (
            <p className="font-poster text-[2.75rem] leading-none text-pop">
              {t('reveal.sips', { name: nameOf(reveal.eliminatedId), sips: reveal.sips })}
            </p>
          )}
        </>
      ) : (
        <p className="text-balance text-3xl font-bold">{t('reveal.tieMsg')}</p>
      )}
      {tally.length > 0 && (
        <ul className="flex max-w-full flex-wrap justify-center gap-3">
          {tally.map(([id, count]) => (
            <li
              key={id}
              className={cn(
                'flex min-w-0 max-w-[20rem] items-center gap-3 rounded-full border-[0.1875rem] px-4 py-0.5 text-xl font-bold',
                id === reveal.eliminatedId ? 'border-coal bg-gold text-coal' : 'border-line bg-sheet'
              )}
            >
              <span className="min-w-0 truncate">{nameOf(id)}</span>
              <span className="shrink-0 font-poster text-[1.75rem] leading-none tabular-nums">{count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Fin de partie : vainqueurs, les deux mots, et le camp de chacun. */
function Finished({
  room,
  state,
  soft,
  iconOf,
}: {
  room: TvRoomDto
  state: ImposteurClientView
  soft: boolean
  iconOf: (p: ImposteurPlayerView) => string
}) {
  const t = useTranslations('games.imposteur.game')
  const civilWon = state.winnerTeam === 'civil'
  // Un bot ne boit pas : la ligne des gorgées ne vise que des perdants humains (comme le téléphone).
  const humanLosers = state.players.some((p) => !p.isBot && p.team !== state.winnerTeam)
  const words = [
    { key: 'civil', label: t('victory.teamCivil', { genre: 'other' }), word: state.players.find((p) => p.team === 'civil')?.word },
    { key: 'imposteur', label: t('victory.teamImposteur', { genre: 'other' }), word: state.players.find((p) => p.team === 'imposteur')?.word },
  ]
  const players = [...state.players].sort(
    (a, b) => Number(b.team === 'imposteur') - Number(a.team === 'imposteur')
  )
  const title = civilWon ? t('victory.civilWin') : t('victory.imposteurWin')
  const cols = players.length <= 4 ? 1 : players.length <= 10 ? 2 : 3
  const perCol = Math.ceil(players.length / cols)

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-8 py-4">
      <div className="w-full text-center">
        <h2 className="text-balance break-words font-poster leading-[0.9]" style={{ fontSize: `${tvFitBox(title, 72, 6, 5.5, 3, 0.9)}rem` }}>{title}</h2>
        {!soft && humanLosers && (
          <p className="mt-2 text-3xl font-bold text-pop">{civilWon ? t('victory.civilDrinks') : t('victory.imposteurDrinks')}</p>
        )}
      </div>
      {/* Les deux mots de la partie, côte à côte : une paire longue (« contratto a tempo indeterminato ») se resserre. */}
      <div className="grid w-full max-w-[64rem] grid-cols-2 gap-5">
        {words.map(({ key, label, word }) =>
          word ? (
            <div
              key={key}
              className={cn(
                'min-w-0 rounded-[1.75rem] border-[0.1875rem] border-coal px-6 pb-4 pt-3 text-center',
                key === 'civil' ? 'bg-chip-blue text-cream' : 'bg-suit-red text-cream'
              )}
            >
              <p className="text-xl font-bold leading-tight">{label}</p>
              <p className="text-balance break-words font-poster leading-none" style={{ fontSize: `${tvFitBox(word, 27, 5, 3.75, 1.75)}rem` }}>{word}</p>
            </div>
          ) : null
        )}
      </div>
      <ul
        className={cn(
          'grid grid-flow-col gap-x-10 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 py-2',
          cols === 1 ? 'w-[44rem]' : 'w-full'
        )}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${perCol}, auto)` }}
      >
        {players.map((p, idx) => (
          <li
            key={p.id}
            className={cn(
              'flex h-[2.9rem] min-w-0 items-center gap-3 font-poster text-[1.875rem] leading-none',
              idx % perCol > 0 && 'border-t-[0.125rem] border-dashed border-line/40'
            )}
          >
            <span className="w-9 shrink-0 text-center" aria-hidden>
              <PlayerAvatarGlyph value={iconOf(p)} />
            </span>
            <span className="min-w-0 truncate py-[0.08em]">{p.name}</span>
            {p.eliminated && <Skull aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />}
            <span className={cn('ml-auto shrink-0 text-[1.5rem]', p.team === 'imposteur' ? 'text-red-300' : 'text-blue-600')}>
              {p.team === 'imposteur'
                ? t('victory.teamImposteur', { genre: genreOf(p) })
                : t('victory.teamCivil', { genre: genreOf(p) })}
            </span>
          </li>
        ))}
      </ul>
      <TvRematch room={room} votes={state.rematchVotes} />
    </div>
  )
}
