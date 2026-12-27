"use client"

import { Check, Flame, TimerOff, Users, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { QUIZ_COUNTDOWN_MS, QUIZ_QUESTION_MS, QUIZ_REVEAL_MS, type QuizClientView, type QuizPlayerView } from '@/lib/quiz/engine'
import { typeset } from '@/i18n/typography'
import { cn } from '@/lib/utils'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { TvPodium } from './TvPodium'
import { TvClock, TvCountdown, TvPill } from './tv-shared'

/**
 * LE GRAND PILLAVEUR sur grand écran : la question en TRÈS grand, les
 * 4 choix couleur+forme, la barre de temps, et à droite le classement où
 * l'on voit qui a buzzé — les téléphones restent les buzzers. La vue reçue
 * est NEUTRE : la bonne réponse n'y figure qu'à la révélation (lastResult).
 */

const CHOICE_STYLE = [
  { shape: '▲', bg: 'bg-suit-red text-cream' },
  { shape: '■', bg: 'bg-chip-blue text-cream' },
  { shape: '●', bg: 'bg-gold text-coal' },
  { shape: '◆', bg: 'bg-felt text-cream' },
] as const

// Paliers calés sur ~43 rem de large et ≤ 10 rem de haut pour l'énoncé (le
// reste revient à la grille des choix), en lettre d'affiche : 2 lignes jusqu'à
// 64 caractères, 3 ou 4 ensuite (jusqu'à 195 caractères dans les banques).
function questionSize(length: number): string {
  if (length <= 44) return 'text-[5rem]'
  if (length <= 64) return 'text-[4rem]'
  if (length <= 95) return 'text-[3.5rem]'
  if (length <= 150) return 'text-[2.875rem]'
  return 'text-[2.5rem]'
}

// Texte d'un choix : ~16,75 rem de large sur ~6,5 rem de haut, IDENTIQUE en
// question et en révélation (les pastilles vont dans la colonne de la forme).
// Le mot le plus long compte autant que la longueur : il ne se coupe pas.
function choiceSize(choices: readonly string[]): string {
  const longest = Math.max(...choices.map((c) => c.length))
  const word = Math.max(...choices.flatMap((c) => c.split(/\s+/).map((w) => w.length)))
  if (longest <= 14 && word <= 12) return 'text-[3.5rem]'
  if (longest <= 26 && word <= 15) return 'text-[2.875rem]'
  if (longest <= 38 && word <= 19) return 'text-[2.375rem]'
  return 'text-[2rem]'
}

/**
 * Lignes du classement latéral (w-96) : sur deux lignes jusqu'à 6 joueurs,
 * pour garder les noms entiers, puis une ligne de plus en plus fine
 * (16 lignes tiennent dans ~35 rem).
 */
function rowTier(count: number) {
  if (count <= 6) return { stacked: true, row: 'h-[4.75rem] gap-3', icon: 'h-6 w-6' }
  if (count <= 10) return { stacked: false, row: 'h-[2.9rem] gap-2 text-xl', icon: 'h-6 w-6' }
  return { stacked: false, row: 'h-[1.95rem] gap-2 text-xl', icon: 'h-5 w-5' }
}

export function TvQuiz({ room, state }: { room: TvRoomDto; state: QuizClientView }) {
  const t = useTranslations('tv')
  const tQ = useTranslations('games.quiz.game')
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const question = state.currentQuestion
  const reveal = state.phase === 'reveal' ? state.lastResult : null
  const totalPhaseMs = state.phase === 'question' ? QUIZ_QUESTION_MS : QUIZ_REVEAL_MS
  const ranking = [...state.players].sort((a, b) => b.score - a.score)
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'

  if (state.phase === 'finished') {
    const last = ranking[ranking.length - 1]
    return (
      <TvPodium
        room={room}
        votes={state.rematchVotes}
        title={tQ('victoryTitle', { name: ranking[0]?.name ?? '—' })}
        subtitle={!soft && last ? tQ('lastDrinks', { name: last.name }) : undefined}
        rows={ranking.map((p, i) => ({
          id: p.id,
          position: i + 1,
          icon: <PlayerAvatarGlyph value={iconOf(p)} />,
          name: p.name,
          value: p.score,
          sips: soft ? undefined : p.sips,
        }))}
      />
    )
  }

  if (state.phase === 'countdown') {
    return (
      <TvCountdown
        kicker={tQ('progress', { n: 1, total: state.questionCount })}
        title={tQ('countdown.title')}
        hint={tQ('countdown.hint')}
        endsAt={state.phaseEndsAt}
        max={QUIZ_COUNTDOWN_MS / 1000}
      >
        <p className="text-2xl font-medium">{t('answerOnPhone')}</p>
      </TvCountdown>
    )
  }

  const pickCounts = [0, 1, 2, 3].map((idx) =>
    reveal ? Object.values(reveal.perPlayer).filter((r) => r.choice === idx).length : 0
  )
  // Le moteur n'attend que les joueurs présents : le compteur aussi.
  const present = state.players.filter((p) => !p.leftAt)
  const answeredCount = present.filter((p) => p.hasAnswered).length
  const textSize = question ? choiceSize(question.choices) : 'text-4xl'
  const tier = rowTier(ranking.length)

  return (
    <div className="flex min-h-0 flex-1 gap-6 px-6 pb-5 pt-3">
      <section className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 items-center gap-5">
          <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
            {tQ('progress', { n: state.qIdx + 1, total: state.questionCount })}
          </span>
          {question && <TvPill>{tQ(`cat.${question.cat}`)}</TvPill>}
          <TvClock endsAt={state.phaseEndsAt} totalMs={totalPhaseMs} dangerMs={5000} digits={state.phase === 'question'} />
        </div>

        {question && (
          <div className="flex shrink-0 items-center justify-center rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-8 pb-6 pt-5 text-center">
            <p className={cn('text-balance font-poster', questionSize(question.q.length), 'leading-[0.95]')}>{typeset(question.q)}</p>
          </div>
        )}

        {question && (
          <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-4">
            {question.choices.map((choice, idx) => {
              const style = CHOICE_STYLE[idx]
              const isCorrect = reveal?.answer === idx
              return (
                <div
                  key={idx}
                  className={cn(
                    'flex min-h-0 min-w-0 items-center gap-4 overflow-hidden rounded-[1.75rem] border-[0.1875rem] px-5 py-2',
                    // À la révélation, seule la bonne réponse garde sa couleur ; les autres s'effacent en restant lisibles.
                    reveal && !isCorrect ? 'border-line/40 bg-paper text-ink/70' : cn('border-coal', style.bg),
                    isCorrect && 'ring-[0.375rem] ring-gold ring-offset-[0.1875rem] ring-offset-coal'
                  )}
                >
                  <span className="flex w-20 shrink-0 flex-col items-center gap-1">
                    {isCorrect ? (
                      <Check aria-hidden className="h-12 w-12" strokeWidth={4} />
                    ) : (
                      <span className="text-5xl leading-none" aria-hidden>{style.shape}</span>
                    )}
                    {reveal && (
                      <span className="flex items-center gap-1.5 font-poster text-[2rem] leading-none tabular-nums">
                        <Users aria-hidden className="h-6 w-6" strokeWidth={2.4} />
                        {pickCounts[idx]}
                      </span>
                    )}
                  </span>
                  <span className={cn('min-w-0 flex-1 break-words font-poster', textSize, 'leading-[0.95]')}>{typeset(choice)}</span>
                </div>
              )
            })}
          </div>
        )}

        {state.phase === 'question' && (
          <p className="shrink-0 text-center text-2xl font-bold">{t('answerOnPhone')}</p>
        )}
      </section>

      <aside className="mt-3 flex w-96 shrink-0 flex-col rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-5 pb-3 pt-4">
        <div className="flex shrink-0 items-center justify-between gap-3 pb-1">
          <h2 className="font-poster text-[2.25rem] leading-none text-pop">{t('standings')}</h2>
          {state.phase === 'question' && (
            <span className="flex items-center gap-1.5 text-xl font-bold tabular-nums">
              <Check aria-hidden className="h-6 w-6 text-emerald-600" strokeWidth={4} />
              {answeredCount}/{present.length}
            </span>
          )}
        </div>
        <ol className="flex min-h-0 flex-1 flex-col">
          {ranking.map((p) => (
            <QuizPlayerRow
              key={p.id}
              player={p}
              icon={iconOf(p)}
              phase={state.phase}
              result={reveal?.perPlayer[p.id] ?? null}
              stacked={tier.stacked}
              rowClass={tier.row}
              iconClass={tier.icon}
            />
          ))}
        </ol>
      </aside>
    </div>
  )
}

function QuizPlayerRow({
  player,
  icon,
  phase,
  result,
  stacked,
  rowClass,
  iconClass,
}: {
  player: QuizPlayerView
  icon: string
  phase: QuizClientView['phase']
  result: { choice: number | null; correct: boolean; points: number } | null
  stacked: boolean
  rowClass: string
  iconClass: string
}) {
  const answered = phase === 'question' && player.hasAnswered
  const status = (
    <>
      {player.streak >= 3 && (
        <span className="flex shrink-0 items-center font-bold text-orange-600">
          <Flame aria-hidden className={iconClass} strokeWidth={2.6} />
          <span className="tabular-nums">{player.streak}</span>
        </span>
      )}
      {answered && <Check aria-hidden className={cn('shrink-0 text-emerald-600', iconClass)} strokeWidth={4} />}
      {result?.correct && <span className="shrink-0 font-bold tabular-nums text-emerald-600">+{result.points}</span>}
      {result && !result.correct && (result.choice === null
        ? <TimerOff aria-hidden className={cn('shrink-0 text-red-300', iconClass)} strokeWidth={2.6} />
        : <X aria-hidden className={cn('shrink-0 text-red-300', iconClass)} strokeWidth={4} />)}
    </>
  )
  return (
    <li
      className={cn(
        'flex shrink-0 items-center border-t-[0.125rem] border-dashed border-line/30 font-bold first:border-t-0',
        rowClass,
        player.leftAt && 'text-ink/60'
      )}
    >
      {stacked ? (
        <>
          <span className="w-12 shrink-0 text-center text-4xl" aria-hidden><PlayerAvatarGlyph value={icon} /></span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate py-0.5 font-poster text-[2.125rem] leading-none">{player.name}</span>
            <span className="flex h-7 items-center gap-3 text-xl">{status}</span>
          </span>
          <span className="shrink-0 text-right font-poster text-[2.75rem] leading-none tabular-nums">{player.score}</span>
        </>
      ) : (
        <>
          <span className="w-7 shrink-0 text-center" aria-hidden><PlayerAvatarGlyph value={icon} /></span>
          <span className="min-w-0 flex-1 truncate">{player.name}</span>
          {status}
          <span className="min-w-[3.5rem] shrink-0 text-right font-poster text-[1.75rem] leading-none tabular-nums">{player.score}</span>
        </>
      )}
    </li>
  )
}
