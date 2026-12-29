"use client"

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Check, Flag, Loader2 } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseHeader } from './PhaseHeader'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { TurnBanner } from '@/components/game/TurnBanner'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { Spinner } from '@/components/ui/Spinner'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { together } from '@/lib/corner/end-stage'
import { cn } from '@/lib/utils'
import { parsePurpleState, type PurpleSyncedState } from '@/lib/online-game-state'
import { botAvatarFromName, botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAfkTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, RankCrest, useMemberCosmetics } from './OnlinePlayerTag'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { XpGainBanner } from './XpGainBanner'
import { OnlineEndScreen } from './OnlineEndScreen'
import {
  PURPLE_BET_META,
  PURPLE_BET_TYPES,
  PurpleBetButton,
  PurpleBetGrid,
  PurpleDrawnCards,
  PurpleHistory,
  PurplePotRow,
  PurpleVerdictDialog,
  type PurpleBetType,
} from '@/app/[locale]/games/purple/components/purple-ui'

/** Purple en ligne : jeu tour par tour, cagnotte « patate chaude ». Aucune
 * info cachée (tirage public dès qu'il a lieu). Cartes, paris et verdict
 * viennent du jeu local (purple-ui) : même allure dans les deux modes. */

/** Avertissement AFK affiché 1 min avant l'expulsion (comme les autres jeux). */
const AFK_WARN_AFTER_MS = ONLINE_REPLACE_GRACE_MS - 60_000

// Barre de décision À MON TOUR : ligne d'enjeu, « Je continue » (56),
// « Passer » (48), écarts et zone sûre. Au-delà des tailles d'OnlineActionBar.
const DECISION_PADDING = 'pb-[calc(12rem+env(safe-area-inset-bottom,0px))]'

type PurpleMove = 'bet' | 'continue' | 'pass' | 'close-reveal' | 'end'

function isBetType(bet: string | null): bet is PurpleBetType {
  return bet !== null && bet in PURPLE_BET_META
}

/** Joueur qui reprendra la main : le suivant encore à table (comme le moteur). */
function nextActiveIndex(view: PurpleSyncedState): number {
  const n = view.players.length
  for (let i = 1; i <= n; i += 1) {
    const idx = (view.currentPlayer + i) % n
    if (!view.players[idx]?.leftAt) return idx
  }
  return view.currentPlayer
}

export function PurpleOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.purple')
  const tCommon = useTranslations('common')
  const { busy, actionError, sendAction: postAction } = useGameAction(room?.id)
  const [confirmDialog, confirm] = useConfirmAction()
  // Geste parti, en attente du serveur : roue sur le bouton touché.
  const [pending, setPending] = useState<{ move: PurpleMove; bet?: PurpleBetType } | null>(null)

  const inGame = room?.gameId === 'purple' && room.status === 'playing'
  const tutorial = useGameTutorial('purple', inGame)
  const cosmetics = useMemberCosmetics(room)
  const view = useMemo<PurpleSyncedState | null>(
    () => (inGame ? parsePurpleState(room?.gameStateJson) : null),
    [inGame, room?.gameStateJson]
  )

  // Flash « nouveau paquet mélangé » : le serveur reboucle le paquet quand il
  // est épuisé — détecté ici quand le nombre de cartes restantes REMONTE.
  const prevDeckLenRef = useRef<number | null>(null)
  const [newDeckFlash, setNewDeckFlash] = useState(false)
  const deckLen = view?.deck.length ?? null
  useEffect(() => {
    if (deckLen === null) return
    const prev = prevDeckLenRef.current
    prevDeckLenRef.current = deckLen
    if (prev !== null && deckLen > prev) {
      setNewDeckFlash(true)
      const timer = setTimeout(() => setNewDeckFlash(false), 4000)
      return () => clearTimeout(timer)
    }
  }, [deckLen])

  // Ticks « arbitre » (avec secours par rang, cf. useBotReferee) : tour d'un
  // bot → un coup ; joueur parti depuis 3 min → remplacement. expectedVersion
  // rend les ticks concurrents inoffensifs (le serveur revalide tout).
  const activeActor = view?.players[view.currentPlayer]
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick: activeActor?.isBot
      ? {
          body: { action: 'bot' },
          delayMs:
            view?.pendingReveal || view?.canContinue ? 1600 : botTickDelayMs(activeActor.name),
        }
      : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  // Tick AFK : le Purple est tour par tour, un joueur parti boire sans quitter
  // bloquait la table sans limite. Surveillé seulement s'il reste un AUTRE
  // humain présent (le dernier humain n'est jamais expulsable).
  const afkTarget = view?.phase !== 'finished' ? activeActor : undefined
  const afkWatchable = Boolean(
    view &&
      afkTarget &&
      !afkTarget.isBot &&
      !afkTarget.leftAt &&
      view.players.some((p) => !p.isBot && !p.leftAt && p.id !== afkTarget.id)
  )
  const turnStartedAt = useAfkTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    targetId: afkTarget?.id,
    enabled: afkWatchable,
  })

  // Avertissement AFK affiché après 2 min sans action du joueur au tour.
  const stateVersion = room?.stateVersion ?? -1
  const [afkWatch, setAfkWatch] = useState(false)
  useEffect(() => {
    setAfkWatch(false)
    if (!afkWatchable) return
    const timer = setTimeout(() => setAfkWatch(true), AFK_WARN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [stateVersion, afkWatchable])

  if (!inGame) {
    return <GameOnlineLobby gameId="purple" />
  }

  if (!view || !user || !room) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Spinner />
      </div>
    )
  }

  // Verrou de version conservé ; le hook lit la réponse et annonce les refus.
  const sendAction = (body: Record<string, unknown>) =>
    postAction({ ...body, expectedVersion: room.stateVersion })

  const play = async (move: PurpleMove, body: Record<string, unknown>, bet?: PurpleBetType) => {
    setPending({ move, bet })
    try {
      await sendAction(body)
    } finally {
      setPending(null)
    }
  }

  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const leftPlayer = view.players.find((p) => !p.isBot && p.leftAt)
  const finished = view.phase === 'finished'
  const currentActor = view.players[view.currentPlayer]
  const isMyTurn = currentActor?.id === user.id
  const currentName = currentActor?.name ?? ''
  const nextName = view.players[nextActiveIndex(view)]?.name ?? ''

  // ── Écran de fin ──────────────────────────────────────────────────────────
  if (finished) {
    // Bilan nommé : qui a bu combien, du plus arrosé au plus sobre.
    const tally = [...view.players].sort(
      (a, b) => (view.gameResults[b.id] ?? 0) - (view.gameResults[a.id] ?? 0)
    )
    return (
      <OnlineEndScreen
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={together(view.players)}
        header={
          <EndHeading title={t('online.finishedTitle')} className="soiree-pop">
            <p>{t('online.totalCards', { count: view.totalCardsDrawn })}</p>
          </EndHeading>
        }
        ranking={
          <EndScores title={t('tallyTitle')}>
            {tally.map((p, index) => (
              <RankingRow
                key={p.id}
                lead={index === 0 && (view.gameResults[p.id] ?? 0) > 0}
                figure={
                  <>
                    <RankCrest role={cosmetics.get(p.id)?.role} size="sm" />
                    <span className="flex text-2xl leading-none" aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>
                  </>
                }
                name={<OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} />}
                mark={p.id === user.id ? t('online.you') : undefined}
                mine={p.id === user.id}
                value={tCommon('sipsCount', { count: view.gameResults[p.id] ?? 0 })}
              />
            ))}
          </EndScores>
        }
        // Aucune progression n'existait sur ce jeu : XP de participation.
        xp={<XpGainBanner won={false} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
      />
    )
  }

  // ── Phase play ────────────────────────────────────────────────────────────
  const deciding = view.isCorrect === true && view.canContinue
  const betting = !view.canContinue && !view.pendingReveal
  const lastBet = isBetType(view.lastBet) ? view.lastBet : null

  // « Terminer » termine la partie sur TOUS les téléphones : il était seul
  // collé en bas, sous le pouce, et partait au premier toucher.
  const askEnd = async () => {
    const ok = await confirm({
      title: t('online.endConfirm.title'),
      description: t('online.endConfirm.description'),
      confirmLabel: t('online.endConfirm.confirm'),
      cancelLabel: t('online.endConfirm.cancel'),
      tone: 'danger',
    })
    if (!ok) return
    // Sans verrou de version, comme au 1220 : pendant le dialogue, bots et
    // autres joueurs font monter la version, et le 409 (muet) avalait la fin.
    // Le moteur valide déjà l'acteur et la phase. Un second envoi rattrape
    // une écriture vraiment simultanée.
    setPending({ move: 'end' })
    try {
      const res = await postAction({ action: 'end' })
      if (res?.status === 409) await postAction({ action: 'end' })
    } finally {
      setPending(null)
    }
  }

  const barStatus = view.pendingReveal
    ? t('mustDrink', { name: currentName, count: view.amountToDrink })
    : isMyTurn
      ? t('decision.stakeSelf', { count: view.drinkCounter })
      : deciding
        ? t('decision.waiting', { name: currentName })
        : t('online.waitingBet', { name: currentName })

  const turnHint = isMyTurn ? (deciding ? t('decision.hint') : betting ? t('chooseBet') : undefined) : undefined

  return (
    <>
      {confirmDialog}
      <div
        className={cn(
          'flex flex-1 flex-col gap-3 p-3 text-ink sm:mx-auto sm:w-full sm:max-w-lg',
          deciding && isMyTurn ? DECISION_PADDING : onlineActionBarPadding('default')
        )}
      >
        <PhaseHeader
          phase={view.pendingReveal ? t('wrongCombo') : deciding ? t('online.phaseDecision') : t('online.phaseBet')}
          right={
            <>
              <Button
                variant="outline"
                size="gameIcon"
                onClick={() => void askEnd()}
                disabled={busy}
                aria-label={t('online.endGame')}
                title={t('online.endGame')}
              >
                {pending?.move === 'end' ? (
                  <Loader2 aria-hidden className="h-5 w-5 motion-safe:animate-spin" />
                ) : (
                  <Flag aria-hidden className="h-5 w-5" />
                )}
              </Button>
              <TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />
            </>
          }
        />
        {tutorial.open && <GameTutorialModal gameId="purple" onClose={tutorial.close} />}

        {/* Un seul « à qui le tour », juste sous l'en-tête : les alertes
            (refus, départ, inactivité) ne le repoussent plus vers le bas. */}
        {currentActor && (
          <TurnBanner
            mine={isMyTurn}
            name={currentActor.name}
            avatar={<PlayerAvatarGlyph value={iconOf(currentActor)} />}
            hint={turnHint}
            alertOnMine
          />
        )}

        {/* Coup refusé (mauvaise phase, pas ton tour, expulsion…) — 3 s */}
        {actionError && (
          <Notice tone="error" className="text-center">{actionError}</Notice>
        )}
        {leftPlayer?.leftAt && (
          <Notice className="text-center">
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('online.waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </Notice>
        )}

        {afkWatch && afkTarget && (
          <Notice tone="error" icon={afkTarget.id === user.id ? AlertTriangle : undefined} className="text-center">
            <PhaseCountdown endsAt={turnStartedAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) =>
                afkTarget.id === user.id
                  ? t('online.afkWarningSelf', { seconds })
                  : t('online.afkWarning', { name: afkTarget.name, seconds })
              }
            </PhaseCountdown>
          </Notice>
        )}

        <PurplePotRow counter={view.drinkCounter} cardsLeft={view.deck.length} newDeck={newDeckFlash} />

        {/* ── Cartes tirées, sur le tapis ──────────────────────────────── */}
        {view.drawnCards.length > 0 && (
          <section className="on-felt rounded-[22px] border-[3px] border-coal bg-felt p-3 text-cream sm:p-4">
            <PurpleDrawnCards cards={view.drawnCards} drawKey={view.totalCardsDrawn} />
          </section>
        )}
        {deciding && (
          <p className="flex items-center justify-center gap-1.5 text-balance rounded-2xl border-2 border-coal bg-emerald-600 px-2 py-1.5 text-center font-poster text-[24px] leading-[0.95] text-cream sm:gap-2 sm:px-4 sm:py-2 sm:text-[26px]">
            <Check aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} />
            {t('correct', { count: lastBet ? PURPLE_BET_META[lastBet].gulps : 0 })}
          </p>
        )}

        {/* ── Paris ────────────────────────────────────────────────────── */}
        {betting && (
          <PurpleBetGrid label={t('chooseBet')}>
            {PURPLE_BET_TYPES.map((bet) => (
              <PurpleBetButton
                key={bet}
                bet={bet}
                onClick={() => void play('bet', { action: 'bet', bet }, bet)}
                disabled={busy || !isMyTurn}
                pending={pending?.move === 'bet' && pending.bet === bet}
              />
            ))}
          </PurpleBetGrid>
        )}

        <PurpleHistory cards={view.cardHistory} />
      </div>

      {/* L'action du tour sous le pouce. Montée toute la partie : sa ligne
          d'état (enjeu, attente) n'est annoncée que si elle change. */}
      <OnlineActionBar
        status={
          // L'enjeu à trancher se lit de loin, comme au jeu local.
          deciding && isMyTurn ? (
            <span className="block text-balance font-poster text-[28px] leading-none">{barStatus}</span>
          ) : (
            barStatus
          )
        }
        maxWidthClass="max-w-lg"
      >
        {deciding && isMyTurn && (
          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              size="gameLg"
              className={cn('w-full', pending?.move === 'continue' && 'disabled:opacity-100')}
              disabled={busy}
              onClick={() => void play('continue', { action: 'continue' })}
            >
              {pending?.move === 'continue' && <Loader2 aria-hidden className="mr-2 h-5 w-5 motion-safe:animate-spin" />}
              {t('decision.continueSelf')}
            </Button>
            <Button
              variant="quiet"
              size="game"
              className={cn('w-full whitespace-normal leading-[0.95]', pending?.move === 'pass' && 'disabled:opacity-100')}
              disabled={busy}
              onClick={() => void play('pass', { action: 'pass' })}
            >
              {pending?.move === 'pass' && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 motion-safe:animate-spin" />}
              {t('decision.pass', { name: nextName, count: view.drinkCounter })}
            </Button>
          </div>
        )}
      </OnlineActionBar>

      {/* ── Verdict : qui boit combien, sur tous les téléphones ──────────── */}
      <PurpleVerdictDialog
        open={view.pendingReveal}
        name={currentName}
        amount={view.amountToDrink}
        cards={view.drawnCards}
        onDismiss={isMyTurn && !busy ? () => void play('close-reveal', { action: 'close-reveal' }) : undefined}
      >
        {isMyTurn ? (
          <Button
            variant="primary"
            size="gameLg"
            className={cn('h-auto min-h-[3.5rem] w-full whitespace-normal py-2 leading-[0.95]', pending?.move === 'close-reveal' && 'disabled:opacity-100')}
            disabled={busy}
            onClick={() => void play('close-reveal', { action: 'close-reveal' })}
          >
            {pending?.move === 'close-reveal' && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 motion-safe:animate-spin" />}
            {t('nextTurn', { name: nextName })}
          </Button>
        ) : (
          <p className="text-balance text-base font-semibold">{t('online.waitingDecision', { name: currentName })}</p>
        )}
      </PurpleVerdictDialog>
    </>
  )
}
