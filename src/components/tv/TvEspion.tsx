"use client"

import { Siren } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import {
  espionMajority,
  espionRoundSpeech,
  pendingEspionQuestion,
  ESPION_ACCUSATION_WINDOW_MS,
  ESPION_QUESTION_TIMEOUT_MS,
  type EspionClientView,
  type EspionSpeech,
} from '@/lib/espion/engine'
import { ESPION_ANY, type EspionQuestionId } from '@/lib/espion/data/questions'
import { cn } from '@/lib/utils'
import { useDeadline } from '@/hooks/useDeadline'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { genreOfId } from '@/components/online/bot-speech/bot-speech-feed'
import { EspionTableTalk, espionExchangeKeys } from '@/components/online/espion/EspionTableTalk'
import { TvClock, TvCountdown, TvNotice, TvPill, TvRematch, TvSeats, TvTimeBar, tvFitBox, tvMinutes, type TvSeat } from './tv-shared'

type IconOf = (p: { id: string; name: string; isBot: boolean }) => string

/**
 * Lignes du carnet que la colonne tient sans couper (2 rem chacune, sur
 * ≈ 18 rem utiles avec 16 joueurs et le bandeau de retour) : une par
 * question, une par réponse.
 */
const NOTEBOOK_LINE_BUDGET = 8

/**
 * Carnet des réponses de la manche, comme le volet des téléphones, réduit aux
 * questions les plus récentes que la colonne peut tenir sans couper.
 */
function TvEspionNotebook({ state, nameOf }: { state: EspionClientView; nameOf: (id: string) => string }) {
  const t = useTranslations('games.espion.game')
  const answers = espionRoundSpeech(state).filter((sp) => sp.kind === 'answer' && sp.questionId && sp.value)
  const byQuestion = new Map<EspionQuestionId, EspionSpeech[]>()
  for (const sp of answers) byQuestion.set(sp.questionId!, [...(byQuestion.get(sp.questionId!) ?? []), sp])
  const groups = [...byQuestion].reverse()
  const shown: typeof groups = []
  let lines = 0
  for (const group of groups) {
    lines += 1 + group[1].length
    if (lines > NOTEBOOK_LINE_BUDGET) break
    shown.push(group)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-4 pt-5">
      <h2 className="font-poster text-[2.75rem] leading-none text-pop">{t('notebook.title')}</h2>
      {shown.length === 0 ? (
        <p className="flex flex-1 items-center justify-center text-balance text-center text-3xl font-bold">{t('notebook.empty')}</p>
      ) : (
        <dl className="flex flex-col">
          {shown.map(([questionId, list]) => (
            <div key={questionId} className="border-t-[0.125rem] border-dashed border-line/40 py-2 first:border-t-0">
              <dt className="truncate text-xl font-semibold first-letter:uppercase">{t(`qa.${questionId}.q`)}</dt>
              {list.map((sp) => (
                <dd key={`${sp.playerId}-${sp.at}`} className="flex min-w-0 items-baseline gap-3 font-poster text-[1.75rem] leading-[1.15]">
                  <span className="min-w-0 truncate">{nameOf(sp.playerId)}</span>
                  <span className="shrink-0 text-pop first-letter:uppercase">
                    {t(sp.value === ESPION_ANY ? 'qa.any' : `qa.${questionId}.${sp.value}`)}
                  </span>
                </dd>
              ))}
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

/**
 * QUI EST L'ESPION ? sur grand écran : ce que les téléphones montrent à toute
 * la table (score, minuteur, accusation et ses soutiens, fil des échanges,
 * carnet des réponses, joueurs), JAMAIS le lieu ni les rôles avant la
 * révélation — la vue spectateur ne les porte pas. Dès qu'un bot est à table,
 * comme sur les téléphones : la question en cours en grand, le fil des quatre
 * dernières bulles et le carnet. Une table 100 % humaine garde le grand
 * minuteur au centre.
 */
export function TvEspion({ room, state }: { room: TvRoomDto; state: EspionClientView }) {
  const t = useTranslations('games.espion.game')
  const activePlayers = state.players.filter((p) => !p.leftAt)
  const hasBot = activePlayers.some((p) => p.isBot)
  const pending = hasBot ? pendingEspionQuestion(state, Date.now()) : null
  // La question sans réponse quitte l'écran à son échéance de 25 s, sans attendre une nouvelle version.
  useDeadline(pending ? pending.askedAt + ESPION_QUESTION_TIMEOUT_MS : null)
  const reveal = state.lastReveal
  const nameOf = (id: string | null | undefined) => state.players.find((p) => p.id === id)?.name ?? '—'
  const iconOf: IconOf = (p) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const score = t('victory.score', { spy: state.roundWins.spy, crew: state.roundWins.crew })
  const seats = (marks: Record<string, TvSeat['mark']> = {}) =>
    state.players.map((p) => ({
      id: p.id,
      name: p.name,
      icon: <PlayerAvatarGlyph value={iconOf(p)} />,
      away: Boolean(p.leftAt),
      mark: marks[p.id],
    }))

  // ── Fin de partie ─────────────────────────────────────────────────────────
  if (state.phase === 'finished') {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-8 px-12 text-center">
        <h2 className="text-balance font-poster text-[7.5rem] leading-[0.88]">
          {state.winnerTeam === 'crew' ? t('victory.crewWin') : t('victory.spyWin')}
        </h2>
        <p className="font-poster text-[3.5rem] leading-none text-pop">{score}</p>
        <TvRematch room={room} votes={state.rematchVotes} />
      </div>
    )
  }

  // ── Compte à rebours de lancement ────────────────────────────────────────
  if (state.phase === 'countdown') {
    return (
      <TvCountdown title={t('countdown.title')} hint={t('countdown.hint')} endsAt={state.phaseEndsAt}>
        <TvSeats seats={seats()} />
      </TvCountdown>
    )
  }

  // ── Révélation de manche ─────────────────────────────────────────────────
  if (state.phase === 'reveal' && reveal) {
    const spy = state.players.find((p) => p.id === reveal.spyId)
    const outcomeText =
      reveal.outcome === 'spy-caught'
        ? t('reveal.outcome.spyCaught', { name: nameOf(reveal.spyId), genre: genreOfId(state.players, reveal.spyId) })
        : reveal.outcome === 'accusation-failed'
          ? t('reveal.outcome.accusationFailed')
          : reveal.outcome === 'spy-guessed-right'
            ? t('reveal.outcome.spyGuessedRight', { name: nameOf(reveal.spyId) })
            : reveal.outcome === 'spy-guessed-wrong'
              ? t('reveal.outcome.spyGuessedWrong')
              : t('reveal.outcome.timeout', { name: nameOf(reveal.spyId) })
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-7 px-8 py-4 text-center">
        <h2 className="text-balance break-words font-poster leading-[0.9]" style={{ fontSize: `${tvFitBox(outcomeText, 72, 13, 7, 3, 0.9)}rem` }}>
          {outcomeText}
        </h2>
        {spy && (
          <p className="flex max-w-full items-center gap-5 rounded-[1.75rem] border-[0.1875rem] border-coal bg-gold px-9 py-3 font-poster text-[4rem] leading-none text-coal">
            <span aria-hidden className="shrink-0">🕵️</span>
            <span aria-hidden className="shrink-0"><PlayerAvatarGlyph value={iconOf(spy)} /></span>
            <span className="min-w-0 truncate py-[0.08em]">{spy.name}</span>
          </p>
        )}
        <p className="text-balance font-poster text-[3.5rem] leading-none text-pop">{t('reveal.location', { location: reveal.location })}</p>
        <p className="text-3xl font-bold">{score}</p>
      </div>
    )
  }

  // ── Discussion ────────────────────────────────────────────────────────────
  const acc = state.activeAccusation
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const bigClock = !hasBot && !acc
  const marks: Record<string, TvSeat['mark']> = {}
  if (acc) marks[acc.targetId] = 'red'
  else if (pending) marks[pending.targetId] = 'gold'

  const accusationTitle = acc ? t('accusation.title', { accuser: nameOf(acc.accuserId), target: nameOf(acc.targetId) }) : ''
  const accusation = acc && (
    <div
      className={cn(
        'flex w-full flex-col items-center justify-center rounded-[1.75rem] border-[0.1875rem] border-coal bg-suit-red text-center text-cream',
        hasBot ? 'gap-3.5 px-6 py-5' : 'gap-6 px-10 py-9'
      )}
    >
      <p
        className="flex max-w-full items-center justify-center gap-5 text-balance break-words font-poster leading-[0.95]"
        // Avec bots, la carte partage la largeur avec le fil.
        style={{ fontSize: `${hasBot ? tvFitBox(accusationTitle, 32, 7.5, 4, 2, 0.95) : tvFitBox(accusationTitle, 58, 11, 6, 3, 0.95)}rem` }}
      >
        {!hasBot && <Siren aria-hidden className="h-[1em] w-[1em] shrink-0" strokeWidth={2.2} />}
        <span className="min-w-0">{accusationTitle}</span>
      </p>
      <p className={cn('font-bold', hasBot ? 'text-2xl' : 'text-4xl')}>
        {t('accusation.support', { count: acc.supporters.length, needed: espionMajority(activePlayers.length) })}
      </p>
      <div className="flex w-full items-center">
        <PhaseCountdown endsAt={acc.endsAt} tickMs={400}>
          {({ leftMs }) => (
            // Rouge sur rouge ne se verrait pas : la barre reste jaune jusqu'au bout.
            <TvTimeBar timeLeftMs={leftMs} totalMs={ESPION_ACCUSATION_WINDOW_MS} dangerMs={0} />
          )}
        </PhaseCountdown>
      </div>
      {hasBot && (
        <div className="w-full rounded-2xl border-[0.1875rem] border-coal bg-carton px-4 py-1 text-left text-coal">
          {[
            { key: 'for', label: t('accusation.for'), ids: acc.supporters },
            { key: 'against', label: t('accusation.against'), ids: acc.declined ?? [] },
          ].map(({ key, label, ids }) => (
            <div key={key} className="flex min-w-0 items-center gap-3 border-t-[0.125rem] border-dashed border-coal/40 py-1.5 first:border-t-0">
              <p className="w-32 shrink-0 font-poster text-[1.75rem] leading-none">
                {label} <span className="tabular-nums text-suit-red">{ids.length}</span>
              </p>
              <p className="flex min-h-[1.875rem] min-w-0 flex-1 flex-wrap gap-2 text-3xl leading-none">
                {ids.map((id) => {
                  const p = state.players.find((x) => x.id === id)
                  return p ? (
                    <span key={id} title={p.name}>
                      <PlayerAvatarGlyph value={iconOf(p)} />
                    </span>
                  ) : null
                })}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  const questionText = pending
    ? t(espionExchangeKeys({ authorId: pending.askerId, round: state.round, questionId: pending.questionId }, (key) => t.has(key)).question)
    : ''
  const question = pending && (
    <div className="flex w-full flex-col items-center justify-center gap-5 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-7 py-7 text-center">
      <p className="max-w-full text-balance text-3xl font-bold leading-tight text-pop">
        {t('tvAsking', { asker: nameOf(pending.askerId), target: nameOf(pending.targetId) })}
      </p>
      <p className="text-balance font-poster leading-[0.95] first-letter:uppercase" style={{ fontSize: `${tvFitBox(questionText, 32, 13, 5, 2.5, 0.95)}rem` }}>
        {questionText}
      </p>
      <div className="flex w-full items-center">
        <PhaseCountdown endsAt={pending.askedAt + ESPION_QUESTION_TIMEOUT_MS} tickMs={400}>
          {({ leftMs }) => <TvTimeBar timeLeftMs={leftMs} totalMs={ESPION_QUESTION_TIMEOUT_MS} dangerMs={5_000} />}
        </PhaseCountdown>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
      <div className="flex shrink-0 items-center gap-5">
        <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">{score}</span>
        <TvPill>{t('phaseDiscussion')}</TvPill>
        <TvClock endsAt={state.phaseEndsAt} totalMs={state.discussionMs} dangerMs={30_000} digits={!bigClock} format={tvMinutes} />
      </div>

      {leftPlayer?.leftAt && (
        <TvNotice className="self-center">
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </TvNotice>
      )}

      {hasBot ? (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-6">
          <div className="flex min-h-0 flex-col justify-center">
            {accusation || question || <TvEspionNotebook state={state} nameOf={(id) => nameOf(id)} />}
          </div>
          <div className="flex min-h-0 flex-col justify-end overflow-hidden">
            <EspionTableTalk speech={state.speech ?? []} round={state.round} players={state.players} iconOf={iconOf} variant="tv" />
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-8">
          {accusation || (
            <>
              {state.phaseEndsAt !== null && (
                <PhaseCountdown endsAt={state.phaseEndsAt}>
                  {({ seconds }) => (
                    <span className={cn('font-poster text-[17rem] leading-[0.8] tabular-nums', seconds <= 30 && 'text-red-300')}>
                      {tvMinutes(seconds)}
                    </span>
                  )}
                </PhaseCountdown>
              )}
              <p className="text-balance text-center text-4xl font-bold">{t('tvDiscussionHint')}</p>
            </>
          )}
        </div>
      )}

      <TvSeats seats={seats(marks)} />
    </div>
  )
}
