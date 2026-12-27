"use client"

import { useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Flag, Loader2 } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseHeader } from './PhaseHeader'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { TurnBanner } from '@/components/game/TurnBanner'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { EndHeading } from '@/components/game/EndScores'
import { Notice } from '@/components/ui/Notice'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import { parseBlackjackState, type BlackjackSyncedState } from '@/lib/online-game-state'
import { canDouble, canSplit } from '@/lib/blackjack/engine'
import { botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAfkTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, RankCrest, useMemberCosmetics } from './OnlinePlayerTag'
import { useOnlineTablePawns } from '@/hooks/useTablePawns'
import { tablePawnOf } from '@/lib/table-pawns'
import { XpGainBanner } from './XpGainBanner'
import { OnlineEndScreen } from './OnlineEndScreen'
import { BjStakePicker, bjTotalLabel, useBjUnits } from '@/app/[locale]/games/blackjack/components/blackjack-ui'
import { BjResultsList, BjSeatPawn, BjTable } from '@/app/[locale]/games/blackjack/components/blackjack-table'
import {
  BjLandscapeButton,
  BjLandscapeHint,
  BjLandscapeShell,
  BjRoomyTable,
  useLandscapeSwitch,
  usePhoneLandscape,
  useRoomyTable,
  useTallPhone,
} from '@/app/[locale]/games/blackjack/components/landscape'
import { BjTally, bjWinnerIds } from '@/app/[locale]/games/blackjack/components/blackjack-tally'
import { PawnFxLayer, WinPawn } from '@/components/game/PawnFxLayer'
import { VoiceDockButton } from '@/components/voice/VoiceDockButton'

/** Black Jack en ligne : chacun contre le croupier, manches enchaînées. Aucune
 * info propre à un joueur : seule la carte fermée du croupier est cachée, à
 * tous, jusqu'à son tour. Cartes, mains et jetons viennent du jeu local. */

const AFK_WARN_AFTER_MS = ONLINE_REPLACE_GRACE_MS - 60_000

// Barre d'action à mon tour : ligne d'état + deux rangées de boutons.
const ACTIONS_PADDING = 'pb-[calc(13rem+env(safe-area-inset-bottom,0px))]'

type Move = 'bet' | 'hit' | 'stand' | 'double' | 'split' | 'next-round' | 'end'

/** Joueur attendu : celui qui joue sa main, ou le premier qui n'a pas misé. */
function actorOf(view: BlackjackSyncedState) {
  if (view.phase === 'playing' && view.turn) return view.players[view.turn.player]
  if (view.phase === 'betting') return view.players.find((p) => !p.leftAt && p.stake === null)
  return undefined
}

export function BlackjackOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.blackjack')
  const tTurn = useTranslations('gameUi.turn')
  const { busy, actionError, sendAction: postAction } = useGameAction(room?.id)
  const [confirmDialog, confirm] = useConfirmAction()
  const [pending, setPending] = useState<{ move: Move; stake?: number } | null>(null)

  const inGame = room?.gameId === 'blackjack' && room.status === 'playing'
  const landscape = usePhoneLandscape()
  const roomy = useRoomyTable()
  const tall = useTallPhone()
  const units = useBjUnits()
  const switcher = useLandscapeSwitch()
  const tutorial = useGameTutorial('blackjack', inGame)
  const cosmetics = useMemberCosmetics(room)
  const view = useMemo<BlackjackSyncedState | null>(
    () => (inGame ? parseBlackjackState(room?.gameStateJson) : null),
    [inGame, room?.gameStateJson]
  )

  const tablePawns = useOnlineTablePawns(view?.players ?? [], room?.members ?? [])

  const turnOwner = view?.phase === 'playing' && view.turn ? view.players[view.turn.player] : undefined
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick: turnOwner?.isBot ? { body: { action: 'bot' }, delayMs: botTickDelayMs(turnOwner.name) } : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  const afkTarget = view ? actorOf(view) : undefined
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
  const stateVersion = room?.stateVersion ?? -1
  const [afkWatch, setAfkWatch] = useState(false)
  useEffect(() => {
    setAfkWatch(false)
    if (!afkWatchable) return
    const timer = setTimeout(() => setAfkWatch(true), AFK_WARN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [stateVersion, afkWatchable])

  if (!inGame) return <GameOnlineLobby gameId="blackjack" />

  if (!view || !user || !room) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-ink/80">
        <Spinner />
      </div>
    )
  }

  const play = async (move: Move, body: Record<string, unknown>, stake?: number) => {
    setPending({ move, stake })
    try {
      await postAction({ ...body, expectedVersion: room.stateVersion })
    } finally {
      setPending(null)
    }
  }

  const pawnOf = (p: { id: string; name: string }, height: number) => (
    <BjSeatPawn
      pawn={tablePawnOf(tablePawns, p.id, p.name)}
      seat={Math.max(0, view.players.findIndex((x) => x.id === p.id))}
      height={height}
    />
  )
  const me = view.players.find((p) => p.id === user.id)
  const leftPlayer = view.players.find((p) => !p.isBot && p.leftAt)

  if (view.phase === 'finished') {
    const winners = bjWinnerIds(view.players.map((p) => ({ id: p.id, tally: view.totals[p.id] })))
    return (
      <PawnFxLayer>
        <OnlineEndScreen
          rematchVotes={view.rematchVotes ?? []}
          onRematch={voteRematch}
          onLeave={leaveRoom}
          header={
            <EndHeading title={t('finishedTitle')}>
              <p>{t('roundsPlayed', { count: view.round })}</p>
            </EndHeading>
          }
          ranking={
            <div className="w-full max-w-md">
              <BjTally
                rows={view.players.map((p) => ({
                  id: p.id,
                  name: <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="truncate" />,
                  avatar: (
                    <span className="flex items-center gap-1">
                      <RankCrest role={cosmetics.get(p.id)?.role} size="sm" />
                      <WinPawn win={winners.includes(p.id) ? tablePawnOf(tablePawns, p.id, p.name).look.win : null} soft={units.soft}>
                        {pawnOf(p, 36)}
                      </WinPawn>
                    </span>
                  ),
                  tally: view.totals[p.id],
                }))}
              />
            </div>
          }
          xp={<XpGainBanner won={false} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
        />
      </PawnFxLayer>
    )
  }

  const myTurn = Boolean(turnOwner && turnOwner.id === user.id)
  const myHand = myTurn && view.turn ? turnOwner!.hands[view.turn.hand] : undefined
  const mustBet = view.phase === 'betting' && me && !me.leftAt && me.stake === null
  const canAdvance = view.phase === 'results' && me && !me.leftAt

  const askEnd = async () => {
    const ok = await confirm({
      title: t('online.endConfirm.title'),
      description: units.soft ? t('soft.onlineEndDescription') : t('online.endConfirm.description'),
      confirmLabel: t('online.endConfirm.confirm'),
      cancelLabel: t('online.endConfirm.cancel'),
      tone: 'danger',
    })
    if (!ok) return
    setPending({ move: 'end' })
    try {
      const res = await postAction({ action: 'end' })
      if (res?.status === 409) await postAction({ action: 'end' })
    } finally {
      setPending(null)
    }
  }

  const phaseLabel = t(`phase.${view.phase}`)
  const prompt =
    view.phase === 'betting'
      ? mustBet
        ? t('stakeSelf')
        : t('online.waitingBets')
      : view.phase === 'playing'
        ? myTurn
          ? tTurn('mine')
          : t('turnOf', { name: turnOwner?.name ?? '' })
        : phaseLabel
  // Aux résultats, la liste le dit déjà : la barre ne garde que son bouton, comme à la table locale.
  const quiet = view.phase === 'results'
  const currentHand = turnOwner && view.turn ? turnOwner.hands[view.turn.hand] : undefined
  // Comme à la table locale : à qui le tour et son total, en grand au-dessus des boutons. Jaune quand c'est à moi.
  const barStatus = quiet ? (
    <span className="sr-only">{prompt}</span>
  ) : (
    <span
      className={cn(
        'flex items-center gap-2.5 text-left font-poster text-[34px] font-normal leading-none',
        myTurn && 'rounded-xl border-2 border-coal bg-gold px-3 py-1 text-coal'
      )}
    >
      {turnOwner && !myTurn && (
        <span aria-hidden className="flex shrink-0">
          {pawnOf(turnOwner, 36)}
        </span>
      )}
      <span className="min-w-0 flex-1 text-balance py-0.5">{prompt}</span>
      {currentHand && (
        <span className={cn('text-[48px] leading-[0.8]', !myTurn && 'text-pop')}>{bjTotalLabel(currentHand.cards)}</span>
      )}
    </span>
  )

  // Morceaux communs au portrait (barre du bas) et au paysage (colonne de droite).
  const table = (
    <BjTable
      variant={landscape || roomy ? 'wide' : 'phone'}
      tall={tall}
      dealer={view.dealer}
      dealerBlackjack={view.dealerBlackjack}
      showResults={view.phase === 'results'}
      seats={view.players.map((p, i) => ({
        id: p.id,
        name: p.name,
        pawn: tablePawnOf(tablePawns, p.id, p.name),
        stake: p.stake,
        hands: p.hands,
        results: p.results,
        activeHand: view.turn?.player === i && view.phase === 'playing' ? view.turn.hand : null,
        isMe: p.id === user.id,
        away: Boolean(p.leftAt),
      }))}
    />
  )

  const endButton = (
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
  )

  const alerts = (
    <>
      {actionError && (
        <Notice tone="error" role="alert">
          {actionError}
        </Notice>
      )}
      {leftPlayer?.leftAt && (
        <Notice>
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('online.waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </Notice>
      )}
      {afkWatch && afkTarget && (
        <Notice tone="error" icon={afkTarget.id === user.id ? AlertTriangle : undefined}>
          <PhaseCountdown endsAt={turnStartedAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) =>
              afkTarget.id === user.id
                ? t('online.afkWarningSelf', { seconds })
                : t('online.afkWarning', { name: afkTarget.name, seconds })
            }
          </PhaseCountdown>
        </Notice>
      )}
    </>
  )

  const actions = (
    <>
      {mustBet && (
        <BjStakePicker
          label={t('stakeLabel')}
          chipsOnly={landscape}
          disabled={busy}
          pendingStake={pending?.move === 'bet' ? pending.stake : null}
          onPick={(stake) => void play('bet', { action: 'bet', stake }, stake)}
        />
      )}
      {myTurn && myHand && turnOwner && (
        <div className="grid grid-cols-2 gap-2">
          {(['hit', 'stand', 'double', 'split'] as const).map((move) => {
            const allowed =
              move === 'double' ? canDouble(myHand) : move === 'split' ? canSplit(turnOwner, myHand) : true
            const big = !landscape && (move === 'hit' || move === 'stand')
            return (
              <Button
                key={move}
                variant={move === 'hit' ? 'primary' : 'quiet'}
                size={big ? 'gameLg' : 'game'}
                disabled={busy || !allowed}
                className={cn(landscape && 'px-1', pending?.move === move && 'disabled:opacity-100')}
                onClick={() => void play(move, { action: move })}
              >
                {pending?.move === move && <Loader2 aria-hidden className="mr-1 h-4 w-4 motion-safe:animate-spin" />}
                {t(`actions.${move}`)}
              </Button>
            )
          })}
        </div>
      )}
      {canAdvance && (
        <Button
          variant="primary"
          size={landscape ? 'game' : 'gameLg'}
          className={cn('w-full', pending?.move === 'next-round' && 'disabled:opacity-100')}
          disabled={busy}
          onClick={() => void play('next-round', { action: 'next-round' })}
        >
          {pending?.move === 'next-round' && <Loader2 aria-hidden className="mr-2 h-5 w-5 motion-safe:animate-spin" />}
          {t('nextRound')}
        </Button>
      )}
    </>
  )

  if (landscape) {
    return (
      <>
        {confirmDialog}
        {tutorial.open && <GameTutorialModal gameId="blackjack" onClose={tutorial.close} />}
        <BjLandscapeShell
          table={table}
          onExit={() => void switcher.exit()}
          // Le micro dans la colonne : sa bulle flottante tombait sur « Rester ».
          extra={
            <>
              <VoiceDockButton />
              {endButton}
            </>
          }
          status={
            <>
              <span className="block text-[15px] font-bold text-pop">{t('round', { count: view.round })}</span>
              <span className="block text-balance font-poster text-[24px] font-normal leading-none text-ink">{prompt}</span>
              <div className="mt-2 space-y-1 text-left [&>div]:px-2 [&>div]:py-1 [&>div]:text-sm">{alerts}</div>
            </>
          }
          actions={actions}
        />
      </>
    )
  }

  return (
    <>
      {confirmDialog}
      <BjLandscapeHint show={switcher.hint} />
      <div
        className={cn(
          'flex flex-1 flex-col gap-3 p-3 text-ink sm:mx-auto sm:w-full',
          roomy ? 'sm:max-w-[1000px]' : 'sm:max-w-lg',
          myTurn || canAdvance || mustBet ? ACTIONS_PADDING : onlineActionBarPadding('default')
        )}
      >
        <PhaseHeader
          phase={t('round', { count: view.round })}
          right={
            <>
              <BjLandscapeButton onClick={() => void switcher.enter()} className="h-11 w-11" />
              {endButton}
              <TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />
            </>
          }
        />
        {tutorial.open && <GameTutorialModal gameId="blackjack" onClose={tutorial.close} />}

        {/* Le bandeau de tour ne se voit pas (la barre le dit en grand) : il reste pour son signal au passage à moi. */}
        {turnOwner && (
          <div className="sr-only">
            <TurnBanner
              mine={myTurn}
              name={turnOwner.name}
              hint={myTurn ? t('online.yourHandHint') : undefined}
              alertOnMine
            />
          </div>
        )}

        {alerts}
        {roomy ? <BjRoomyTable>{table}</BjRoomyTable> : table}

        {view.phase === 'results' && (
          <BjResultsList
            rows={view.players.map((p) => ({
              id: p.id,
              name: <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="truncate" />,
              avatar: pawnOf(p, 22),
              results: p.results,
            }))}
          />
        )}

        <p className="text-center text-[15px] font-semibold text-ink/75 [@media(max-height:700px)]:hidden">{t('shoe', { count: view.shoeCount })}</p>
      </div>

      <OnlineActionBar status={barStatus} maxWidthClass="max-w-lg">
        {actions}
      </OnlineActionBar>
    </>
  )
}
