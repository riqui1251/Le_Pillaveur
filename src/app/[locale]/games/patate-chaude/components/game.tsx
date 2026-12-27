"use client"

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { RotateCcw, Volume2, VolumeX } from 'lucide-react'
import type { Player } from '@/lib/players'
import type { AmbianceMode } from '@/components/providers/AmbianceAttribute'
import { Button } from '@/components/ui/button'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { PlayerName } from '@/components/ui/PlayerName'
import { PlayingCard } from '@/components/ui/PlayingCard'
import { GameShell } from '@/components/game/GameShell'
import { ResumeGamePrompt } from '@/components/game/ResumeGamePrompt'
import { EndActionDock } from '@/components/game/EndActionDock'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard'
import { useGameSounds } from '@/hooks/useGameSounds'
import { useResumableLocalGame } from '@/lib/game-session'
import { randomSeed } from '@/lib/petit-buveur/rng'
import { isSoundMuted, playGameSound } from '@/lib/sound/game-sounds'
import { cn } from '@/lib/utils'
import {
  PC_EXPLOSION_POINTS,
  PC_EXPLOSION_SIPS,
  PC_SAVE_ID,
  PC_SAVE_VERSION,
  PC_UNLIMITED_ROUNDS,
  createGame,
  finish,
  isLastRound,
  nextHolderId,
  nextRound,
  pass,
  pcFuseRangeMs,
  pcTally,
  ranking,
  reject,
  resolveIfExpired,
  restorePcSave,
  startRound,
  toPcSave,
  type PcChallenge,
  type PcChallengeSource,
  type PcSave,
  type PcSettings,
  type PcState,
} from '@/lib/patate-chaude/engine'
import { pcTickIntervalMs } from '@/lib/patate-chaude/tick'
import { BombArt } from './bomb'
import { PcBoomScreen } from './boom-screen'

interface GameProps {
  players: Player[]
  settings: PcSettings
  /** Figée au clic « Commencer » : gorgées (alcool) ou points de pénalité (Soft). */
  ambiance: AmbianceMode
  bank: PcChallengeSource
  onGameEnd: () => void
  updatePlayerStats: (
    playerId: string,
    gameId: string,
    stats: { gamesPlayed: number; totalDrinks?: number; wins?: number }
  ) => void
}
const BOOM_VIBRATION_MS = [220, 90, 420]
/** Un double toucher ne doit ni sauter un joueur, ni rejeter deux fois (deux rejets = une pénalité). */
const ACTION_COOLDOWN_MS = 400
/** Le BOUM reste à l'écran : un toucher lancé juste avant l'explosion ne doit pas l'enjamber. */
const BOOM_LOCK_MS = 1200
/** Le minuteur peut se réveiller une poussière avant l'échéance : on le réarme alors. */
const EXPLOSION_MARGIN_MS = 10

// leading-* APRÈS la taille : dans cn(), tailwind-merge efface un interlignage posé avant un text-<taille>.
const CHALLENGE_VALUE_CLASS: Record<PcChallenge['kind'], string> = {
  theme: 'text-balance text-[40px] leading-[0.95] sm:text-[56px]',
  letter: 'text-[108px] leading-[0.9] sm:text-[140px]',
  syllable: 'text-[88px] leading-[0.95] sm:text-[120px]',
}

export default function Game({ players, settings, ambiance, bank, onGameEnd, updatePlayerStats }: GameProps) {
  const t = useTranslations('games.patate-chaude')
  const tc = useTranslations('common')
  const reduceMotion = useReducedMotion()
  const [confirmDialog, confirm] = useConfirmAction()
  const { muted, toggleMuted } = useGameSounds()

  const [game, setGame] = useState<PcState | null>(null)
  const [started, setStarted] = useState(false)
  const [liveText, setLiveText] = useState('')
  /** Porteur qui vient de prendre une pénalité pour deux rejets de suite (bandeau éphémère). */
  const [penaltyFor, setPenaltyFor] = useState<string | null>(null)
  const [boomLocked, setBoomLocked] = useState(false)

  // Dernier état connu des minuteurs : la mèche et un toucher peuvent tomber dans le même rendu.
  const gameRef = useRef<PcState | null>(null)
  /** Une partie n'est créditée qu'une fois. */
  const gameCountedRef = useRef(false)
  const lastActionAtRef = useRef(-Infinity)
  const boomLockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bombRef = useRef<HTMLDivElement>(null)
  const actionBarRef = useRef<HTMLDivElement>(null)
  const endTitleRef = useRef<HTMLHeadingElement>(null)

  // La table seule décide : la partie sauvegardée garde ses propres réglages (le pré-lobby revient
  // aux défauts après un rechargement). restorePcSave relit tout : jamais de reprise refusée ensuite.
  const session = useResumableLocalGame<PcSave>(
    PC_SAVE_ID,
    PC_SAVE_VERSION,
    (s) => restorePcSave(s, players.map((p) => p.id)) !== null
  )
  const { ready: sessionReady, pending: sessionPending, save: saveSession, clear: clearSession } = session

  const soft = ambiance === 'soft'
  const playerById = (id: string | null | undefined) => (id ? players.find((p) => p.id === id) : undefined)
  const nameOf = (id: string) => playerById(id)?.name ?? ''

  /** Texte d'un défi dans la langue de la page (un thème repris d'une sauvegarde se relit par son id). */
  const challengeText = (challenge: PcChallenge) => {
    if (challenge.kind !== 'theme') return challenge.value
    return bank.themes.find((theme) => theme.id === challenge.id)?.text ?? challenge.value
  }

  const verdictFor = (playerId: string) =>
    soft
      ? t('soft.verdict', { name: nameOf(playerId), count: PC_EXPLOSION_POINTS })
      : t('boom.verdict', { name: nameOf(playerId), count: PC_EXPLOSION_SIPS })

  const holdBoomScreen = () => {
    if (boomLockTimerRef.current) clearTimeout(boomLockTimerRef.current)
    setBoomLocked(true)
    boomLockTimerRef.current = setTimeout(() => {
      boomLockTimerRef.current = null
      setBoomLocked(false)
    }, BOOM_LOCK_MS)
  }

  const releaseBoomScreen = () => {
    if (boomLockTimerRef.current) clearTimeout(boomLockTimerRef.current)
    boomLockTimerRef.current = null
    setBoomLocked(false)
  }

  const announceBoom = (next: PcState) => {
    playGameSound('boom')
    // Le réglage du son coupe aussi la vibration : un seul interrupteur pour tout le retour sensoriel.
    if (!isSoundMuted()) {
      try {
        navigator.vibrate?.(BOOM_VIBRATION_MS)
      } catch {
        // vibration refusée ou absente (iPhone) : l'écran rouge suffit
      }
    }
    holdBoomScreen()
    setPenaltyFor(null)
    const loser = next.lastBoom?.playerId ?? next.holder
    setLiveText(t('boom.live', { name: nameOf(loser), verdict: verdictFor(loser) }))
  }

  /** Toute écriture passe ici : le ref suit l'état sans attendre le rendu, et le BOUM s'annonce une fois. */
  const commit = (next: PcState) => {
    const previous = gameRef.current
    gameRef.current = next
    setGame(next)
    if (previous?.phase === 'burning' && next.phase === 'boom') announceBoom(next)
  }

  const throttled = () => {
    const now = performance.now()
    if (now - lastActionAtRef.current < ACTION_COOLDOWN_MS) return true
    lastActionAtRef.current = now
    return false
  }

  // Rejouer et ↺ gardent les réglages de la partie jouée (une reprise a les siens) ; la première
  // donne prend ceux du pré-lobby.
  const newGame = () => {
    const created = createGame({
      playerIds: players.map((p) => p.id),
      settings: gameRef.current?.settings ?? settings,
      seed: randomSeed(),
    })
    if (!created.ok) return
    gameCountedRef.current = false
    releaseBoomScreen()
    setPenaltyFor(null)
    setLiveText('')
    commit(created.state)
  }

  const resumeSavedGame = () => {
    const saved = session.accept()
    if (!saved) return
    // Les profils viennent de la table courante, la sauvegarde ne connaît que des identifiants ;
    // ses réglages sont les siens, quels que soient ceux du pré-lobby.
    const restored = restorePcSave(saved, players.map((p) => p.id))
    if (!restored) {
      session.discard()
      return
    }
    gameCountedRef.current = false
    releaseBoomScreen()
    setPenaltyFor(null)
    setLiveText('')
    commit(restored)
    setStarted(true)
  }

  const endGame = (final: PcState) => {
    if (gameCountedRef.current) return
    gameCountedRef.current = true
    for (const entry of ranking(final)) {
      updatePlayerStats(entry.playerId, 'patate-chaude', {
        gamesPlayed: 1,
        wins: entry.won ? 1 : 0,
        // Sans alcool, aucune gorgée n'a été bue : les statistiques n'en inventent pas.
        totalDrinks: soft ? 0 : pcTally(entry, 'alcool'),
      })
    }
    clearSession()
  }

  const announceChallenge = (challenge: PcChallenge | null) =>
    challenge ? t(`game.announce.${challenge.kind}`, { value: challengeText(challenge) }) : ''

  const light = () => {
    const current = gameRef.current
    if (!current || current.phase !== 'ready' || throttled()) return
    const result = startRound(current, Date.now(), bank)
    if (!result.ok) return
    // Premier tic DANS le toucher : iOS n'ouvre l'audio qu'à l'intérieur d'un geste.
    playGameSound('tick')
    setPenaltyFor(null)
    commit(result.state)
    setLiveText(
      t('game.liveLit', { challenge: announceChallenge(result.state.challenge), name: nameOf(result.state.holder) })
    )
  }

  const passBomb = () => {
    const current = gameRef.current
    if (!current || current.phase !== 'burning' || throttled()) return
    const result = pass(current, { now: Date.now() })
    if (!result.ok) return
    setPenaltyFor(null)
    commit(result.state)
    if (result.state.phase !== 'burning') return
    playGameSound('step')
    setLiveText(t('game.liveHolder', { name: nameOf(result.state.holder) }))
  }

  const rejectWord = () => {
    const current = gameRef.current
    if (!current || current.phase !== 'burning' || throttled()) return
    const result = reject(current, Date.now())
    if (!result.ok) return
    commit(result.state)
    if (result.state.phase !== 'burning') return
    playGameSound('skip')
    const name = nameOf(current.holder)
    const penalized = (result.state.penalties[current.holder] ?? 0) > (current.penalties[current.holder] ?? 0)
    if (penalized) {
      setPenaltyFor(current.holder)
      setLiveText(t(soft ? 'soft.rejectPenalty' : 'game.rejectPenalty', { name }))
    } else {
      setPenaltyFor(null)
      setLiveText(t('game.liveRejected', { name }))
    }
  }

  const goNextRound = () => {
    const current = gameRef.current
    if (!current || current.phase !== 'boom' || throttled()) return
    const result = nextRound(current)
    if (!result.ok) return
    commit(result.state)
    if (result.state.phase === 'finished') endGame(result.state)
    else setLiveText(t('game.liveReady', { name: nameOf(result.state.holder) }))
  }

  const finishNow = () => {
    const current = gameRef.current
    if (!current || current.phase === 'finished') return
    const result = finish(current, Date.now())
    if (!result.ok) return
    commit(result.state)
    endGame(result.state)
  }

  /** ← en partie illimitée : la seule fin possible, donc on passe au classement après confirmation. */
  const askFinish = async () => {
    const current = gameRef.current
    if (!current || (current.roundIndex === 0 && current.phase !== 'boom')) {
      onGameEnd()
      return
    }
    const ok = await confirm({
      title: t('finishConfirm.title'),
      description: t('finishConfirm.description'),
      confirmLabel: t('finishConfirm.confirm'),
      cancelLabel: t('finishConfirm.cancel'),
      tone: 'primary',
    })
    if (ok) finishNow()
  }

  const askRestart = async () => {
    const ok = await confirm({
      title: tc('confirmRestart.title'),
      description: tc('confirmRestart.description'),
      confirmLabel: tc('confirmRestart.confirm'),
      cancelLabel: tc('confirmRestart.cancel'),
      tone: 'danger',
    })
    if (ok) newGame()
  }

  /** Rend vrai quand il n'y a plus de mèche à surveiller (explosée ou éteinte). */
  const checkExplosion = (): boolean => {
    const current = gameRef.current
    if (!current || current.phase !== 'burning') return true
    const next = resolveIfExpired(current, Date.now())
    if (next === current) return false
    commit(next)
    return true
  }

  /** La bombe bat au rythme du tic-tac : le signal reste visible son coupé. */
  const beat = () => {
    const el = bombRef.current
    if (reduceMotion || !el || typeof el.animate !== 'function') return
    el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], {
      duration: 160,
      easing: 'ease-out',
    })
  }

  // Les minuteurs appellent toujours la DERNIÈRE version de ces gestes (fermetures du rendu courant).
  const actions = useRef({ newGame, checkExplosion, beat })
  actions.current = { newGame, checkExplosion, beat }

  useEffect(
    () => () => {
      if (boomLockTimerRef.current) clearTimeout(boomLockTimerRef.current)
    },
    []
  )

  // Partie neuve seulement quand la reprise a été lue ET tranchée.
  useEffect(() => {
    if (!sessionReady || sessionPending || started) return
    actions.current.newGame()
    setStarted(true)
  }, [sessionReady, sessionPending, started])

  // Sauvegarde continue (jamais avant `started`, qui écraserait la reprise proposée ; jamais une partie finie).
  useEffect(() => {
    if (!started || !game || game.phase === 'finished') return
    saveSession(toPcSave(game))
  }, [started, game, saveSession])

  const phase = game?.phase ?? null
  const explodeAt = game?.explodeAt ?? null
  const roundStartedAt = game?.roundStartedAt ?? null
  const maxFuseMs = pcFuseRangeMs(game?.settings.fuse ?? settings.fuse).max

  // La mèche : un réveil à l'échéance, revérifié au retour d'un onglet caché (iOS gèle les minuteurs).
  useEffect(() => {
    if (phase !== 'burning' || explodeAt === null) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const arm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!actions.current.checkExplosion()) arm()
      }, Math.max(0, explodeAt - Date.now()) + EXPLOSION_MARGIN_MS)
    }
    const onVisibility = () => {
      if (document.hidden) return
      if (!actions.current.checkExplosion()) arm()
    }
    arm()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [phase, explodeAt])

  // Le tic-tac : son rythme ne dépend que du temps écoulé et de la borne HAUTE de la mèche.
  useEffect(() => {
    if (phase !== 'burning' || roundStartedAt === null) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (document.hidden) return
        playGameSound('tick')
        actions.current.beat()
        schedule()
      }, pcTickIntervalMs(Date.now() - roundStartedAt, maxFuseMs))
    }
    const onVisibility = () => {
      if (document.hidden) clearTimeout(timer)
      else schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [phase, roundStartedAt, maxFuseMs])

  // La barre change de boutons à chaque phase : le focus retombait sur <body>.
  useEffect(() => {
    if (!phase) return
    const active = document.activeElement
    if (active && active !== document.body) return
    if (phase === 'finished') {
      endTitleRef.current?.focus()
      return
    }
    const bar = actionBarRef.current
    const target =
      bar?.querySelector<HTMLButtonElement>('button[data-autofocus]:not(:disabled)') ??
      bar?.querySelector<HTMLButtonElement>('button:not(:disabled)')
    target?.focus({ preventScroll: true })
  }, [phase, boomLocked])

  if (!sessionReady) return <div className="p-6 text-center text-base font-medium">{tc('loading')}</div>
  if (sessionPending) return <ResumeGamePrompt onResume={resumeSavedGame} onDiscard={session.discard} />
  if (!game) return <div className="p-6 text-center text-base font-medium">{tc('loading')}</div>

  const unlimited = game.settings.rounds === PC_UNLIMITED_ROUNDS

  // ─── Fin de partie ─────────────────────────────────────────────────────────
  if (game.phase === 'finished') {
    const rows = ranking(game)
    // Simple virgule plutôt qu'Intl.ListFormat, absent des vieux navigateurs (Safari < 14.1, TV).
    const winners = rows.filter((row) => row.won).map((row) => nameOf(row.playerId))
    return (
      <GameShell title={t('title')} onBack={onGameEnd} maxWidth={640}>
        <EndHeading ref={endTitleRef} title={t('end.title')}>
          <p>{t('end.winners', { count: winners.length, names: winners.join(', ') })}</p>
        </EndHeading>

        <EndScores title={t('end.ranking')} className="mt-6">
          {rows.map((row) => {
            const player = playerById(row.playerId)
            if (!player) return null
            return (
              <RankingRow
                key={row.playerId}
                position={row.rank}
                figure={<PlayerCoaster player={player} className="h-11 w-11 text-xl" />}
                name={<PlayerName player={player} />}
                value={soft ? t('soft.points', { count: pcTally(row, 'soft') }) : tc('sipsCount', { count: pcTally(row, 'alcool') })}
                note={[
                  t('game.explosions', { count: row.explosions }),
                  row.penalties > 0 ? t('end.penalties', { count: row.penalties }) : null,
                ]
                  .filter(Boolean)
                  .join(', ')}
              />
            )
          })}
        </EndScores>

        <EndActionDock
          voiceGutter={false}
          feedback={<FirstGameFeedbackCard variant="banner" mode="local" gameId="patate-chaude" />}
        >
          <Button variant="primary" size="page" className="w-full" onClick={newGame}>
            {tc('replay')}
          </Button>
          <Button variant="quiet" size="game" className="w-full" onClick={onGameEnd}>
            {tc('quit')}
          </Button>
        </EndActionDock>
      </GameShell>
    )
  }

  // ─── Partie en cours ───────────────────────────────────────────────────────
  const roundLabel = unlimited
    ? t('game.round', { current: game.roundIndex + 1 })
    : t('game.roundOf', { current: game.roundIndex + 1, total: game.settings.rounds })

  // Une seule voix pour le lecteur d'écran, montée en permanence au même rang devant le BOUM et la
  // coquille du jeu, qui se remplacent : une région créée avec son texte se tait souvent.
  const liveRegion = (
    <p role="status" aria-live="polite" className="sr-only">
      {liveText}
    </p>
  )

  if (game.phase === 'boom') {
    // Un BOUM a toujours son bilan (resolveIfExpired, restorePcSave) : le repli ne sert qu'au typage.
    const boom = game.lastBoom ?? { playerId: game.holder, round: game.roundIndex, fuseMs: 0, passes: game.passes }
    return (
      <>
        {confirmDialog}
        {liveRegion}
        <PcBoomScreen
          boom={boom}
          loser={playerById(boom.playerId)}
          verdict={verdictFor(boom.playerId)}
          roundLabel={roundLabel}
          lastRound={isLastRound(game)}
          locked={boomLocked}
          onNext={goNextRound}
          onFinish={unlimited ? finishNow : undefined}
          actionsRef={actionBarRef}
        />
      </>
    )
  }

  const holder = playerById(game.holder)
  const nextPlayer = playerById(nextHolderId(game))
  const challenge = game.phase === 'burning' ? game.challenge : null

  const headerRight = (
    <>
      <Button
        variant="outline"
        size="gameIcon"
        onClick={toggleMuted}
        aria-label={muted ? t('game.soundOn') : t('game.soundOff')}
      >
        {muted ? <VolumeX aria-hidden className="h-5 w-5" /> : <Volume2 aria-hidden className="h-5 w-5" />}
      </Button>
      <Button
        variant="outline"
        size="gameIcon"
        onClick={() => void askRestart()}
        aria-label={tc('confirmRestart.confirm')}
      >
        <RotateCcw aria-hidden className="h-5 w-5" />
      </Button>
    </>
  )

  let actionBar: ReactNode
  if (game.phase === 'ready') {
    actionBar = (
      <div key="ready" ref={actionBarRef} className="flex w-full">
        <Button data-autofocus variant="primary" size="page" className="w-full" onClick={light}>
          {t('game.light')}
        </Button>
      </div>
    )
  } else {
    actionBar = (
      <div key="burning" ref={actionBarRef} className="flex w-full gap-2">
        <Button variant="quiet" size="page" className="shrink-0 whitespace-normal px-3" onClick={rejectWord}>
          {t('game.rejected')}
        </Button>
        <Button data-autofocus variant="primary" size="page" className="min-w-0 flex-1 whitespace-normal px-3" onClick={passBomb}>
          <span className="line-clamp-2">{t('game.passTo', { name: nextPlayer?.name ?? '' })}</span>
        </Button>
      </div>
    )
  }

  return (
    <>
      {confirmDialog}
      {liveRegion}
      <GameShell
        title={t('title')}
        headerSubtitle={roundLabel}
        onBack={unlimited ? () => void askFinish() : onGameEnd}
        headerRight={headerRight}
        actionBar={actionBar}
        maxWidth={640}
        center={game.phase === 'ready' && game.roundIndex === 0}
      >
        <div className="flex flex-col items-center gap-3 sm:gap-4">
          {challenge && (
            <PlayingCard corners={false} className="w-full max-w-sm rounded-[22px] border-[3px] px-4 pb-4 pt-3 text-center">
              <p className="text-base font-bold text-suit-red">
                {t(`game.kinds.${challenge.kind}`)}
              </p>
              <p className={cn('mt-1 break-words font-poster', CHALLENGE_VALUE_CLASS[challenge.kind])}>
                {challengeText(challenge)}
              </p>
            </PlayingCard>
          )}

          <div className="flex flex-col items-center gap-1">
            <BombArt
              ref={bombRef}
              lit={game.phase === 'burning'}
              className={game.phase === 'burning' ? 'h-28 w-28 sm:h-44 sm:w-44 [@media(max-height:850px)]:sm:h-32 [@media(max-height:850px)]:sm:w-32' : 'h-48 w-48 sm:h-56 sm:w-56'}
            />
            {game.phase === 'burning' && (
              <p aria-hidden className="font-poster text-[28px] leading-none text-pop">
                {t('game.tickTock')}
              </p>
            )}
          </div>

          <div className="flex w-full flex-col items-center gap-1 text-center">
            <span className="text-base font-bold text-pop">{t('game.holderLead')}</span>
            {holder && (
              <motion.div
                key={holder.id}
                initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="flex min-w-0 max-w-full items-center gap-3"
              >
                <PlayerCoaster player={holder} className="h-16 w-16 text-3xl" />
                <PlayerName player={holder} className="min-w-0 truncate font-poster text-[52px] leading-[1.1]" />
              </motion.div>
            )}
          </div>

          {game.phase === 'burning' ? (
            <div className="flex flex-col items-center gap-2">
              {!penaltyFor && (
                <span className="rounded-full border-2 border-line bg-sheet px-3 py-1 text-[15px] font-semibold tabular-nums">
                  {t('game.passes', { count: game.passes })}
                </span>
              )}
              {penaltyFor ? (
                <p className="rounded-2xl border-2 border-coal bg-suit-red px-4 py-2 text-balance text-center font-poster text-[26px] leading-[0.95] text-cream">
                  {t(soft ? 'soft.rejectPenalty' : 'game.rejectPenalty', { name: nameOf(penaltyFor) })}
                </p>
              ) : game.rejectsInARow > 0 ? (
                <p className="text-balance text-center text-base font-bold text-red-300">
                  {t(soft ? 'soft.rejectedOnce' : 'game.rejectedOnce', { name: holder?.name ?? '' })}
                </p>
              ) : null}
            </div>
          ) : (
            <>
              <p className="max-w-sm text-pretty text-center text-base font-medium leading-snug">{t('game.readyHint')}</p>
              {game.roundIndex > 0 && <Standings state={game} players={players} soft={soft} />}
            </>
          )}
        </div>
      </GameShell>
    </>
  )
}

/** Tableau des explosions entre deux manches, du moins exposé au plus exposé. */
function Standings({ state, players, soft }: { state: PcState; players: Player[]; soft: boolean }) {
  const t = useTranslations('games.patate-chaude')
  const tc = useTranslations('common')
  return (
    <EndScores title={t('game.standings')} className="mt-2">
      {ranking(state).map((row) => {
        const player = players.find((p) => p.id === row.playerId)
        if (!player) return null
        return (
          <RankingRow
            key={row.playerId}
            figure={<PlayerCoaster player={player} className="h-11 w-11 text-xl" />}
            name={<PlayerName player={player} />}
            value={soft ? t('soft.points', { count: pcTally(row, 'soft') }) : tc('sipsCount', { count: pcTally(row, 'alcool') })}
            note={t('game.explosions', { count: row.explosions })}
          />
        )
      })}
    </EndScores>
  )
}
