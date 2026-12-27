"use client"

import { type ComponentType, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Beer,
  Bird,
  Check,
  FlaskConical,
  Hourglass,
  Medal,
  Moon,
  Scale,
  Shield,
  Skull,
  Sparkles,
  Sun,
  Target,
  Wheat,
} from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { LG_SIPS_DEATH, type LGClientView, type LGRole } from '@/lib/loup-garou/engine'
import { lgPhaseDisplay } from '@/lib/loup-garou/phase-display'
import { Mascot } from '@/components/hub/moods/Mascot'
import { WolfIcon } from '@/components/icons/GameIcons'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { cn } from '@/lib/utils'
import { DebateFeed } from '@/components/online/loup-garou/DebateFeed'
import { lgPlayerIcon } from '@/components/online/loup-garou/debate-feed'
import { genreOf, genreOfId } from '@/components/online/bot-speech/bot-speech-feed'
import { TvClock, TvNotice, TvPill, TvRematch, tvFit, tvFitBox, tvMinutes } from './tv-shared'

/**
 * LOUP-GAROU sur grand écran, en paysage : à gauche l'annonce de la phase, à
 * droite le village (les morts barrés, leur rôle révélé). La nuit, tout
 * l'écran passe au bleu de l'affiche du jeu. La vue reçue est celle du
 * spectateur neutre : aucun rôle de vivant, aucune action de nuit, aucun vote
 * individuel, seulement ce que tous les téléphones affichent.
 */

type IconOf = (p: { id: string; name: string; isBot: boolean }) => string

/** Couleur de chaque rôle, foncée sur le papier : les mêmes que sur les téléphones. */
const ROLE_META: Record<LGRole, { Icon: ComponentType<{ className?: string }>; color: string }> = {
  loup: { Icon: WolfIcon, color: 'text-red-300' },
  voyante: { Icon: Sparkles, color: 'text-purple-300' },
  sorciere: { Icon: FlaskConical, color: 'text-emerald-300' },
  chasseur: { Icon: Target, color: 'text-amber-300' },
  salvateur: { Icon: Shield, color: 'text-cyan-300' },
  corbeau: { Icon: Bird, color: 'text-ink' },
  ancien: { Icon: Hourglass, color: 'text-orange-300' },
  villageois: { Icon: Wheat, color: 'text-sky-300' },
}

const PHASE_TOTAL_MS: Record<string, number> = {
  'reveal-role': 10_000,
  'mayor-election': 30_000,
  'night-guard': 25_000,
  'night-seer': 30_000,
  'night-raven': 25_000,
  'night-wolves': 45_000,
  'night-witch': 30_000,
  dawn: 10_000,
  'hunter-shot': 20_000,
  'day-vote': 60_000,
  'day-revote': 45_000,
}

/** Comme le téléphone : la révélation des rôles est déjà sous la lune. */
const NIGHT_PHASES = new Set(['reveal-role', 'night-guard', 'night-seer', 'night-raven', 'night-wolves', 'night-witch'])

/** La marque du Corbeau n'est publique que le jour, et ne pèse plus au revote. */
const RAVEN_PHASES = new Set(['dawn', 'day-debate', 'day-vote'])

/** Largeur de la colonne d'annonce, moins ce que prend le cadre d'un panneau. */
const PANEL_TEXT = 33

export function TvLoupGarou({ room, state }: { room: TvRoomDto; state: LGClientView }) {
  const t = useTranslations('games.loup-garou.game')
  const tc = useTranslations('common')
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const reduced = useReducedMotion()
  const iconOf: IconOf = (p) => lgPlayerIcon(p, room.members)

  if (state.phase === 'finished') return <Finished room={room} state={state} soft={soft} iconOf={iconOf} />

  const isNight = NIGHT_PHASES.has(state.phase)
  const phaseDisplay = lgPhaseDisplay(state, '')
  const isVote = state.phase === 'day-vote' || state.phase === 'day-revote'
  const totalPhaseMs = state.phase === 'day-debate' ? state.debateMs : PHASE_TOTAL_MS[state.phase] ?? 60_000
  const alive = state.players.filter((p) => p.alive)
  const nameOf = (id: string | null | undefined) => state.players.find((p) => p.id === id)?.name ?? '—'
  const genreOfPlayer = (id: string | null | undefined) => genreOfId(state.players, id)
  const roleName = (role: LGRole) => t(`roles.${role}.name`)
  const counted = isVote ? state.hasVoted : state.phase === 'mayor-election' ? state.hasVotedMayor : null

  // Une ligne au lieu de la phrase du téléphone, qui mangerait la hauteur du fil du débat.
  const ravenLine =
    state.ravenTargetId && RAVEN_PHASES.has(state.phase) ? (
      <TvNotice>
        <Bird aria-hidden className="mr-2 inline h-6 w-6 align-[-0.2em]" strokeWidth={2.4} />
        {t('ravenMarkLine', { name: nameOf(state.ravenTargetId) })}
      </TvNotice>
    ) : null

  let center: ReactNode = null
  if (isNight) {
    const dealing = state.phase === 'reveal-role'
    const title = dealing ? t('revealPrompt') : t('sleep')
    center = (
      <>
        <Mascot id="loup-garou" className="-mb-[4rem] -mt-[2rem] h-[19rem] w-[19rem] shrink-0" />
        <p className="text-balance font-poster leading-[0.9] text-gold" style={{ fontSize: `${tvFitBox(title, 37, 11, 6.5, 3, 0.9)}rem` }}>
          {title}
        </p>
        <p className="text-balance text-3xl font-bold">{dealing ? t('revealHint') : t('sleepHint')}</p>
      </>
    )
  } else if (state.phase === 'mayor-election') {
    const title = t('mayorTitle')
    center = (
      <>
        <Medal aria-hidden className="h-20 w-20" strokeWidth={1.8} />
        <p className="text-balance font-poster leading-[0.9]" style={{ fontSize: `${tvFitBox(title, 37, 15, 6.5, 3, 0.9)}rem` }}>{title}</p>
        <p className="text-balance text-3xl font-bold">{t('mayorNote')}</p>
      </>
    )
  } else if (state.phase === 'dawn') {
    const deaths = state.lastNightDeaths
    const titles = deaths.map((d) => t('deathTitle', { name: nameOf(d.playerId), genre: genreOfPlayer(d.playerId) }))
    const several = deaths.length > 1
    const titleRem = tvFitBox(deaths.length === 0 ? t('dawnNobody') : titles, PANEL_TEXT, several ? 12 / deaths.length : 15, several ? 4.75 : 6.5, 2.25, 0.92)
    center = (
      <>
        {deaths.length === 0 ? (
          <p
            className="flex min-h-[18rem] w-full items-center justify-center text-balance rounded-[1.75rem] border-[0.1875rem] border-coal bg-emerald-600 px-8 font-poster leading-[0.92] text-cream"
            style={{ fontSize: `${titleRem}rem` }}
          >
            {t('dawnNobody')}
          </p>
        ) : (
          <ul className="w-full rounded-[1.75rem] border-[0.1875rem] border-coal bg-coal px-8 text-cream">
            {deaths.map((d, idx) => {
              const { Icon } = ROLE_META[d.role]
              return (
                <li
                  key={d.playerId}
                  className={cn('flex flex-col items-center gap-3 border-t-[0.125rem] border-dashed border-cream/40 first:border-t-0', several ? 'py-4' : 'py-6')}
                >
                  <p className="text-balance break-words font-poster leading-[0.92]" style={{ fontSize: `${titleRem}rem` }}>{titles[idx]}</p>
                  <div className={cn('flex flex-wrap items-center justify-center gap-x-6', several ? 'gap-y-1' : 'gap-y-3')}>
                    <p className={cn('flex items-center gap-3 font-poster text-gold', several ? 'text-[2.125rem]' : 'text-[2.5rem]', 'leading-none')}>
                      <Icon aria-hidden className="h-[0.9em] w-[0.9em] shrink-0" />
                      {t('roleWas', { role: roleName(d.role) })}
                    </p>
                    {!soft && <p className="text-2xl font-bold">{`+${tc('sipsCount', { count: LG_SIPS_DEATH })}`}</p>}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {ravenLine}
        {state.elderAttackedRound === state.round && <TvNotice>{t('elderAttackedBanner')}</TvNotice>}
      </>
    )
  } else if (state.phase === 'hunter-shot') {
    const title = t('hunterWaiting', { name: nameOf(state.pendingHunterId), genre: genreOfPlayer(state.pendingHunterId) })
    center = (
      <div className="flex w-full flex-col items-center gap-6 rounded-[1.75rem] border-[0.1875rem] border-coal bg-suit-red px-8 py-10 text-cream">
        <motion.span
          aria-hidden
          className="inline-flex"
          animate={reduced ? undefined : { scale: [1, 1.15, 1] }}
          transition={reduced ? undefined : { repeat: Infinity, duration: 1.4 }}
        >
          <Target className="h-28 w-28" strokeWidth={2} />
        </motion.span>
        <p className="text-balance break-words font-poster leading-[0.92]" style={{ fontSize: `${tvFitBox(title, PANEL_TEXT, 14, 6.5, 2.5, 0.92)}rem` }}>
          {title}
        </p>
      </div>
    )
  } else if (state.phase === 'day-debate') {
    center = (
      <>
        <p className="shrink-0 font-poster leading-none" style={{ fontSize: `${tvFit(t('debatePrompt'), 37, 4.5, 2)}rem` }}>{t('debatePrompt')}</p>
        {ravenLine}
        <div className="flex min-h-0 w-full flex-1 flex-col justify-end overflow-hidden text-left">
          <DebateFeed
            speeches={state.debateSpeech}
            round={state.round}
            players={state.players}
            iconOf={iconOf}
            variant="tv"
          />
        </div>
        <TvPill>{t('skipToVote', { n: state.debateSkips.length, total: alive.length })}</TvPill>
      </>
    )
  } else if (isVote) {
    const revote = state.phase === 'day-revote'
    const candidates = state.revoteCandidates
      ? state.players.filter((p) => state.revoteCandidates?.includes(p.id))
      : null
    // Jusqu'à 10 ex-aequo (12 joueurs) : deux colonnes, puis trois.
    const cols = candidates && candidates.length > 6 ? 3 : 2
    const title = revote ? t('revotePrompt') : t('votePrompt')
    center = (
      <>
        <p className="text-balance font-poster leading-[0.9]" style={{ fontSize: `${tvFitBox(title, 37, candidates ? 10 : 18, candidates ? 5 : 6, 3, 0.9)}rem` }}>
          {title}
        </p>
        {candidates && (
          <ul className={cn('grid w-full shrink-0 gap-3', cols === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
            {candidates.map((p) => (
              <li
                key={p.id}
                className="flex min-w-0 items-center justify-center gap-3 rounded-2xl border-[0.1875rem] border-coal bg-suit-red px-3 py-2.5 font-poster leading-none text-cream"
                style={{ fontSize: `${tvFit(candidates.map((c) => c.name), cols === 3 ? 7.5 : 13, 2.5, 1.5)}rem` }}
              >
                <span aria-hidden className="shrink-0"><PlayerAvatarGlyph value={iconOf(p)} /></span>
                <span className="min-w-0 truncate py-[0.08em]">{p.name}</span>
              </li>
            ))}
          </ul>
        )}
        {revote && state.ravenTargetId ? <TvNotice>{t('ravenRevoteNotice')}</TvNotice> : ravenLine}
      </>
    )
  }

  const lastVote = state.lastVoteResult
  const lynched = lastVote?.eliminatedId ? genreOfPlayer(lastVote.eliminatedId) : null
  const reminders = [
    lastVote && !isVote
      ? {
          key: 'vote',
          Icon: Scale,
          text: lynched
            ? [
                t('lynchTitle', { name: nameOf(lastVote.eliminatedId), genre: lynched }),
                lastVote.role && t('roleWas', { role: roleName(lastVote.role) }),
              ].filter(Boolean).join('. ')
            : t('voteTieBanner'),
        }
      : null,
    state.mayorId && state.phase !== 'mayor-election'
      ? { key: 'maire', Icon: Medal, text: t('mayorBanner', { name: nameOf(state.mayorId), genre: genreOfPlayer(state.mayorId) }) }
      : null,
  ].filter((line) => line !== null)

  return (
    <div
      className={cn(
        // La nuit remonte derrière la frange du store.
        '-mt-[1.75rem] flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-[2.5rem]',
        isNight && 'on-felt on-night bg-paper text-cream'
      )}
    >
      <div className="flex shrink-0 items-center gap-5">
        <span className="flex shrink-0 items-center gap-3 font-poster text-[3rem] leading-none tabular-nums">
          {isNight ? (
            <Moon aria-hidden className="h-10 w-10 text-gold" strokeWidth={2.4} />
          ) : (
            <Sun aria-hidden className="h-10 w-10" strokeWidth={2.4} />
          )}
          {t(isNight ? 'roundNight' : 'roundDay', { n: Math.max(1, state.round) })}
        </span>
        <TvPill>{t(phaseDisplay.labelKey)}</TvPill>
        <TvClock
          endsAt={phaseDisplay.countdown ? state.phaseEndsAt : null}
          totalMs={totalPhaseMs}
          dangerMs={10_000}
          format={totalPhaseMs > 90_000 ? tvMinutes : undefined}
        />
        {counted && (
          <span className="flex shrink-0 items-center gap-2 font-poster text-[2.5rem] leading-none tabular-nums text-emerald-600">
            <Check aria-hidden className="h-8 w-8" strokeWidth={4} />
            {alive.filter((p) => counted[p.id]).length}/{alive.length}
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 gap-6">
        <motion.div
          key={phaseDisplay.screenKey}
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-5 text-center"
        >
          {center}
          {reminders.length > 0 && (
            <ul className="flex w-full shrink-0 flex-col items-center gap-1">
              {reminders.map(({ key, Icon, text }) => (
                <li key={key} className="flex max-w-full items-center gap-2.5 text-xl font-bold leading-snug">
                  <Icon aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />
                  <span className="line-clamp-2 min-w-0 text-balance">{text}</span>
                </li>
              ))}
            </ul>
          )}
        </motion.div>

        <Village state={state} soft={soft} iconOf={iconOf} />
      </div>
    </div>
  )
}

/**
 * Le village : une colonne jusqu'à 6 joueurs, deux au-delà (12 au maximum du
 * moteur). Une feuille de papier, même la nuit.
 */
function Village({ state, soft, iconOf }: { state: LGClientView; soft: boolean; iconOf: IconOf }) {
  const t = useTranslations('games.loup-garou.game')
  const count = state.players.length
  const cols = count > 6 ? 2 : 1
  const perCol = Math.ceil(count / cols)
  const isVote = state.phase === 'day-vote' || state.phase === 'day-revote'
  const nameRem = tvFit(state.players.map((p) => p.name), cols === 2 ? 9.5 : 17, cols === 2 ? 2 : 2.5, 1.5)

  return (
    <section
      className={cn(
        'on-paper flex shrink-0 flex-col self-center rounded-[1.75rem] border-[0.1875rem] border-coal bg-sheet px-4 pb-2 pt-4 text-ink',
        cols === 2 ? 'w-[37rem]' : 'w-[28rem]'
      )}
    >
      <h2 className="px-2 pb-2 font-poster text-[2.25rem] leading-none text-pop">
        {t('village', { alive: state.players.filter((p) => p.alive).length, total: count })}
      </h2>
      <ul
        className="grid grid-flow-col gap-x-4"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${perCol}, auto)` }}
      >
        {state.players.map((p, idx) => {
          const meta = p.role ? ROLE_META[p.role] : null
          const voted =
            p.alive &&
            ((isVote && state.hasVoted[p.id]) || (state.phase === 'mayor-election' && state.hasVotedMayor[p.id]))
          const ravenMarked = RAVEN_PHASES.has(state.phase) && state.ravenTargetId === p.id && p.alive
          const candidate = state.phase === 'day-revote' && Boolean(state.revoteCandidates?.includes(p.id))
          const hunter = state.phase === 'hunter-shot' && state.pendingHunterId === p.id
          const mayor = state.mayorId === p.id
          // Gorgées des morts seulement : chez un vivant, le +1 de potion de la
          // Sorcière (en pleine nuit) et le +3 des seuls loups quand un complice
          // est lynché trahiraient un rôle à tout le salon.
          const sips = !soft && !p.alive && p.sips > 0
          return (
            <li
              key={p.id}
              className={cn(
                'flex h-[4.25rem] min-w-0 items-center gap-2.5 px-2',
                candidate
                  ? 'rounded-xl bg-suit-red text-cream'
                  : hunter
                    ? 'rounded-xl bg-gold text-coal'
                    : idx % perCol > 0 && 'border-t-[0.125rem] border-dashed border-line/40'
              )}
            >
              <span aria-hidden className="flex w-9 shrink-0 justify-center text-3xl leading-none">
                {p.alive ? <PlayerAvatarGlyph value={iconOf(p)} /> : <Skull className="h-8 w-8" strokeWidth={2.2} />}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn('block truncate font-poster leading-[1.15]', !p.alive && !hunter && 'text-ink/70 line-through')}
                  style={{ fontSize: `${nameRem}rem` }}
                >
                  {p.name}
                </span>
                {(meta || mayor || ravenMarked) && (
                  <span className="flex min-w-0 items-center gap-3 text-xl font-bold leading-tight">
                    {p.role && meta && (
                      <span className={cn('flex min-w-0 items-center gap-1.5', !hunter && meta.color)}>
                        <meta.Icon aria-hidden className="h-6 w-6 shrink-0" />
                        <span className="truncate">{t(`roles.${p.role}.name`)}</span>
                      </span>
                    )}
                    {mayor && (
                      <span className="flex shrink-0 items-center gap-1" aria-label={t('mayorBadge', { genre: genreOf(p) })}>
                        <Medal aria-hidden className="h-6 w-6" strokeWidth={2.4} />
                        {!meta && t('mayorLabel', { genre: genreOf(p) })}
                      </span>
                    )}
                    {ravenMarked && (
                      <span
                        className="flex shrink-0 items-center gap-1 rounded-full border-[0.125rem] border-coal bg-gold px-2 leading-[1.1] text-coal"
                        aria-label={t('ravenMarkBadge', { genre: genreOf(p) })}
                      >
                        <Bird aria-hidden className="h-5 w-5" strokeWidth={2.4} />
                        +2
                      </span>
                    )}
                  </span>
                )}
              </span>
              {voted && (
                <Check aria-hidden className={cn('h-8 w-8 shrink-0', !candidate && 'text-emerald-600')} strokeWidth={4} />
              )}
              {sips && (
                <span className="flex shrink-0 items-center gap-1 font-poster text-[1.75rem] leading-none tabular-nums">
                  {p.sips}
                  <Beer aria-hidden className="h-6 w-6" strokeWidth={2.4} />
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Fin de partie : le camp gagnant, puis tous les rôles, morts barrés compris. */
function Finished({ room, state, soft, iconOf }: { room: TvRoomDto; state: LGClientView; soft: boolean; iconOf: IconOf }) {
  const t = useTranslations('games.loup-garou.game')
  const villageWon = state.winnerTeam === 'village'
  const title = villageWon ? t('victory.village') : t('victory.loups')
  const count = state.players.length
  const cols = count <= 5 ? 1 : 2
  const perCol = Math.ceil(count / cols)
  const roleRem = 1.875
  const nameRem = tvFit(state.players.map((p) => p.name), cols === 1 ? 24 : 15, 2.25, 1.5)

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-8 py-4">
      <div className="w-full text-center">
        <h2 className="text-balance break-words font-poster leading-[0.9]" style={{ fontSize: `${tvFitBox(title, 74, 7, 6.5, 3, 0.9)}rem` }}>{title}</h2>
        {!soft && <p className="mt-2 text-3xl font-bold text-pop">{villageWon ? t('victory.villageDrinks') : t('victory.loupsDrinks')}</p>}
      </div>
      <section className={cn('rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-2 pt-4', cols === 1 ? 'w-[50rem]' : 'w-full')}>
        <h3 className="pb-1.5 font-poster text-[2.25rem] leading-none text-pop">{t('victory.fullReveal')}</h3>
        <ul
          className="grid grid-flow-col gap-x-10"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${perCol}, auto)` }}
        >
          {state.players.map((p, idx) => {
            const meta = p.role ? ROLE_META[p.role] : null
            return (
              <li
                key={p.id}
                className={cn(
                  'flex h-[3.4rem] min-w-0 items-center gap-3 font-poster leading-none',
                  idx % perCol > 0 && 'border-t-[0.125rem] border-dashed border-line/40'
                )}
              >
                <span aria-hidden className="flex w-9 shrink-0 justify-center text-3xl"><PlayerAvatarGlyph value={iconOf(p)} /></span>
                <span className={cn('min-w-0 truncate py-[0.08em]', !p.alive && 'text-ink/70 line-through')} style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
                {!p.alive && <Skull aria-hidden className="h-7 w-7 shrink-0" strokeWidth={2.2} />}
                {state.mayorId === p.id && (
                  <Medal className="h-7 w-7 shrink-0" strokeWidth={2.2} aria-label={t('mayorBadge', { genre: genreOf(p) })} />
                )}
                {p.role && meta && (
                  <span className={cn('ml-auto flex shrink-0 items-center gap-2', meta.color)} style={{ fontSize: `${roleRem}rem` }}>
                    <meta.Icon aria-hidden className="h-7 w-7 shrink-0" />
                    {t(`roles.${p.role}.name`)}
                  </span>
                )}
                {!soft && (
                  <span className="flex w-[4.5rem] shrink-0 items-center justify-end gap-1.5 text-[1.875rem] tabular-nums">
                    {p.sips}
                    <Beer aria-hidden className="h-6 w-6" strokeWidth={2.4} />
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <TvRematch room={room} votes={state.rematchVotes} />
    </div>
  )
}
