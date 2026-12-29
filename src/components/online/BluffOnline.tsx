"use client"

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { Ban, Check, Loader2 } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { OnlineEndScreen } from './OnlineEndScreen'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseCountdownLaunch } from './PhaseCountdownLaunch'
import { PhaseHeader } from './PhaseHeader'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/Spinner'
import { BistroCard } from '@/components/ui/BistroCard'
import { Notice } from '@/components/ui/Notice'
import { pageField } from '@/components/ui/input'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { typeset } from '@/i18n/typography'
import { scored } from '@/lib/corner/end-stage'
import { cn } from '@/lib/utils'
import {
  BLUFF_FAKE_MAX_LEN,
  BLUFF_REVEAL_BOT_TICK_MS,
  BLUFF_SUBMIT_MS,
  BLUFF_VOTE_MS,
  type BluffClientView,
} from '@/lib/bluff/engine'
import { botAvatarFromName, botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useDeadline } from '@/hooks/useDeadline'
import { useGameAction } from '@/hooks/useGameAction'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, useMemberCosmetics } from './OnlinePlayerTag'
import { XpGainBanner } from './XpGainBanner'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'

/**
 * LE GRAND BLUFF en ligne (serveur-autoritaire). Vue déjà filtrée : les
 * bluffs des autres n'arrivent jamais avant le reveal, les candidats de vote
 * sont anonymisés (`voteOptions`, jamais `isReal`/`authorId`). `submit` et
 * `vote` sont des phases SIMULTANÉES — pas de « tour » individuel, juste une
 * échéance commune (tick `advance`), donc pas de TurnBanner.
 */

function parseView(json: string | null | undefined): BluffClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as BluffClientView
    return Array.isArray(v.players) && typeof v.phase === 'string' ? v : null
  } catch {
    return null
  }
}

/** Pastille d'état d'une réponse (« Ton vote », « Ton bluff ») : signe + texte, jamais la couleur seule. */
function AnswerTag({ icon, children, tone }: { icon: 'check' | 'ban'; children: string; tone: 'gold' | 'plain' }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-2 px-2.5 py-0.5 text-sm font-bold',
        tone === 'gold' ? 'border-coal bg-carton text-coal' : 'border-line bg-sheet text-ink'
      )}
    >
      {icon === 'check' ? (
        <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={4} />
      ) : (
        <Ban aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
      )}
      {children}
    </span>
  )
}

/** La question de la manche, en très grand tant qu'on y répond ; en petit quand les réponses tombent. */
function PromptCard({ label, prompt, small, children }: { label: string; prompt: string; small?: boolean; children?: ReactNode }) {
  const size = small
    ? 'text-[24px]'
    : prompt.length <= 50
      ? 'text-[40px]'
      : prompt.length <= 90
        ? 'text-[34px] [@media(max-height:700px)]:text-[28px]'
        : 'text-[28px] [@media(max-height:700px)]:text-[24px]'
  return (
    <div className={cn('shrink-0 rounded-[22px] border-[3px] border-line bg-sheet px-4 text-center', small ? 'py-3 [@media(max-height:700px)]:py-2' : 'py-4')}>
      <p className="text-[15px] font-bold text-pop">{label}</p>
      <p className={cn('mt-1 text-balance break-words font-poster', size, 'leading-[0.98]')}>
        {typeset(prompt)}
      </p>
      {children}
    </div>
  )
}

export function BluffOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom, fetchRoom } = useOnlineRoom()
  const t = useTranslations('games.bluff.game')
  const tc = useTranslations('common')
  const tr = useTranslations('ranking.online')
  const reduceMotion = useReducedMotion()
  const { busy: posting, actionError, sendAction: postAction } = useGameAction(room?.id)
  // Relecture de la salle entre deux essais d'une intention (cf. sendIntent) :
  // le hook n'est plus « occupé », mais le geste n'est pas fini.
  const [retrying, setRetrying] = useState(false)
  const busy = posting || retrying
  const [fakeInput, setFakeInput] = useState('')
  // Vote en deux temps : le toucher SÉLECTIONNE une réponse, le bouton de la
  // barre l'envoie — le moteur refuse tout second vote (ALREADY_VOTED).
  const [pick, setPick] = useState<string | null>(null)
  const [sending, setSending] = useState<string | null>(null)

  const inGame = room?.gameId === 'bluff' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('bluff', inGame)
  const cosmetics = useMemberCosmetics(room)
  // Le moteur refuse « Manche suivante » avant le temps de lecture
  // (READING_TIME) : le bouton reste grisé, décompte affiché, jusque-là.
  const continueUnlocked = useDeadline(view?.continueAt ?? null)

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

  // Ticks « arbitre » (bots en attente + remplacement), avec secours par rang
  // (cf. useBotReferee). submit/vote sont simultanés → pas d'acteur unique.
  const pendingBot =
    view?.phase === 'submit'
      ? view.players.find((p) => p.isBot && !p.hasSubmitted)
      : view?.phase === 'vote'
        ? view.players.find((p) => p.isBot && !p.hasVoted)
        : undefined
  const revealActorIsBot = Boolean(
    view?.phase === 'reveal' && view.players.find((p) => p.id === room?.currentTurnUserId)?.isBot
  )
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick:
      pendingBot || revealActorIsBot
        ? {
            body: { action: 'bot' },
            delayMs: view?.phase === 'reveal' ? BLUFF_REVEAL_BOT_TICK_MS : botTickDelayMs(pendingBot?.name),
          }
        : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  // Champ et sélection repartent à zéro à chaque nouvelle PHASE, pas à chaque
  // version : chaque bluff ou vote d'un autre joueur fait monter la version,
  // et effaçait la phrase qu'on était en train de taper.
  const phaseKey = view?.phaseKey
  useEffect(() => {
    setFakeInput('')
    setPick(null)
  }, [phaseKey])

  if (!inGame) {
    return <GameOnlineLobby gameId="bluff" />
  }

  if (!view || !user || !room) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6">
        <Spinner label={tc('loading')} />
      </div>
    )
  }

  const finished = view.phase === 'finished'
  const reveal = view.lastReveal
  const continueLocked = view.continueAt != null && !continueUnlocked
  const isLastRound = view.promptIdx + 1 >= view.totalRounds

  const nameOf = (id: string | null | undefined) =>
    view.players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'

  // Verrou de version conservé ; le hook lit la réponse et annonce les refus.
  const sendAction = (body: Record<string, unknown>) =>
    postAction({ ...body, expectedVersion: room.stateVersion })
  // Bluffs et votes sont SIMULTANÉS : celui d'un autre joueur (ou d'un bot)
  // arrivé entre-temps fait sauter le verrou, et le 409 est muet — le vote
  // validé dans la barre ne partait pas, sans un mot. On relit la salle et on
  // retente une fois si la phase n'a pas bougé : le moteur revalide tout, et
  // c'est la retentative qui parle si elle échoue.
  const sendIntent = async (body: Record<string, unknown>) => {
    const res = await sendAction(body)
    if (res?.status !== 409) return res
    setRetrying(true)
    try {
      const fresh = await fetchRoom()
      if (!fresh || parseView(fresh.gameStateJson)?.phaseKey !== view.phaseKey) return res
      return await postAction({ ...body, expectedVersion: fresh.stateVersion })
    } finally {
      setRetrying(false)
    }
  }

  const fakeTrimmed = fakeInput.trim()
  const fakeOk = fakeTrimmed.length > 0 && fakeTrimmed.length <= BLUFF_FAKE_MAX_LEN
  const totalPhaseMs = view.phase === 'submit' ? BLUFF_SUBMIT_MS : BLUFF_VOTE_MS
  const submittedCount = view.players.filter((p) => p.hasSubmitted).length
  const votedCount = view.players.filter((p) => p.hasVoted).length
  const total = view.players.length

  // ── Écran de fin ─────────────────────────────────────────────────────────
  if (finished) {
    const sorted = [...view.players].sort((a, b) => b.score - a.score)
    const won = view.winnerId === user.id
    return (
      <OnlineEndScreen
        confetti
        won={won}
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={scored(view.players, (p) => p.score)}
        header={
          <EndHeading
            title={view.winnerId ? t('victory.winnerIs', { name: nameOf(view.winnerId) }) : t('victory.tie')}
            className="soiree-pop"
          />
        }
        ranking={
          <EndScores title={t('victory.finalScore')}>
            {sorted.map((p) => (
              <RankingRow
                key={p.id}
                position={sorted.findIndex((q) => q.score === p.score) + 1}
                figure={<span className="text-3xl" aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>}
                name={<OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} />}
                mark={p.id === user.id ? tr('you') : undefined}
                value={p.score}
                mine={p.id === user.id}
                lead={p.id === view.winnerId}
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
  const leftPlayer = view.players.find((p) => !p.isBot && p.leftAt)
  const voting = view.phase === 'vote' && Boolean(view.voteOptions)
  const pickedOption = voting && pick ? view.voteOptions?.find((o) => o.candidateId === pick) : undefined
  const canSubmit = view.phase === 'submit' && !view.myFake
  const canVote = voting && !view.myVote

  const submitFake = () => {
    if (!fakeOk || busy) return
    void sendIntent({ action: 'submit-fake', text: fakeTrimmed })
  }

  const confirmVote = async () => {
    if (!pickedOption || busy) return
    setSending(pickedOption.candidateId)
    const res = await sendIntent({ action: 'vote', candidateId: pickedOption.candidateId })
    setSending(null)
    // Échec : la sélection reste, on peut renvoyer.
    if (res?.ok) setPick(null)
  }

  const phaseLabel =
    view.phase === 'submit' ? t('phaseTitle.submit') : view.phase === 'vote' ? t('phaseTitle.vote') : t('phaseTitle.reveal')

  // L'état sous le pouce : un refus du serveur d'abord (3 s), sinon où en est la table.
  const barStatus = actionError ? (
    <span className="font-semibold text-red-300">{actionError}</span>
  ) : view.phase === 'submit' ? (
    t('submitProgress', { count: submittedCount, total })
  ) : view.phase === 'vote' ? (
    t('voteProgress', { count: votedCount, total })
  ) : undefined

  // Pendant qu'on attend : qui a déjà joué, qui réfléchit encore.
  const waitingOn = view.phase === 'submit' && view.myFake ? 'submit' : view.phase === 'vote' && view.myVote ? 'vote' : null
  const doneList = waitingOn && (
    <ul className="flex flex-wrap justify-center gap-1.5">
      {view.players
        .filter((p) => !p.leftAt)
        .map((p) => {
          const done = waitingOn === 'submit' ? p.hasSubmitted : p.hasVoted
          return (
            <li
              key={p.id}
              className={cn(
                'flex min-w-0 max-w-full items-center gap-1.5 rounded-full border-2 px-3 py-1 text-[15px] font-semibold',
                done ? 'border-line bg-sheet' : 'border-dashed border-line/50'
              )}
            >
              <span aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>
              <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="truncate" />
              {done && (
                <span aria-hidden className="-mr-1.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-600 text-cream">
                  <Check className="h-3 w-3" strokeWidth={4} />
                </span>
              )}
            </li>
          )
        })}
    </ul>
  )

  // Au reveal : la vraie réponse à part, puis les bluffs, les plus payants d'abord.
  const truth = view.phase === 'reveal' ? reveal?.candidates.find((c) => c.isReal) : undefined
  const bluffs =
    view.phase === 'reveal' && reveal
      ? reveal.candidates.filter((c) => !c.isReal).sort((a, b) => b.votes.length - a.votes.length)
      : []
  const votersOf = (votes: string[]) =>
    votes.length > 0 ? t('reveal.votedBy', { names: votes.map((id) => nameOf(id)).join(', ') }) : t('reveal.noVotes')

  return (
    <>
    <div className={cn('mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 p-3 text-ink', onlineActionBarPadding('tall'))}>
      <PhaseHeader
        round={t('round', { n: view.promptIdx + 1, total: view.totalRounds })}
        phase={phaseLabel}
        endsAt={view.phaseEndsAt}
        total={totalPhaseMs}
        right={<TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />}
      />

      {/* Bannière retour */}
      {leftPlayer?.leftAt && (
        <Notice>
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </Notice>
      )}

      {/* Question + consigne de la phase */}
      {view.prompt && (
        <PromptCard label={t('promptLabel')} prompt={view.prompt} small={view.phase !== 'submit'}>
          {canSubmit && <p className="mt-2.5 text-pretty text-base font-semibold leading-snug">{t('submitPrompt')}</p>}
          {/* Écran court : la barre du bas dit déjà « Choisis une réponse », les réponses passent avant. */}
          {canVote && (
            <p className="mt-2 text-pretty text-[15px] font-semibold leading-snug [@media(max-height:700px)]:hidden">{t('votePickHint')}</p>
          )}
        </PromptCard>
      )}

      {/* Bluff envoyé : on le relit en entier, le champ est parti */}
      {view.phase === 'submit' && view.myFake && (
        <div className="space-y-3 py-2 text-center">
          <p className="text-balance font-poster text-[30px] leading-[0.95]">{t('myFakeLabel')}</p>
          <p className="break-words rounded-[18px] border-[2.5px] border-line bg-gold px-4 py-3 font-poster text-[30px] leading-[0.98] text-coal">
            {t('quoted', { text: view.myFake })}
          </p>
          {doneList}
        </div>
      )}

      {/* Vote : choisir une réponse (texte entier), puis valider dans la barre */}
      {voting && (
        <ul className="space-y-2" aria-label={t('votePrompt')}>
          {view.voteOptions!.map((opt) => {
            const isMine = opt.candidateId === view.myCandidateId
            const chosen = view.myVote === opt.candidateId
            const selected = !view.myVote && pick === opt.candidateId
            const pending = sending === opt.candidateId
            const locked = Boolean(view.myVote) || busy
            const disabled = isMine || locked
            return (
              <li key={opt.candidateId}>
                <button
                  type="button"
                  onClick={() => setPick((cur) => (cur === opt.candidateId ? null : opt.candidateId))}
                  disabled={disabled}
                  aria-pressed={chosen || selected}
                  className={cn(
                    'flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-[2.5px] px-4 py-2.5 text-left transition-colors',
                    chosen || selected ? 'border-coal bg-gold text-coal' : 'border-line bg-sheet text-ink',
                    !disabled && !selected && 'hover:bg-gold/40 active:bg-gold/40',
                    isMine && 'border-dashed border-line/50 bg-transparent text-ink/75',
                    !isMine && locked && !chosen && !pending && 'opacity-60'
                  )}
                >
                  <span className="min-w-0 flex-1 whitespace-normal break-words font-poster text-[26px] leading-[0.98]">
                    {t('quoted', { text: opt.text })}
                  </span>
                  {pending ? (
                    <span className="shrink-0">
                      <Loader2 aria-hidden className="h-5 w-5 motion-safe:animate-spin" />
                      <span className="sr-only">{tc('sending')}</span>
                    </span>
                  ) : chosen ? (
                    <AnswerTag icon="check" tone="gold">{t('yourVote')}</AnswerTag>
                  ) : isMine ? (
                    <AnswerTag icon="ban" tone="plain">{t('yourFake')}</AnswerTag>
                  ) : selected ? (
                    <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-coal text-cream">
                      <Check className="h-4 w-4" strokeWidth={4} />
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {view.phase === 'vote' && view.myVote && doneList}

      {/* Révélation */}
      <AnimatePresence>
        {view.phase === 'reveal' && reveal && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-3"
          >
            <div className="rounded-[22px] border-[3px] border-coal bg-emerald-600 px-4 py-3 text-center text-cream">
              <p className="flex items-center justify-center gap-1.5 font-poster text-[24px] leading-none">
                <Check aria-hidden className="h-5 w-5" strokeWidth={4} />
                {t('reveal.realTag')}
              </p>
              <p className="mt-1.5 text-balance break-words font-poster text-[46px] leading-[0.92]">{reveal.realAnswer}</p>
              {truth && (
                <p className="mt-2 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-emerald-800 px-3 py-1.5 text-[15px] font-bold">
                  <span className="min-w-0 break-words">{votersOf(truth.votes)}</span>
                  {truth.votes.includes(user.id) && <AnswerTag icon="check" tone="gold">{t('yourVote')}</AnswerTag>}
                </p>
              )}
            </div>

            <BistroCard className="px-5 pb-3 pt-4">
              <p className="text-center font-poster text-[32px] leading-none text-pop">{t('reveal.bluffsTitle')}</p>
              <ul className="mt-1">
                {bluffs.map((c) => (
                  <li key={c.candidateId} className="border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0">
                    <p className="break-words font-poster text-[29px] leading-[0.98]">{t('quoted', { text: c.text })}</p>
                    <p className="mt-0.5 text-[15px] font-semibold leading-snug">{t('reveal.bluffBy', { name: nameOf(c.authorId) })}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <p
                        className={cn(
                          'min-w-0 break-words text-[15px] leading-snug',
                          c.votes.length > 0
                            ? 'rounded-xl border-2 border-coal bg-suit-red px-2.5 py-0.5 font-bold text-cream'
                            : 'font-medium text-ink/75'
                        )}
                      >
                        {votersOf(c.votes)}
                      </p>
                      {c.votes.includes(user.id) && <AnswerTag icon="check" tone="gold">{t('yourVote')}</AnswerTag>}
                    </div>
                  </li>
                ))}
              </ul>
            </BistroCard>

            {Object.keys(reveal.pointsAwarded).length > 0 && (
              <div className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-3">
                <p className="font-poster text-[28px] leading-none text-pop">{t('reveal.pointsTitle')}</p>
                <ul className="mt-1">
                  {Object.entries(reveal.pointsAwarded)
                    .sort((a, b) => b[1] - a[1])
                    .map(([id, pts]) => (
                      <li key={id} className="flex items-baseline gap-2 py-0.5">
                        <span className="min-w-0 truncate text-base font-semibold">{nameOf(id)}</span>
                        <span aria-hidden className="dots-leader" />
                        <span className="shrink-0 font-poster text-[29px] leading-none tabular-nums">+{pts}</span>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>

    {/* L'action du moment, sous le pouce. Barre montée toute la partie : sa
        ligne d'état n'est annoncée que si elle change barre déjà montée. */}
    <OnlineActionBar status={barStatus} maxWidthClass="max-w-lg">
      {canSubmit && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            submitFake()
          }}
        >
          <input
            value={fakeInput}
            onChange={(e) => setFakeInput(e.target.value)}
            maxLength={BLUFF_FAKE_MAX_LEN}
            placeholder={t('submitPlaceholder')}
            aria-label={t('submitPlaceholder')}
            enterKeyHint="send"
            autoComplete="off"
            // Tuto ouvert (première partie) : le champ ne lui vole pas le focus.
            autoFocus={!tutorial.open}
            className={cn(pageField, 'min-w-0 flex-1 border-line bg-paper text-ink placeholder:text-ink/75')}
          />
          <Button
            type="submit"
            variant="primary"
            size="gameLg"
            disabled={busy || !fakeOk}
            aria-label={t('submitSend')}
            className="h-[58px] shrink-0"
          >
            {busy && <Loader2 aria-hidden className="mr-2 h-5 w-5 motion-safe:animate-spin" />}
            <span>{tc('send')}</span>
          </Button>
        </form>
      )}
      {canVote && (
        <Button
          variant="primary"
          size="gameLg"
          className="w-full"
          disabled={!pickedOption || busy}
          onClick={() => void confirmVote()}
        >
          {sending ? tc('sending') : pickedOption ? t('voteConfirm') : t('votePickFirst')}
        </Button>
      )}
      {view.phase === 'reveal' && reveal && (
        <Button
          variant="primary"
          size="gameLg"
          className="w-full"
          disabled={busy || continueLocked}
          onClick={() => void sendAction({ action: 'continue' })}
        >
          {continueLocked ? (
            <PhaseCountdown endsAt={view.continueAt}>
              {({ seconds }) =>
                isLastRound ? t('reveal.seeResultIn', { seconds }) : t('reveal.continueIn', { seconds })
              }
            </PhaseCountdown>
          ) : isLastRound ? (
            t('reveal.seeResult')
          ) : (
            t('reveal.continue')
          )}
        </Button>
      )}
    </OnlineActionBar>

    <AnimatePresence>
      {tutorial.open && <GameTutorialModal gameId="bluff" onClose={tutorial.close} />}
    </AnimatePresence>
    </>
  )
}
