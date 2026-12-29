"use client"

import { useMemo, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, ChevronRight, Flame, Loader2, TimerOff, X } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { OnlineEndScreen } from './OnlineEndScreen'
import { PhaseHeader } from './PhaseHeader'
import { PhaseCountdownLaunch } from './PhaseCountdownLaunch'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/Spinner'
import { typeset } from '@/i18n/typography'
import { scored } from '@/lib/corner/end-stage'
import { cn } from '@/lib/utils'
import {
  QUIZ_QUESTION_MS,
  QUIZ_REVEAL_MS,
  type QuizClientView,
} from '@/lib/quiz/engine'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { useDeadline } from '@/hooks/useDeadline'
import { quizBuzzerState, type QuizBuzzerState } from '@/lib/quiz/buzzer-state'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, RankCrest, useMemberCosmetics } from './OnlinePlayerTag'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { XpGainBanner } from './XpGainBanner'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'

/**
 * LE GRAND PILLAVEUR en ligne — le téléphone devient un BUZZER : 4 gros
 * boutons couleur + forme (accessibles daltoniens), barre de temps, reveal
 * avec histogramme, podium final. La bonne réponse n'arrive au client qu'au
 * reveal (anti-triche serveur).
 */

function parseView(json: string | null | undefined): QuizClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as QuizClientView
    return Array.isArray(v.players) && typeof v.phase === 'string' ? v : null
  } catch {
    return null
  }
}

/**
 * Style Kahoot : couleur + forme par choix (0-3), en aplats cernés. Le vert est
 * fixe : `felt` passe au bleu en « Sans alcool » et doublerait la case ■.
 */
const CHOICE_STYLE = [
  { shape: '▲', tone: 'bg-suit-red text-cream' },
  { shape: '■', tone: 'bg-chip-blue text-cream' },
  { shape: '●', tone: 'bg-gold text-coal' },
  { shape: '◆', tone: 'bg-emerald-700 text-cream' },
] as const

/**
 * Au reveal, les cases changent de fond : la juste en vert, mon erreur en
 * rouge, le reste redevient du papier. L'état se lit aussi sans la couleur :
 * pastille « Ton choix » / « Bonne réponse » avec sa coche ou sa croix.
 */
const BUZZER_STATE_CLASS: Record<QuizBuzzerState, string> = {
  open: '',
  sending: 'outline outline-[4px] outline-offset-2 outline-line',
  chosen: 'outline outline-[4px] outline-offset-2 outline-line',
  locked: 'opacity-50',
  correct: 'bg-emerald-600 text-cream outline outline-[4px] outline-offset-2 outline-line',
  wrongMine: 'bg-suit-red text-cream',
  wrong: 'border-dashed border-line/50 bg-sheet text-ink/75',
}

/** La lettre d'affiche s'emploie grande, tant que la question tient. */
function questionSize(text: string): string {
  if (text.length <= 50) return 'text-[40px] [@media(max-height:700px)]:text-[34px]'
  if (text.length <= 90) return 'text-[34px] [@media(max-height:700px)]:text-[28px]'
  if (text.length <= 130) return 'text-[29px] [@media(max-height:700px)]:text-[25px]'
  return 'text-[25px] [@media(max-height:700px)]:text-[22px]'
}

/** Une case fait à peine la moitié de l'écran : un long mot la ferait déborder. */
function choiceSize(text: string): string {
  const longest = Math.max(...text.split(/\s+/).map((word) => word.length))
  if (text.length <= 14 && longest <= 9) return 'text-[32px]'
  if (text.length <= 28 && longest <= 12) return 'text-[27px]'
  return 'text-[22px]'
}

export function QuizOnline() {
  const { user } = useAuth()
  const isSoft = user?.ambianceMode === 'soft'
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.quiz.game')
  const tc = useTranslations('common')
  const tr = useTranslations('ranking.online')
  const { busy, actionError, sendAction: postAction } = useGameAction(room?.id)
  // Buzzer touché, en attente du serveur : roue sur la case, les autres
  // s'éteignent. Lié à la phase : il s'efface de lui-même à la suivante.
  const [pending, setPending] = useState<{ phaseKey: string; choice: number } | null>(null)

  const inGame = room?.gameId === 'quiz' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('quiz', inGame)
  const cosmetics = useMemberCosmetics(room)
  // Le moteur refuse le saut du reveal avant le temps de lecture (READING_TIME) :
  // le bouton reste éteint jusque-là au lieu d'afficher un refus.
  const skipUnlocked = useDeadline(view?.continueAt ?? null)

  // ÉCHÉANCE DE PHASE : tick « advance » arbitré par rang (cf. useAdvanceTick)
  // — le rang 0 tire à l'échéance, le suivant prend le relais 4 s plus tard si
  // son téléphone est verrouillé, et la version qui bouge coupe les autres.
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    advance:
      view && view.phaseEndsAt !== null ? { phaseKey: view.phaseKey, dueAt: view.phaseEndsAt } : null,
  })

  // Ticks « arbitre » (bots + remplacement des partis), avec secours par rang.
  const botsPending = Boolean(
    view?.phase === 'question' && view.players.some((p) => p.isBot && !p.leftAt && !p.hasAnswered)
  )
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick: botsPending
      ? { body: { action: 'bot' }, delayMs: 2500 + Math.random() * 4500 }
      : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  if (!inGame) {
    return <GameOnlineLobby gameId="quiz" />
  }

  if (!view || !user || !room) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6 text-ink/80">
        <Spinner label={tc('loading')} />
      </div>
    )
  }

  const me = view.players.find((p) => p.id === user.id)
  const finished = view.phase === 'finished'
  const question = view.currentQuestion
  const result = view.lastResult
  const ranking = [...view.players].sort((a, b) => b.score - a.score)

  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'

  // Verrou de version conservé ; le hook lit la réponse et annonce les refus.
  const sendAction = (body: Record<string, unknown>) =>
    postAction({ ...body, expectedVersion: room.stateVersion })

  const totalPhaseMs = view.phase === 'question' ? QUIZ_QUESTION_MS : QUIZ_REVEAL_MS
  const myResult = result && user ? result.perPlayer[user.id] : null

  // ── Podium final ─────────────────────────────────────────────────────────
  if (finished) {
    const last = ranking[ranking.length - 1]
    const won =
      ranking.length > 0 &&
      ranking.find((p) => p.id === user?.id)?.score === ranking[0].score
    return (
      <OnlineEndScreen
        confetti
        won={won}
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={scored(view.players, (p) => p.score)}
        header={
          <EndHeading title={t('victoryTitle', { name: ranking[0]?.name ?? '—' })} className="soiree-pop">
            {!isSoft && last && <p>{t('lastDrinks', { name: last.name })}</p>}
          </EndHeading>
        }
        ranking={
          <EndScores title={t('liveRanking')}>
            {ranking.map((p, idx) => (
              <RankingRow
                key={p.id}
                position={idx + 1}
                figure={
                  <>
                    <RankCrest role={cosmetics.get(p.id)?.role} />
                    <span className="text-3xl" aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>
                  </>
                }
                name={<OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} />}
                mark={p.id === user.id ? tr('you') : undefined}
                value={p.score}
                note={isSoft ? undefined : tc('sipsCount', { count: p.sips })}
                mine={p.id === user.id}
                lead={p.score === ranking[0].score}
              />
            ))}
          </EndScores>
        }
        xp={<XpGainBanner won={won} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
      />
    )
  }

  // ── Compte à rebours de lancement ────────────────────────────────────────
  if (view.phase === 'countdown') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center text-ink">
        <p className="text-balance font-poster text-[30px] leading-[0.95]">{t('countdown.title')}</p>
        <PhaseCountdownLaunch endsAt={view.phaseEndsAt} className="font-poster text-[140px] leading-[0.8] text-pop" />
        <p className="text-pretty text-base font-medium leading-snug">{t('countdown.hint')}</p>
      </div>
    )
  }

  // ── Partie en cours ──────────────────────────────────────────────────────
  const isQuestion = view.phase === 'question'
  const isReveal = view.phase === 'reveal'
  const answered = view.myChoice !== null
  const pendingChoice = pending && pending.phaseKey === view.phaseKey && !answered ? pending.choice : null
  const locked = busy || !isQuestion || answered || pendingChoice !== null
  const present = view.players.filter((p) => !p.leftAt)
  const answeredCount = present.filter((p) => p.hasAnswered).length
  const isLastQuestion = view.qIdx + 1 >= view.questionCount

  const answer = async (idx: number) => {
    if (locked) return
    const phaseKey = view.phaseKey
    // Deux touchers dans la même image : la première case gagne, comme
    // l'envoi (le hook ne laisse partir qu'une requête à la fois).
    setPending((cur) => (cur && cur.phaseKey === phaseKey ? cur : { phaseKey, choice: idx }))
    const res = await sendAction({ action: 'answer', choice: idx })
    // null : toucher écarté par ce verrou. Refus : la case se rouvre. Succès :
    // la roue tient jusqu'à ce que la vue rapporte le choix.
    if (res && !res.ok) setPending((cur) => (cur?.choice === idx ? null : cur))
  }

  // Ligne d'état collée aux buzzers : consigne, réponse envoyée, puis MON
  // résultat au reveal. Région live : le lecteur d'écran entend le verdict.
  let statusLine: ReactNode = null
  if (actionError) {
    statusLine = <span className="font-bold text-red-300">{actionError}</span>
  } else if (isQuestion) {
    statusLine = answered ? (
      <span className="flex items-center gap-2 font-poster text-[24px] leading-[0.95]">
        <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 border-coal bg-emerald-600 text-cream">
          <Check className="h-4 w-4" strokeWidth={4} />
        </span>
        {t('answerSent')}
      </span>
    ) : (
      <span className="font-semibold">{t('answerPrompt')}</span>
    )
  } else if (isReveal && myResult) {
    statusLine = myResult.correct ? (
      <span className="inline-block rounded-2xl border-2 border-coal bg-emerald-600 px-3 py-1.5 font-poster text-[26px] leading-[0.95] text-cream">
        {t('correct', { points: myResult.points })}
      </span>
    ) : (
      <span className="block text-balance font-poster text-[30px] leading-[0.95] text-red-300 [@media(max-height:700px)]:text-[26px]">
        {t(isSoft ? 'wrongSoft' : 'wrong', { sips: myResult.sips })}
      </span>
    )
  }

  return (
    <>
    {/* Hauteur de la scène, buzzers ancrés en bas (zone du pouce) : le
        milieu (qui a répondu, classement du reveal) prend la place libre et
        défile seul, la question et les buzzers ne bougent pas d'une phase à
        l'autre (sauf écran trop court, où c'est le reveal qui défile). Sur
        grand écran, tout reprend le fil du haut. */}
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:mx-auto sm:w-full sm:max-w-lg">
      <PhaseHeader
        className="shrink-0"
        round={
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <span>{t('progress', { n: view.qIdx + 1, total: view.questionCount })}</span>
            <span className="flex items-center gap-2">
              {me && me.streak >= 3 && (
                <span className="inline-flex items-center gap-0.5">
                  <Flame aria-hidden className="h-4 w-4" />
                  <span aria-hidden className="tabular-nums">{me.streak}</span>
                  <span className="sr-only">{t('streak', { count: me.streak })}</span>
                </span>
              )}
              <span className="font-poster text-[24px] leading-none tabular-nums text-ink">{t('scorePoints', { count: me?.score ?? 0 })}</span>
            </span>
          </div>
        }
        phase={isReveal ? t('phase.reveal') : question ? t(`cat.${question.cat}`) : t('progress', { n: view.qIdx + 1, total: view.questionCount })}
        endsAt={view.phaseEndsAt}
        total={totalPhaseMs}
        // Le reveal dure 6 s : un seuil de 5 s le passerait au rouge presque
        // tout du long, alors que rien n'y presse.
        dangerMs={isQuestion ? 5000 : 0}
        right={<TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />}
      />

      {question && (
        <div className="shrink-0 rounded-[22px] border-[3px] border-line bg-sheet px-4 py-4 text-center">
          <p className={cn('text-balance break-words font-poster', questionSize(question.q), isReveal && '[@media(max-height:700px)]:!text-[22px]', 'leading-[0.98]')}>{typeset(question.q)}</p>
        </div>
      )}

      {/* Pendant la question, aucun plancher : sur un écran court (iPhone SE
          sous Safari, ≈ 490 px de scène), les buzzers passent avant les puces,
          et le compte des réponses reste lisible dans la ligne d'état. Au
          reveal, 4 rem : le classement garde ses premières lignes (il défile)
          au lieu de s'écraser à zéro. */}
      <div
        className={cn(
          'flex flex-1 flex-col overflow-y-auto sm:flex-none sm:overflow-visible',
          isReveal ? 'min-h-[4rem]' : 'min-h-0'
        )}
      >
        {/* Qui a buzzé */}
        {isQuestion && (
          // Écran court : des pastilles à moitié coupées, le compte « Réponses » suffit.
          <div className="[@media(max-height:700px)]:hidden">
            <ul className="flex flex-wrap justify-center gap-1.5">
              {present.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    'flex min-w-0 max-w-full items-center gap-1.5 rounded-full border-2 px-3 py-1 text-[15px] font-semibold',
                    p.hasAnswered ? 'border-line bg-sheet' : 'border-dashed border-line/50'
                  )}
                >
                  <span aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>
                  <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="truncate" />
                  {p.hasAnswered && (
                    <>
                      <span aria-hidden className="-mr-1.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-600 text-cream">
                        <Check className="h-3 w-3" strokeWidth={4} />
                      </span>
                      <span className="sr-only">{t('hasAnswered')}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Classement du reveal */}
        {isReveal && result && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            // Ordinateur peu haut : le classement défile, sinon la bonne réponse passe sous l'écran.
            className="min-h-0 overflow-y-auto rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-3 sm:overflow-visible sm:[@media(max-height:900px)]:max-h-[9rem] sm:[@media(max-height:900px)]:overflow-y-auto"
          >
            <p className="mb-1 font-poster text-[28px] leading-none text-pop">{t('liveRanking')}</p>
            <ol>
              {ranking.map((p) => {
                const r = result.perPlayer[p.id]
                return (
                  <li key={p.id} className="flex items-center gap-2 border-t-2 border-dashed border-line/40 py-1 text-base first:border-t-0">
                    <span aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>
                    <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="min-w-0 flex-1 truncate font-semibold" />
                    {r && (
                      r.correct ? (
                        <span className="font-poster text-[22px] leading-none tabular-nums text-emerald-300">+{r.points}</span>
                      ) : r.choice === null ? (
                        <span className="flex items-center text-ink/75">
                          <TimerOff aria-hidden className="h-4 w-4" />
                          <span className="sr-only">{t('noAnswer')}</span>
                        </span>
                      ) : (
                        <span className="flex items-center text-red-300">
                          <X aria-hidden className="h-5 w-5" strokeWidth={3} />
                          <span className="sr-only">{t('missed')}</span>
                        </span>
                      )
                    )}
                    <span className="w-16 text-right font-poster text-[28px] leading-none tabular-nums">{p.score}</span>
                  </li>
                )
              })}
            </ol>
          </motion.div>
        )}
      </div>

      {/* Buzzers, sous le pouce */}
      {question && (
        <div className="shrink-0 space-y-2">
          <div className="flex min-h-[3rem] items-center gap-2">
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="min-w-0 flex-1 text-[15px] leading-snug"
            >
              {statusLine}
            </p>
            {/* Hors de la région live : le compte bouge à chaque réponse. */}
            {isQuestion && (
              <span className="shrink-0 whitespace-nowrap rounded-full border-2 border-line bg-sheet px-3 py-1 text-[15px] font-semibold tabular-nums">
                {t('answersCount', { count: answeredCount, total: present.length })}
              </span>
            )}
            {isReveal && (
              <Button
                variant="quiet"
                size="game"
                className="shrink-0 gap-1 px-3"
                onClick={() => void sendAction({ action: 'continue' })}
                disabled={busy || !skipUnlocked}
              >
                {isLastQuestion ? t('skipToPodium') : t('skipReveal')}
                <ChevronRight aria-hidden className="h-4 w-4" />
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {question.choices.map((choice, idx) => {
              const style = CHOICE_STYLE[idx]
              const state = quizBuzzerState(idx, {
                phase: view.phase,
                myChoice: view.myChoice,
                pendingChoice,
                answer: result?.answer ?? null,
                revealChoice: myResult?.choice ?? null,
              })
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void answer(idx)}
                  disabled={locked}
                  className={cn(
                    'relative flex min-h-[5.5rem] min-w-0 items-center justify-center rounded-2xl border-[2.5px] border-coal px-2 pb-2.5 pt-7 text-center transition-[transform,opacity] duration-200 [@media(max-height:700px)]:min-h-[4.75rem] [@media(min-height:760px)]:min-h-[6.25rem]',
                    style.tone,
                    !locked && 'active:scale-95',
                    BUZZER_STATE_CLASS[state]
                  )}
                >
                  <span aria-hidden className="absolute left-2.5 top-2 text-xl leading-none">{style.shape}</span>
                  {state === 'sending' ? (
                    <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-coal bg-carton text-coal">
                      <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />
                      <span className="sr-only">{tc('sending')}</span>
                    </span>
                  ) : state === 'correct' ? (
                    <span className="absolute right-1.5 top-1.5 flex items-center gap-1 whitespace-nowrap rounded-full border-2 border-coal bg-carton px-2 text-sm font-bold text-coal">
                      <Check aria-hidden className="h-3.5 w-3.5 text-emerald-700" strokeWidth={4} />
                      {t('rightAnswer')}
                    </span>
                  ) : state === 'chosen' || state === 'wrongMine' ? (
                    <span className="absolute right-1.5 top-1.5 flex items-center gap-1 whitespace-nowrap rounded-full border-2 border-coal bg-carton px-2 text-sm font-bold text-coal">
                      {state === 'wrongMine' ? (
                        <X aria-hidden className="h-3.5 w-3.5 text-suit-red" strokeWidth={4} />
                      ) : (
                        <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={4} />
                      )}
                      {t('yourChoice')}
                    </span>
                  ) : null}
                  <span className={cn('hyphens-auto break-words font-poster', choiceSize(choice), 'leading-[0.98]')}>{typeset(choice)}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
    <AnimatePresence>
      {tutorial.open && <GameTutorialModal gameId="quiz" onClose={tutorial.close} />}
    </AnimatePresence>
    </>
  )
}
