"use client"

import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { typeset } from '@/i18n/typography'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import {
  BLUFF_POINTS_FOUND_REAL,
  BLUFF_POINTS_PER_FOOLED,
  BLUFF_SUBMIT_MS,
  BLUFF_VOTE_MS,
  type BluffClientView,
} from '@/lib/bluff/engine'
import { cn } from '@/lib/utils'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { TvPodium } from './TvPodium'
import { TvClock, TvCountdown, TvNotice, TvPill, TvSeats, tvFitBox } from './tv-shared'

type BluffPlayerView = BluffClientView['players'][number]
type BluffCandidate = NonNullable<BluffClientView['lastReveal']>['candidates'][number]

/** Largeur utile de l'écran et écart entre deux cartes, en rem. */
const STAGE_W = 77
const GAP = 0.75

/** Jusqu'à 17 propositions (16 bluffs et la vraie) sans défilement. */
function gridOf(count: number) {
  const cols = count <= 4 ? 2 : count <= 9 ? 3 : 4
  const rows = Math.max(1, Math.ceil(count / cols))
  return { cols, rows, width: (STAGE_W - GAP * (cols - 1)) / cols }
}

/** Un bluff aussi grand que sa carte le permet ; 60 signes sur une grande table finissent par « … » plutôt que rognés. */
function BluffText({ text, width, height, max, className }: { text: string; width: number; height: number; max: number; className?: string }) {
  const quoted = typeset(`« ${text} »`)
  const size = tvFitBox(quoted, width, height, max, 1.5)
  const lines = Math.floor(height / size + 0.05)
  return (
    <span
      className={cn(
        'min-w-0 break-words py-[0.08em] font-poster leading-none',
        lines <= 1 ? 'line-clamp-1' : lines === 2 ? 'line-clamp-2' : lines === 3 ? 'line-clamp-3' : 'line-clamp-4',
        className
      )}
      style={{ fontSize: `${size}rem` }}
    >
      {quoted}
    </span>
  )
}

/**
 * LE GRAND BLUFF sur grand écran. La vue reçue est celle du spectateur
 * (`toBluffSpectatorView`) : aucun bluff ni vote individuel avant le reveal,
 * propositions anonymes pendant le vote — exactement ce que voit chaque
 * téléphone. Le reveal n'a pas de mise en scène côté téléphone (affiché dès
 * l'état reçu) : la TV suit sans délai.
 */
export function TvBluff({ room, state }: { room: TvRoomDto; state: BluffClientView }) {
  const t = useTranslations('games.bluff.game')
  const reveal = state.lastReveal
  const players = state.players
  const nameOf = (id: string | null | undefined) => players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const iconOfId = (id: string) => {
    const p = players.find((x) => x.id === id)
    return iconOf({ id, name: p?.name ?? '', isBot: p?.isBot ?? false })
  }

  if (state.phase === 'finished') {
    const ranking = [...players].sort((a, b) => b.score - a.score)
    return (
      <TvPodium
        room={room}
        votes={state.rematchVotes}
        title={state.winnerId ? t('victory.winnerIs', { name: nameOf(state.winnerId) }) : t('victory.tie')}
        rows={ranking.map((p) => ({
          id: p.id,
          position: ranking.findIndex((q) => q.score === p.score) + 1,
          icon: <PlayerAvatarGlyph value={iconOf(p)} />,
          name: p.name,
          value: p.score,
        }))}
      />
    )
  }

  if (state.phase === 'countdown') {
    return <TvCountdown title={t('countdown.title')} hint={t('countdown.hint')} endsAt={state.phaseEndsAt} />
  }

  const phase = state.phase
  const doneOf = (p: BluffPlayerView) => (phase === 'submit' ? p.hasSubmitted : p.hasVoted)
  const leftPlayer = players.find((p) => !p.isBot && p.leftAt)
  const prompt = typeset(state.prompt ?? '')
  const cards = phase === 'vote' ? state.voteOptions?.length ?? 0 : phase === 'reveal' ? reveal?.candidates.length ?? 0 : 0
  // Grande table : la question, la consigne et la vraie réponse se serrent pour laisser la place aux cartes.
  const dense = cards > 9
  const promptRem =
    phase === 'submit'
      ? tvFitBox(prompt, 70, 14, 6, 2.5, 0.98)
      : tvFitBox(prompt, 74, dense ? 4.6 : 5.75, dense ? 2.5 : 3.5, 1.75, 0.98)
  const seats = players.map((p) => ({
    id: p.id,
    name: p.name,
    icon: <PlayerAvatarGlyph value={iconOf(p)} />,
    done: doneOf(p),
    away: Boolean(p.leftAt),
  }))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
      <div className="flex shrink-0 items-center gap-5">
        <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
          {t('round', { n: state.promptIdx + 1, total: state.totalRounds })}
        </span>
        {leftPlayer?.leftAt ? (
          <TvNotice>
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </TvNotice>
        ) : (
          <TvPill>
            {phase === 'submit' && t('phaseSubmit')}
            {phase === 'vote' && t(dense ? 'votePrompt' : 'phaseVote')}
            {phase === 'reveal' && t('phaseReveal')}
          </TvPill>
        )}
        <TvClock endsAt={state.phaseEndsAt} totalMs={phase === 'submit' ? BLUFF_SUBMIT_MS : BLUFF_VOTE_MS} dangerMs={10_000} />
        {phase !== 'reveal' && (
          <span className="flex shrink-0 items-center gap-2 font-poster text-[2.5rem] leading-none tabular-nums text-emerald-600">
            <Check aria-hidden className="h-8 w-8" strokeWidth={4} />
            {players.filter(doneOf).length}/{players.length}
          </span>
        )}
      </div>

      {phase === 'submit' && (
        <>
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-7">
            {prompt && (
              <div className="w-full rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-8 pb-8 pt-5 text-center">
                <p className="mb-2 text-2xl font-bold text-pop">{t('promptLabel')}</p>
                <p className="text-balance break-words font-poster leading-[0.98]" style={{ fontSize: `${promptRem}rem` }}>{prompt}</p>
              </div>
            )}
            <p className="text-balance text-center font-poster text-[3.25rem] leading-none text-pop">{t('submitPrompt')}</p>
          </div>
          <TvSeats seats={seats} />
        </>
      )}

      {phase !== 'submit' && prompt && (
        <p className="shrink-0 text-balance break-words text-center font-poster leading-[0.98]" style={{ fontSize: `${promptRem}rem` }}>
          {prompt}
        </p>
      )}

      {phase === 'vote' && state.voteOptions && (
        <>
          {!dense && <p className="shrink-0 text-center font-poster text-[2.75rem] leading-none text-pop">{t('votePrompt')}</p>}
          <OptionsGrid options={state.voteOptions} height={dense ? 23 : 16.5} />
          <TvSeats seats={seats} compact={players.length > 8} />
        </>
      )}

      {phase === 'reveal' && reveal && (
        <Reveal candidates={reveal.candidates} answer={reveal.realAnswer} nameOf={nameOf} iconOfId={iconOfId} dense={dense} />
      )}
    </div>
  )
}

function OptionsGrid({ options, height }: { options: Array<{ candidateId: string; text: string }>; height: number }) {
  const { cols, rows, width } = gridOf(options.length)
  const boxH = (height - GAP * (rows - 1)) / rows - 0.6
  return (
    <ul
      className="grid min-h-0 flex-1 gap-3"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => (
        <li
          key={opt.candidateId}
          className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-2xl border-[0.1875rem] border-coal bg-carton px-4 text-center text-coal"
        >
          <BluffText text={opt.text} width={width - 2.5} height={boxH} max={options.length > 9 ? 2 : 3.5} className="text-balance" />
        </li>
      ))}
    </ul>
  )
}

function Reveal({
  candidates,
  answer,
  nameOf,
  iconOfId,
  dense,
}: {
  candidates: readonly BluffCandidate[]
  answer: string
  nameOf: (id: string | null | undefined) => string
  iconOfId: (id: string) => string
  dense: boolean
}) {
  const t = useTranslations('games.bluff.game')
  const truth = candidates.find((c) => c.isReal)
  const bluffs = candidates.filter((c) => !c.isReal).sort((a, b) => b.votes.length - a.votes.length)
  const { cols, rows, width } = gridOf(bluffs.length)
  const cardH = Math.min(9, ((dense ? 20.5 : 17) - GAP * (rows - 1)) / rows)
  const voters = (votes: readonly string[], max: number, points: number) =>
    votes.length > 0 && (
      <span className="flex shrink-0 items-center gap-2" aria-label={votes.map((id) => nameOf(id)).join(', ')}>
        <span className="flex items-center gap-1" aria-hidden>
          {(votes.length > max ? votes.slice(0, max - 1) : votes).map((id) => (
            <span key={id} className="shrink-0"><PlayerAvatarGlyph value={iconOfId(id)} /></span>
          ))}
          {votes.length > max && <span className="shrink-0 font-bold">+{votes.length - max + 1}</span>}
        </span>
        <span className="shrink-0 rounded-full border-[0.125rem] border-coal bg-gold px-2.5 font-poster text-[1.5rem] leading-[1.15] tabular-nums text-coal">
          +{points}
        </span>
      </span>
    )

  return (
    <>
      <div
        className={cn(
          'flex shrink-0 items-center gap-6 rounded-[1.75rem] border-[0.1875rem] border-coal bg-emerald-600 px-7 text-cream',
          dense ? 'py-1.5' : 'py-3'
        )}
      >
        <Check aria-hidden className="h-12 w-12 shrink-0" strokeWidth={4} />
        <div className="min-w-0 flex-1">
          <p className="text-xl font-bold leading-tight">{t('reveal.realTag')}</p>
          <p className="text-balance break-words font-poster leading-none" style={{ fontSize: `${tvFitBox(typeset(answer), 48, dense ? 3.1 : 5, dense ? 3 : 4.25, 2)}rem` }}>
            {typeset(answer)}
          </p>
        </div>
        {truth && <span className="text-3xl">{voters(truth.votes, 8, BLUFF_POINTS_FOUND_REAL)}</span>}
      </div>
      <ul
        className="grid min-h-0 flex-1 content-center gap-3"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, ${cardH}rem))` }}
      >
        {bluffs.map((c) => (
          <li
            key={c.candidateId}
            className="flex min-h-0 min-w-0 flex-col justify-center overflow-hidden rounded-2xl border-[0.1875rem] border-line bg-sheet px-4"
          >
            {/* La signature et les votants prennent une ligne de 1,75 rem sous le bluff. */}
            <BluffText text={c.text} width={width - 2.25} height={cardH - 2.4} max={dense ? 2.25 : 3} />
            <span className="flex h-7 min-w-0 items-center gap-2 text-xl font-semibold">
              {/* L'auteur passe avant les votants : ce sont les icônes qui cèdent. */}
              <span className="min-w-0 flex-1 truncate">{c.authorId ? nameOf(c.authorId) : ''}</span>
              {voters(c.votes, cols === 4 ? 2 : 4, BLUFF_POINTS_PER_FOOLED * c.votes.length)}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}
