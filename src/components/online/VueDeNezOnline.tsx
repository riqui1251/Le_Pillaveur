"use client"

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { useReducedMotion } from 'framer-motion'
import { Check, Diff, Loader2, WifiOff } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { ADVANCE_TICK_MIN_DELAY_MS, useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useDeadline } from '@/hooks/useDeadline'
import { useGameAction } from '@/hooks/useGameAction'
import { GameOnlineLobby } from './GameOnlineLobby'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseHeader } from './PhaseHeader'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { OnlineEndScreen } from './OnlineEndScreen'
import { XpGainBanner } from './XpGainBanner'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, useMemberCosmetics } from './OnlinePlayerTag'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { listed } from '@/lib/corner/end-stage'
import { botAvatarFromName, botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { playGameSound } from '@/lib/sound/game-sounds'
import { typeset } from '@/i18n/typography'
import { cn } from '@/lib/utils'
import {
  VDN_MAX_ABS_ESTIMATE,
  VDN_POINTS,
  VDN_SIPS,
  scaleFor,
  sipsDrunk,
  sipsGiven,
  type VdnTag,
} from '@/lib/vue-de-nez/engine'
import { parseEstimateInput, sanitizeEstimateDraft } from '@/lib/vue-de-nez/input'
import {
  VDN_ANSWER_MS,
  VDN_REVEAL_MS,
  vdnBotDueAt,
  vdnBotTempoRand,
  vdnPendingBot,
  vdnRevealLeader,
  type VdnClientView,
} from '@/lib/vue-de-nez/online-view'
import { VdnRuler, type RulerMarker } from '@/app/[locale]/games/vue-de-nez/components/ruler'
import {
  QuestionCard,
  TAG_TONE,
  VDN_ALL_SHOWN,
  useNumberFormats,
  useOnlineRevealBeat,
} from '@/app/[locale]/games/vue-de-nez/components/vdn-ui'

/**
 * À VUE DE NEZ en ligne (serveur-autoritaire). Une question à réponse
 * chiffrée pour toute la table ; chacun estime en SECRET sur son téléphone et
 * peut corriger jusqu'à la révélation (la vue ne porte que « a répondu » pour
 * les autres). Elle tombe dès que la table présente a répondu, au plus tard
 * au bout des 60 s : les estimations se posent sur la règle graduée du jeu
 * local, puis la réponse et sa source. Gorgées ou points selon l'ambiance de
 * CE téléphone ; « Question suivante » chez le meneur seulement.
 */

type DraftError = 'NOT_A_NUMBER' | 'BELOW_MIN' | 'TOO_LARGE'

function parseView(json: string | null | undefined): VdnClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as VdnClientView
    return Array.isArray(v.players) && Array.isArray(v.ranking) && typeof v.phase === 'string' ? v : null
  } catch {
    return null
  }
}

/** Lettre d'affiche du nombre envoyé : aussi grand que sa longueur le permet sur un téléphone. */
function numberSize(text: string): string {
  if (text.length <= 6) return 'text-[104px]'
  if (text.length <= 9) return 'text-[76px]'
  if (text.length <= 13) return 'text-[54px]'
  return 'text-[36px]'
}

export function VueDeNezOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.vue-de-nez')
  const tc = useTranslations('common')
  const tr = useTranslations('ranking.online')
  const locale = useLocale()
  const formats = useNumberFormats(locale)
  const reduceMotion = useReducedMotion() ?? false
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const { busy, actionError, sendAction } = useGameAction(room?.id)
  const formId = useId()
  const inputId = useId()
  const hintId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const actionsRef = useRef<HTMLDivElement>(null)
  /** Le formulaire vient de disparaître (envoi, « Annuler ») : « Corriger mon estimation » reprendra le focus. */
  const focusEditRef = useRef(false)

  const inGame = room?.gameId === 'vue-de-nez' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('vue-de-nez', inGame)
  const cosmetics = useMemberCosmetics(room)
  // Le serveur refuse « Question suivante » avant le temps de lecture (READING_TIME) : bouton grisé jusque-là.
  const continueUnlocked = useDeadline(view?.phase === 'reveal' ? view.continueAt : null)

  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(false)
  const [submitError, setSubmitError] = useState<DraftError | null>(null)
  const phaseKeyNow = view?.phaseKey ?? null
  const phaseNow = view?.phase ?? null

  // À chaque nouvelle PHASE, pas à chaque version : l'estimation d'un autre
  // fait monter la version et effaçait le nombre qu'on était en train de taper.
  useEffect(() => {
    setDraft('')
    setEditing(false)
    setSubmitError(null)
    focusEditRef.current = false
  }, [phaseKeyNow])

  // Révélation posée marqueur par marqueur ; un seul son, quand la réponse
  // tombe — toute la table l'entend de chaque téléphone à la fois.
  const bullseye = Boolean(view?.reveal?.results.some((r) => r.tag === 'bullseye'))
  const beat = useOnlineRevealBeat({
    phaseKey: phaseKeyNow,
    phase: phaseNow,
    count: view?.reveal?.results.length ?? 0,
    reduceMotion,
    onAnswer: () => playGameSound(bullseye ? 'correct' : 'reveal'),
  })

  // Le formulaire disparaît avec le champ ou le bouton qui avait le focus, qui
  // retombait sur <body> : « Corriger mon estimation » le reprend dès qu'il est
  // monté et actif (la vue du serveur peut arriver un rendu plus tard).
  useEffect(() => {
    const button = editButtonRef.current
    if (!focusEditRef.current || !button || button.disabled) return
    focusEditRef.current = false
    const active = document.activeElement
    if (active && active !== document.body) return
    button.focus({ preventScroll: true })
  })

  // Révélation : la barre change de bouton (« Question suivante » se débloque
  // après la pose) ; un focus perdu va au premier bouton actif, comme en local.
  const revealFocusKey =
    phaseNow === 'reveal' ? `${phaseKeyNow}|${beat === VDN_ALL_SHOWN}|${continueUnlocked}|${busy}` : ''
  useEffect(() => {
    if (!revealFocusKey) return
    const active = document.activeElement
    if (active && active !== document.body) return
    actionsRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [revealFocusKey])

  // ── Ticks de service ─────────────────────────────────────────────────────
  const live = Boolean(view && user && room && view.phase !== 'finished')
  // Échéances (question 60 s, révélation 30 s) : arbitrage par rang.
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: live,
    advance: view && view.phaseEndsAt !== null ? { phaseKey: view.phaseKey, dueAt: view.phaseEndsAt } : null,
  })
  // Un bot estime par tick, au tempo de son persona compté depuis le début de
  // la question (même formule que serviceTick) : les estimations des autres ne
  // repoussent plus son coup, un bot en retard part aussitôt.
  const pendingBot = view ? vdnPendingBot(view.phase, view.players) : undefined
  let botTick: { body: Record<string, unknown>; delayMs: number } | null = null
  if (view && pendingBot) {
    const now = Date.now()
    const tempoMs = botTickDelayMs(pendingBot.name, vdnBotTempoRand(pendingBot.id, view.phaseKey))
    botTick = {
      body: { action: 'bot' },
      delayMs: Math.max(ADVANCE_TICK_MIN_DELAY_MS, vdnBotDueAt(view.phaseEndsAt, tempoMs, now) - now),
    }
  }
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: live,
    botTick,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  if (!inGame) {
    return <GameOnlineLobby gameId="vue-de-nez" />
  }

  if (!view || !user || !room) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6">
        <Loader2 aria-hidden className="h-8 w-8 text-pop motion-safe:animate-spin" />
        <span className="sr-only">{tc('loading')}</span>
      </div>
    )
  }

  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const playerOf = (id: string) => view.players.find((p) => p.id === id)
  const nameOf = (id: string) => playerOf(id)?.name ?? '—'
  const verdictFor = (tag: VdnTag) =>
    soft
      ? t(`soft.verdict.${tag}`, { count: Math.abs(VDN_POINTS[tag]) })
      : t(`verdict.${tag}`, { count: VDN_SIPS[tag] })
  const question = view.question
  const withUnit = (value: string) => (question?.unit ? t('game.valueUnit', { value, unit: question.unit }) : value)
  const avatarOf = (id: string) => {
    const p = playerOf(id)
    return p ? (
      <span aria-hidden className="w-9 shrink-0 text-center text-3xl leading-none">
        <PlayerAvatarGlyph value={iconOf(p)} />
      </span>
    ) : null
  }

  // ── Fin de partie ────────────────────────────────────────────────────────
  if (view.phase === 'finished') {
    const winners = view.ranking.filter((row) => row.won)
    const title =
      winners.length === 1
        ? t('end.winner', { name: nameOf(winners[0].playerId) })
        : winners.length > 1
          ? t('end.tie', { names: winners.map((row) => nameOf(row.playerId)).join(', ') })
          : t('end.noWinner')
    const won = winners.some((row) => row.playerId === user.id)
    return (
      <OnlineEndScreen
        confetti={winners.length > 0}
        won={won}
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={listed(view.players, view.ranking)}
        header={
          <EndHeading title={title} className="soiree-pop">
            <p>{t('end.subtitle', { count: view.questionCount })}</p>
          </EndHeading>
        }
        ranking={
          <EndScores title={t('end.ranking')}>
            {view.ranking.map((row) => (
              <RankingRow
                key={row.playerId}
                position={row.rank}
                figure={avatarOf(row.playerId)}
                name={<OnlinePlayerName name={nameOf(row.playerId)} cosmetics={cosmetics.get(row.playerId)} />}
                mark={row.playerId === user.id ? tr('you') : undefined}
                value={t('end.points', { count: row.score, score: formats.full(row.score) })}
                note={
                  <>
                    <span className="block text-balance">
                      {t('end.tally', { closest: row.tally.closest, bullseye: row.tally.bullseye, farthest: row.tally.farthest })}
                    </span>
                    {!soft && (
                      <span className="block">{t('end.sips', { given: sipsGiven(row.tally), drunk: sipsDrunk(row.tally) })}</span>
                    )}
                  </>
                }
                mine={row.playerId === user.id}
                lead={row.won}
              />
            ))}
          </EndScores>
        }
        xp={<XpGainBanner won={won} playerIds={view.players.map((p) => p.id)} className="w-full max-w-md" />}
      />
    )
  }

  // ── Partie en cours ──────────────────────────────────────────────────────
  const isAnswering = view.phase === 'answering'
  const seat = playerOf(user.id)
  const seated = Boolean(seat && !seat.isBot && !seat.leftAt)
  const active = view.players.filter((p) => !p.leftAt)
  const answeredCount = active.filter((p) => p.hasAnswered).length
  const leftPlayer = view.players.find((p) => !p.isBot && p.leftAt)
  const isLast = view.questionNumber >= view.questionCount
  const revealDone = beat === VDN_ALL_SHOWN
  // « Question suivante » : le meneur seul (le serveur refuse les autres), la suite arrive sinon à l'échéance.
  const leader = vdnRevealLeader(view.players)
  const isLeader = leader?.id === user.id

  // Saisie simultanée : SANS verrou de version (l'estimation d'un autre le
  // ferait sauter, et le 409 est muet), plus un renvoi si l'écriture a perdu
  // la course côté serveur.
  const sendUnlocked = async (body: Record<string, unknown>) => {
    const res = await sendAction(body)
    return res?.status === 409 ? sendAction(body) : res
  }

  const min = question?.min ?? 0
  const parsed = parseEstimateInput(draft, formats.decimal)
  let draftError: DraftError | null = submitError
  if (!draftError && draft.trim() !== '' && draft.trim() !== '-' && parsed === null) draftError = 'NOT_A_NUMBER'
  if (!draftError && parsed !== null && Math.abs(parsed) > VDN_MAX_ABS_ESTIMATE) draftError = 'TOO_LARGE'
  if (!draftError && parsed !== null && parsed < min) draftError = 'BELOW_MIN'
  const errorText =
    draftError === null
      ? null
      : draftError === 'NOT_A_NUMBER'
        ? t('game.input.errors.notANumber')
        : draftError === 'BELOW_MIN'
          ? t('game.input.errors.belowMin', { min: formats.full(min) })
          : t('game.input.errors.tooLarge')
  const showForm = isAnswering && seated && (view.myEstimate === null || editing)

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    if (!showForm || busy) return
    const value = parseEstimateInput(draft, formats.decimal)
    if (value === null) {
      setSubmitError('NOT_A_NUMBER')
      return
    }
    if (draftError) return
    const res = await sendUnlocked({ action: 'estimate', value })
    if (res?.ok) {
      focusEditRef.current = true
      setDraft('')
      setEditing(false)
      setSubmitError(null)
      playGameSound('turn')
    }
  }

  const startEditing = () => {
    // Le champ rendu tout de suite, puis le focus DANS le geste : iOS n'ouvre le clavier qu'ainsi.
    flushSync(() => {
      setEditing(true)
      setDraft(view.myEstimate !== null ? sanitizeEstimateDraft(formats.full(view.myEstimate)) : '')
      setSubmitError(null)
    })
    const input = inputRef.current
    if (!input) return
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  }

  const cancelEditing = () => {
    focusEditRef.current = true
    setEditing(false)
  }

  const toggleSign = () => {
    setDraft((d) => (d.startsWith('-') ? d.slice(1) : `-${d}`))
    setSubmitError(null)
    // Dans le geste : le clavier reste ouvert sur iOS.
    inputRef.current?.focus()
  }

  // ── Révélation ───────────────────────────────────────────────────────────
  const revealed = view.phase === 'reveal' ? view.reveal : null
  const results = revealed?.results ?? []
  const markers: RulerMarker[] = view.players.flatMap((p) => {
    const row = results.find((r) => r.playerId === p.id)
    return row
      ? [
          {
            id: p.id,
            value: row.estimate,
            label: formats.short(row.estimate),
            player: { name: p.name },
            avatar: <PlayerAvatarGlyph value={iconOf(p)} />,
            tone: row.tag ? TAG_TONE[row.tag] : null,
          },
        ]
      : []
  })
  const scale = revealed ? scaleFor(revealed.answer, results.map((r) => r.estimate)) : null
  const myRow = results.find((r) => r.playerId === user.id)
  const silent = view.players.filter((p) => !results.some((r) => r.playerId === p.id))
  const allEqual = results.length > 1 && results.every((r) => r.tag === null)
  const revealNote =
    results.length === 0
      ? t('online.nobodyAnswered')
      : results.length === 1
        ? t('online.singleAnswer')
        : allEqual
          ? t(soft ? 'soft.verdict.allEqual' : 'verdict.allEqual')
          : null
  // Région montée en permanence : l'envoi s'annonce (le bloc « Estimation envoyée » n'est pas une région live).
  const liveText =
    revealed && revealDone
      ? [
          t('game.reveal.live', { answer: withUnit(formats.full(revealed.answer)) }),
          ...results.flatMap((r) =>
            r.tag ? [t('game.reveal.liveRow', { name: nameOf(r.playerId), verdict: verdictFor(r.tag) })] : []
          ),
          revealNote ?? '',
        ]
          .filter(Boolean)
          .join(' ')
      : isAnswering && seated && view.myEstimate !== null && !showForm
        ? t('online.sealedTitle')
        : ''

  let content: ReactNode = null
  let actions: ReactNode = null

  if (isAnswering) {
    content = (
      <>
        {showForm ? (
          <form
            id={formId}
            onSubmit={(event) => void submit(event)}
            autoComplete="off"
            className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5"
          >
            <label htmlFor={inputId} className="block font-poster text-[34px] leading-none">
              {t('online.yourEstimate')}
            </label>
            <div className="mt-3 flex items-stretch gap-2">
              {min < 0 ? (
                <Button
                  type="button"
                  variant="quiet"
                  size="gameIcon"
                  className="h-16 w-14 shrink-0"
                  onClick={toggleSign}
                  aria-label={t('game.input.sign')}
                >
                  <Diff aria-hidden className="h-6 w-6" />
                </Button>
              ) : null}
              <div className="flex min-w-0 flex-1 items-center rounded-xl border-[2.5px] border-coal bg-carton px-4 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-focus">
                <input
                  ref={inputRef}
                  id={inputId}
                  value={draft}
                  onChange={(event) => {
                    setDraft(sanitizeEstimateDraft(event.target.value))
                    setSubmitError(null)
                  }}
                  inputMode="decimal"
                  enterKeyHint="send"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={24}
                  placeholder={t('game.input.placeholder')}
                  aria-describedby={hintId}
                  aria-invalid={draftError ? true : undefined}
                  // globals.css force 16 px sur les champs des téléphones (zoom d'iOS) : le `:not(#x)` passe devant, 36 px ne zoome pas.
                  className="h-16 w-full min-w-0 flex-1 bg-transparent font-poster text-[36px] tabular-nums [&:not(#x)]:!text-[36px] text-coal placeholder:text-coal/60 focus:outline-none focus-visible:outline-none"
                />
                {question?.unit ? (
                  <span className="ml-2 max-w-[40%] shrink-0 truncate text-[17px] font-bold text-coal">{question.unit}</span>
                ) : null}
              </div>
            </div>
            <p
              id={hintId}
              aria-live="polite"
              className={cn(
                'mt-2 min-h-[2.75rem]',
                errorText
                  ? 'text-[15px] font-bold leading-snug text-red-300'
                  : parsed !== null
                    ? 'break-words text-center font-poster text-[40px] leading-[1.1] tabular-nums'
                    : 'text-[15px] font-medium leading-snug'
              )}
            >
              {errorText ??
                (parsed !== null ? t('game.input.preview', { value: formats.full(parsed) }) : t('game.input.hint'))}
            </p>
          </form>
        ) : seated && view.myEstimate !== null ? (
          <section className="flex flex-col items-center gap-2 py-2 text-center">
            <p className="inline-flex items-center gap-2 rounded-2xl border-2 border-coal bg-emerald-600 px-4 py-2 font-poster text-[26px] leading-[0.95] text-cream">
              <Check aria-hidden className="h-5 w-5 shrink-0" strokeWidth={4} />
              {t('online.sealedTitle')}
            </p>
            <p className="max-w-full break-words text-pop">
              <span className={cn('font-poster tabular-nums', numberSize(formats.full(view.myEstimate)), 'leading-[0.95]')}>
                {formats.full(view.myEstimate)}
              </span>
              {question?.unit ? <span className="ml-2 text-[17px] font-bold text-ink">{question.unit}</span> : null}
            </p>
            <p className="max-w-sm text-pretty text-base font-medium leading-snug">{t('online.sealedHint')}</p>
          </section>
        ) : (
          <p className="text-balance py-2 text-center font-poster text-[30px] leading-[0.95]">{t('online.spectating')}</p>
        )}

        <section className="border-t-2 border-dashed border-line/40 pt-4">
          <h2 className="mb-3 text-center text-[15px] font-bold text-pop">
            {t('game.answered', { count: answeredCount, total: active.length })}
          </h2>
          <ul className="flex flex-wrap justify-center gap-2">
            {view.players.map((p) => {
              const away = Boolean(p.leftAt)
              const done = p.hasAnswered && !away
              return (
                <li
                  key={p.id}
                  className={cn(
                    'inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-full border-2 px-3.5 text-[17px] font-semibold',
                    done
                      ? 'border-coal bg-emerald-700 text-cream'
                      : away
                        ? 'border-dashed border-line/60'
                        : 'border-line bg-sheet'
                  )}
                >
                  <span aria-hidden className="shrink-0 text-xl leading-none">
                    <PlayerAvatarGlyph value={iconOf(p)} />
                  </span>
                  <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="min-w-0 truncate" />
                  {done && (
                    <>
                      <Check aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} />
                      <span className="sr-only">{` (${t('game.chipDone')})`}</span>
                    </>
                  )}
                  {away && (
                    <>
                      <WifiOff aria-hidden className="h-4 w-4 shrink-0" />
                      <span className="sr-only">{` (${t('online.awayTag')})`}</span>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      </>
    )
    if (showForm) {
      actions = (
        <div className="flex gap-2">
          {editing && (
            <Button variant="quiet" size="gameLg" className="shrink-0" disabled={busy} onClick={cancelEditing}>
              {tc('cancel')}
            </Button>
          )}
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="gameLg"
            className="min-w-0 flex-1"
            disabled={busy || parsed === null || draftError !== null}
          >
            {busy ? <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 motion-safe:animate-spin" /> : null}
            {t('game.input.submit')}
          </Button>
        </div>
      )
    } else if (seated && view.myEstimate !== null) {
      actions = (
        <Button ref={editButtonRef} variant="quiet" size="gameLg" className="w-full" disabled={busy} onClick={startEditing}>
          {t('online.edit')}
        </Button>
      )
    }
  } else if (revealed && scale) {
    content = (
      <>
        <section className="rounded-[18px] border-[2.5px] border-line bg-sheet px-2 pb-3 pt-4">
          {/* La place de la réponse est tenue dès l'arrivée : la règle ne descend pas quand elle tombe. */}
          <div className="mx-2 border-b-2 border-dashed border-line/40 pb-3 text-center">
            <p className="text-base font-bold text-pop">{t('game.reveal.answer')}</p>
            {revealDone ? (
              <p
                className={cn(
                  'break-words font-poster tabular-nums text-pop',
                  formats.full(revealed.answer).length <= 9 ? 'text-[72px]' : 'text-[52px]',
                  'leading-[0.95]'
                )}
              >
                {formats.full(revealed.answer)}
                {question?.unit ? (
                  <>
                    {' '}
                    <span className="font-sans text-[17px] font-bold text-ink">{question.unit}</span>
                  </>
                ) : null}
              </p>
            ) : (
              <p aria-hidden className="font-poster text-[72px] leading-[0.95] text-ink/20">
                ?
              </p>
            )}
          </div>
          <div className="pt-4">
            <VdnRuler
              scale={scale}
              markers={markers}
              shownCount={beat}
              answer={revealDone ? { value: revealed.answer, label: formats.short(revealed.answer) } : null}
              startLabel={formats.short(scale.min)}
              endLabel={formats.short(scale.max)}
              reduceMotion={reduceMotion}
            />
          </div>
          {scale.kind === 'log' ? <p className="mt-1 px-2 text-right text-sm font-medium text-ink/75">{t('game.reveal.logScale')}</p> : null}
          {revealDone ? (
            <p className="mt-1 px-2 text-center text-sm font-medium text-ink/75">{t('game.reveal.source', { source: revealed.source })}</p>
          ) : null}
        </section>
        {revealDone ? (
          <section className="space-y-3">
            {revealNote ? <p className="text-balance text-center font-poster text-[30px] leading-[0.95]">{revealNote}</p> : null}
            <ul className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-1">
              {results.map((row) => (
                <RankingRow
                  key={row.playerId}
                  className={cn(
                    'border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0',
                    // Rien gagné, rien bu : pas de points de conduite vers une place vide.
                    !row.tag && '[&_.dots-leader]:invisible'
                  )}
                  figure={avatarOf(row.playerId)}
                  name={<OnlinePlayerName name={nameOf(row.playerId)} cosmetics={cosmetics.get(row.playerId)} />}
                  mark={row.playerId === user.id ? tr('you') : undefined}
                  value={
                    row.tag ? (
                      TAG_TONE[row.tag] === 'win' ? (
                        <span className="rounded-lg border-2 border-coal bg-gold px-2 text-[26px] text-coal">{verdictFor(row.tag)}</span>
                      ) : (
                        <span className="text-red-300">{verdictFor(row.tag)}</span>
                      )
                    ) : (
                      ''
                    )
                  }
                  note={
                    <span className="tabular-nums">
                      {row.tag === 'bullseye' ? <b className="mr-1 text-pop">{t('game.reveal.bullseye')}</b> : null}
                      {t('game.reveal.row', { estimate: formats.full(row.estimate), gap: formats.full(row.gap) })}
                    </span>
                  }
                />
              ))}
              {silent.map((p) => (
                <RankingRow
                  key={p.id}
                  className="border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0"
                  figure={avatarOf(p.id)}
                  name={<OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} />}
                  mark={p.id === user.id ? tr('you') : undefined}
                  value={<span className="font-sans text-[15px] font-semibold text-ink/75">{t('online.noAnswer')}</span>}
                />
              ))}
            </ul>
          </section>
        ) : null}
      </>
    )
    if (isLeader) {
      actions = (
        <Button
          variant="primary"
          size="gameLg"
          className="w-full whitespace-normal"
          disabled={busy || !continueUnlocked || !revealDone}
          onClick={() => void sendUnlocked({ action: 'continue' })}
        >
          {isLast ? t('game.reveal.toRanking') : t('game.reveal.next')}
        </Button>
      )
    }
  }

  // Ma conséquence, la même que dans la liste, là où le regard se pose : elle attend que la réponse soit tombée.
  const myVerdict = (revealed && revealDone && myRow?.tag) || null
  // Le meneur a son bouton : la consigne d'attente ne lui sert que s'il n'a rien d'autre à lire.
  const waitHint = isAnswering
    ? null
    : leader && !isLeader
      ? t('online.leaderNext', { name: leader.name })
      : myVerdict
        ? null
        : t('online.autoNext')

  return (
    <>
      <div className={cn('flex flex-1 flex-col gap-3 p-3 sm:mx-auto sm:w-full sm:max-w-lg', onlineActionBarPadding('tall'))}>
        <PhaseHeader
          round={t('game.progress', { current: view.questionNumber, total: view.questionCount })}
          phase={isAnswering ? t('online.phaseAnswer') : t('online.phaseReveal')}
          endsAt={view.phaseEndsAt}
          total={isAnswering ? VDN_ANSWER_MS : VDN_REVEAL_MS}
          right={<TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />}
        />
        {tutorial.open && <GameTutorialModal gameId="vue-de-nez" onClose={tutorial.close} />}

        <p role="status" aria-live="polite" className="sr-only">
          {liveText}
        </p>

        {leftPlayer?.leftAt ? (
          <Notice className="font-semibold">
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('online.waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </Notice>
        ) : null}

        {question ? (
          isAnswering ? (
            <QuestionCard
              number={view.questionNumber}
              theme={t(`themes.${question.theme}`)}
              text={question.text}
              compact={showForm}
            />
          ) : (
            // À la révélation, la question n'est plus qu'un rappel : la réponse et la règle prennent sa place.
            <p className="text-balance text-center text-base font-semibold leading-snug">{typeset(question.text)}</p>
          )
        ) : null}

        {content}
      </div>

      <OnlineActionBar
        status={actionError ? <span className="font-bold text-red-300">{actionError}</span> : null}
        maxWidthClass="max-w-lg"
        // Montée toute la partie pour sa région live, invisible quand elle n'a rien à dire.
        className={cn(!actions && !waitHint && !myVerdict && !actionError && 'border-t-0 bg-transparent')}
      >
        {myVerdict ? (
          <div className={cn('text-center', TAG_TONE[myVerdict] === 'win' ? 'text-emerald-300' : 'text-red-300', actions && 'mb-2.5')}>
            <p className="text-[15px] font-semibold leading-snug text-ink">{t(`online.mineWhy.${myVerdict}`)}</p>
            <p className="text-balance font-poster text-[34px] leading-[0.95]">
              {soft ? verdictFor(myVerdict) : t(`online.mine.${myVerdict}`)}
            </p>
          </div>
        ) : null}
        {waitHint ? (
          <p className={cn('text-balance text-center text-[15px] font-semibold leading-snug', actions && 'mb-2', myVerdict && 'mt-1.5')}>
            {waitHint}
          </p>
        ) : null}
        <div ref={actionsRef}>{actions}</div>
      </OnlineActionBar>
    </>
  )
}
