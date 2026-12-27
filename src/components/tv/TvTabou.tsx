"use client"

import type { ReactNode } from 'react'
import { Ban, Check, Mic, SkipForward, type LucideIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { TABOU_BOT_DESCRIBER_ROUND_MS, TABOU_COUNTDOWN_MS, TABOU_ROUND_MS, type TabouClientView, type TabouPlayerView, type TabouTeam } from '@/lib/tabou/engine'
import { cn } from '@/lib/utils'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { TvCountdown, TvNotice, TvRematch, TvTimeBar, tvFit } from './tv-shared'

const TEAM: Record<TabouTeam, string> = {
  A: 'bg-chip-blue text-cream',
  B: 'bg-suit-red text-cream',
}

/**
 * TABOU VOCAL sur grand écran : les deux équipes en colonnes (score, joueurs,
 * décrivant marqué), la phase au centre. Les devineurs regardent la télé :
 * JAMAIS le mot en cours ni ses tabous (la vue spectateur ne les porte pas),
 * seul le mot du bilan devient public, comme sur les téléphones.
 */
export function TvTabou({ room, state }: { room: TvRoomDto; state: TabouClientView }) {
  const t = useTranslations('games.tabou.game')
  const describer = state.players.find((p) => p.id === state.describerId)
  const describing = state.phase === 'describing'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'

  let center: ReactNode
  if (state.phase === 'finished') {
    // Fin sans que la cible soit atteinte : partie arrêtée faute de joueurs.
    const targetReached = state.scores.A >= state.targetScore || state.scores.B >= state.targetScore
    center = (
      <>
        <h2 className="text-balance break-words font-poster text-[5.5rem] leading-[0.88]">
          {state.winnerTeam === 'A'
            ? t('victory.teamAWin')
            : state.winnerTeam === 'B'
              ? t('victory.teamBWin')
              : t('victory.draw')}
        </h2>
        {!targetReached && <TvNotice>{t('victory.stopped')}</TvNotice>}
        <TvRematch room={room} votes={state.rematchVotes} />
      </>
    )
  } else if (state.phase === 'countdown') {
    center = (
      <TvCountdown title={t('countdown.title')} hint={t('countdown.hint')} endsAt={state.phaseEndsAt} max={TABOU_COUNTDOWN_MS / 1000} />
    )
  } else if (state.phase === 'roundEnd') {
    center = (
      <>
        <p className="font-poster text-[3rem] leading-none text-pop">{t('roundEnd.title')}</p>
        {state.lastRoundWord && (
          <div className="max-w-full rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-8 pb-4 pt-3">
            <p className="text-2xl font-bold">{t('roundEnd.wordWasLabel')}</p>
            <p className="text-balance break-words font-poster text-[5rem] leading-[0.95]">{state.lastRoundWord.word}</p>
          </div>
        )}
        <div className="grid w-full grid-cols-3 divide-x-[0.125rem] divide-dashed divide-line/40">
          <RoundStat icon={Check} value={state.roundStats.found} label={t('roundEnd.found')} className="text-emerald-600" />
          <RoundStat icon={SkipForward} value={state.roundStats.passed} label={t('roundEnd.passed')} />
          <RoundStat icon={Ban} value={state.roundStats.taboo} label={t('roundEnd.taboo')} className="text-red-300" />
        </div>
      </>
    )
  } else {
    // La barre part de la durée à l'ouverture de la manche (pleine, ou
    // écourtée côté moteur). États d'avant ce champ : seul un décrivant bot
    // l'écourtait, et le temps restant fait foi — un décrivant devenu bot en
    // pleine manche figeait le chiffre sur « 5 » jusqu'aux dernières secondes.
    const roundTotalMs = (leftMs: number) =>
      state.roundMs ??
      (describer?.isBot && leftMs <= TABOU_BOT_DESCRIBER_ROUND_MS + 2_000
        ? TABOU_BOT_DESCRIBER_ROUND_MS
        : TABOU_ROUND_MS)
    const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
    // Même repli que la barre pour les états d'avant `roundMs`.
    const shortRound =
      (state.roundMs ?? (describer?.isBot ? TABOU_BOT_DESCRIBER_ROUND_MS : TABOU_ROUND_MS)) < TABOU_ROUND_MS
    const notices = Number(shortRound) + Number(Boolean(leftPlayer))
    center = (
      <>
        <p className="text-2xl font-bold text-pop">{t('phaseDescribing')}</p>
        <p className="line-clamp-2 shrink-0 text-balance break-words font-poster text-[4.5rem] leading-[0.95]">
          {describer ? t('describerIs', { name: describer.name }) : t('phaseDescribing')}
        </p>
        {describer && (
          <p className={cn('rounded-full border-[0.1875rem] border-coal px-6 pb-1 pt-1.5 font-poster text-[2.25rem] leading-none', TEAM[describer.team])}>
            {describer.team === 'A' ? t('teamA') : t('teamB')}
          </p>
        )}
        {state.phaseEndsAt !== null && (
          <PhaseCountdown endsAt={state.phaseEndsAt} tickMs={400}>
            {({ leftMs, seconds }) => (
              <div className="flex w-full flex-col items-center gap-5">
                <span
                  className={cn(
                    'font-poster',
                    notices === 0 ? 'text-[13rem]' : notices === 1 ? 'text-[11rem]' : 'text-[7.5rem]',
                    'leading-[0.8] tabular-nums',
                    leftMs < 15_000 && 'text-red-300'
                  )}
                >
                  {Math.min(roundTotalMs(leftMs) / 1000, seconds)}
                </span>
                <div className="flex w-full">
                  <TvTimeBar timeLeftMs={leftMs} totalMs={roundTotalMs(leftMs)} dangerMs={15_000} />
                </div>
              </div>
            )}
          </PhaseCountdown>
        )}
        {shortRound && <TvNotice>{t('shortRound')}</TvNotice>}
        {/* Affiché même en manche écourtée : quand un départ dans chaque équipe
            les écourte toutes, c'est le seul endroit où la TV dit qui est
            attendu, et pour combien de temps encore. */}
        {leftPlayer?.leftAt && (
          <TvNotice>
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </TvNotice>
        )}
      </>
    )
  }

  const column = (team: TabouTeam) => (
    <TeamColumn
      team={team}
      label={team === 'A' ? t('teamA') : t('teamB')}
      score={state.scores[team]}
      target={state.targetScore}
      players={state.players.filter((p) => p.team === team)}
      describerId={describing ? state.describerId : null}
      highlighted={state.phase === 'finished' ? state.winnerTeam === team : describing && describer?.team === team}
      iconOf={iconOf}
    />
  )

  return (
    <div className="flex min-h-0 flex-1 gap-8 px-6 pb-5 pt-3">
      {column('A')}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-5 text-center">{center}</div>
      {column('B')}
    </div>
  )
}

function RoundStat({ icon: Icon, value, label, className }: { icon: LucideIcon; value: number; label: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-2 px-4', className)}>
      <span className="font-poster text-[6.5rem] leading-[0.8] tabular-nums">{value}</span>
      <span className="flex items-center gap-2 text-2xl font-bold">
        <Icon aria-hidden className="h-7 w-7" strokeWidth={3} />
        {label}
      </span>
    </div>
  )
}

function TeamColumn({
  team,
  label,
  score,
  target,
  players,
  describerId,
  highlighted,
  iconOf,
}: {
  team: TabouTeam
  label: string
  score: number
  target: number
  players: TabouPlayerView[]
  describerId: string | null
  highlighted: boolean
  iconOf: (p: TabouPlayerView) => string
}) {
  // Jusqu'à 8 joueurs par équipe ; une petite équipe garde de grandes rangées.
  const roomy = players.length <= 4
  const nameRem = tvFit(players.map((p) => p.name), describerId ? 11.75 : 14.5, roomy ? 2.5 : 2)
  return (
    <section
      className={cn(
        'mt-3 flex max-h-full min-h-0 w-[21rem] shrink-0 flex-col self-center overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-coal bg-sheet',
        highlighted && 'ring-[0.375rem] ring-gold'
      )}
    >
      <div className={cn('flex shrink-0 items-end justify-between gap-3 border-b-[0.1875rem] border-coal px-5 pb-3.5 pt-4', TEAM[team])}>
        <h2 className="min-w-0 truncate py-[0.08em] font-poster text-[2.5rem] leading-none">{label}</h2>
        <p className="shrink-0 whitespace-nowrap font-poster tabular-nums">
          <span className="text-[5.5rem] leading-[0.75]">{score}</span>
          <span className="text-[2.25rem] leading-none">/{target}</span>
        </p>
      </div>
      <ul className="flex min-h-0 flex-col">
        {players.map((p) => {
          const isDescriber = p.id === describerId
          return (
            <li
              key={p.id}
              className={cn(
                'flex min-w-0 items-center gap-3 border-t-[0.125rem] border-dashed border-line/30 px-5 font-poster first:border-t-0',
                roomy ? 'h-[4.5rem]' : 'h-[3.4rem]',
                isDescriber && 'bg-gold text-coal',
                p.leftAt && 'text-ink/60'
              )}
            >
              <span aria-hidden className="w-10 shrink-0 text-center text-[2rem] leading-none">
                <PlayerAvatarGlyph value={iconOf(p)} />
              </span>
              <span className="min-w-0 flex-1 truncate py-[0.08em] leading-none" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
              {isDescriber && <Mic aria-hidden className="h-8 w-8 shrink-0" strokeWidth={2.4} />}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
