"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard'
import { GameShell } from '@/components/game/GameShell'
import { EndActionDock } from '@/components/game/EndActionDock'
import { EndHeading } from '@/components/game/EndScores'
import { PrelobbySection } from '@/components/game/LocalGamePrelobby'
import { CONFETTI_COLORS, fireConfetti, preloadConfetti } from '@/components/online/EndConfetti'
import { RafaleLeaderboard } from '@/components/rafale/RafaleLeaderboard'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import { useDeadline } from '@/hooks/useDeadline'
import { useRafaleSubmission } from '@/hooks/useRafaleSubmission'
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers'
import { reportLocalGame } from '@/lib/local-game-beacon'
import { shareLink } from '@/lib/native-share'
import { DEFAULT_PAWN_LOOK, defaultPawnLook } from '@/lib/pawns/look'
import { accountPawn } from '@/lib/pawns/players'
import { randomSeed } from '@/lib/petit-buveur/rng'
import { playGameSound } from '@/lib/sound/game-sounds'
import { startRafaleRun } from '@/lib/rafale/client'
import { holdPendingRafale, keepDeviceBest, type PendingRafale } from '@/lib/rafale/device'
import { RAFALE_SEAT_COLORS } from '@/lib/rafale/display'
import type { RafaleState } from '@/lib/rafale/engine'
import { RAFALE_MAX_POINTS, rafaleWeekOrder, type RafaleRoundId } from '@/lib/rafale/rounds'
import { rafaleWeekAt } from '@/lib/rafale/week'
import { RafaleArena } from './arena'
import type { ArenaSeat } from './bench'
import { RoundBars } from './round-bars'
import { ScoreStatus } from './score-claim'
import { useRafaleDates } from './use-rafale-week'

/** Le doigt tapait encore il y a un instant : « Rejouer » attend avant de répondre. */
const END_HOLD_MS = 800
const SHARE_FEEDBACK_MS = 2_500

/** `token` null : série lancée sans le serveur, son score reste sur l'appareil. */
type Run = { week: string; order: RafaleRoundId[]; seed: string; token: string | null; startedAt: number }

type Outcome = {
  week: string
  order: RafaleRoundId[]
  points: number
  rounds: number[]
  device: { best: number; improved: boolean }
  /** La série à classer : celle-ci, ou une meilleure qui attendait déjà un pseudo. */
  pending: PendingRafale | null
}

/** Une série solo : départ demandé au serveur, huit manches, résultat classé. */
export default function SoloGame({ onExit }: { onExit: () => void }) {
  const t = useTranslations('games.rafale')
  const { user } = useAuth()
  const { selectedIds } = useSelectedPlayers()
  const [attempt, setAttempt] = useState(0)
  const [run, setRun] = useState<Run | null>(null)
  const [outcome, setOutcome] = useState<Outcome | 'interrupted' | null>(null)
  const [localOrder] = useState(() => rafaleWeekOrder(rafaleWeekAt(Date.now()).key))

  useEffect(preloadConfetti, [])

  // Sans table, ou en mode en ligne, la coquille des jeux n'a pas compté l'ouverture de cette partie.
  const counted = useRef(selectedIds.length > 0 && user?.playMode !== 'online')
  useEffect(() => {
    if (counted.current) return
    counted.current = true
    reportLocalGame('rafale', 'start')
  }, [])

  useEffect(() => {
    let alive = true
    const startedAt = Date.now()
    void startRafaleRun().then((answer) => {
      if (!alive) return
      const week = answer?.week ?? rafaleWeekAt(Date.now()).key
      setRun({ week, order: rafaleWeekOrder(week), seed: answer?.seed ?? `device:${randomSeed()}`, token: answer?.token ?? null, startedAt })
    })
    return () => {
      alive = false
    }
  }, [attempt])

  // Le nom et le pion du classement : ceux du compte, ou « Toi » pour un visiteur.
  const player = useMemo<ArenaSeat>(() => {
    const name = user ? (user.onlineDisplayName ?? user.displayName) : null
    return {
      name: name ?? t('solo.you'),
      color: RAFALE_SEAT_COLORS[0],
      look: accountPawn(user?.onlinePreferences) ?? (name ? defaultPawnLook(name) : { ...DEFAULT_PAWN_LOOK }),
    }
  }, [user, t])

  const replay = () => {
    playGameSound('step')
    setRun(null)
    setOutcome(null)
    setAttempt((n) => n + 1)
  }

  const onEnd = useCallback(
    (state: RafaleState) => {
      if (!run) return
      const rounds = state.history.map((round) => round.points)
      const points = rounds.reduce((sum, n) => sum + n, 0)
      const measures = state.history.map((round) => round.measure)
      const { week, order, token, startedAt } = run
      setOutcome({
        week,
        order,
        points,
        rounds,
        device: keepDeviceBest({ week, points, rounds }),
        pending: token ? holdPendingRafale({ week, points, rounds, measures, token, startedAt }, Date.now()) : null,
      })
      // La carte d'avis l'envoie aussi, mais elle attend parfois un pseudo : la fin compte dès maintenant.
      reportLocalGame('rafale', 'end')
    },
    [run]
  )
  const onInterrupted = useCallback(() => setOutcome('interrupted'), [])

  if (outcome === 'interrupted') return <Interrupted onReplay={replay} onExit={onExit} />
  if (outcome) return <SoloResult outcome={outcome} onReplay={replay} onExit={onExit} />
  return (
    <RafaleArena
      key={attempt}
      player={player}
      order={run?.order ?? localOrder}
      seed={run?.seed ?? null}
      onEnd={onEnd}
      onQuit={onExit}
      onInterrupted={onInterrupted}
    />
  )
}

function Interrupted({ onReplay, onExit }: { onReplay: () => void; onExit: () => void }) {
  const t = useTranslations('games.rafale')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  return (
    <GameShell title={t('solo.title')} onBack={onExit} maxWidth={560} center>
      <EndHeading ref={heading} title={t('solo.interrupted.title')}>
        <p>{t('solo.interrupted.text')}</p>
      </EndHeading>
      <EndActionDock voiceGutter={false}>
        <Button variant="primary" size="gameLg" className="w-full" onClick={onReplay}>
          {t('solo.interrupted.restart')}
        </Button>
        <Button variant="quiet" size="game" className="w-full" onClick={onExit}>
          {t('leave')}
        </Button>
      </EndActionDock>
    </GameShell>
  )
}

/** Un rond par manche, pour montrer sa série sans rien en dévoiler. */
const mark = (points: number) => (points >= 80 ? '●' : points >= 40 ? '◐' : '○')

function SoloResult({ outcome, onReplay, onExit }: { outcome: Outcome; onReplay: () => void; onExit: () => void }) {
  const t = useTranslations('games.rafale')
  const tc = useTranslations('common')
  const dates = useRafaleDates()
  const { week, order, points, rounds, device, pending } = outcome
  const submission = useRafaleSubmission(pending)
  const [readyAt] = useState(() => Date.now() + END_HOLD_MS)
  const held = !useDeadline(readyAt)
  const [shared, setShared] = useState<'copied' | 'failed' | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  const sent = submission.status === 'sent' ? submission.response : null
  // Le serveur a le dernier mot : le meilleur score a pu être fait sur un autre appareil. Un envoi
  // répété (réponse perdue en route) ne se voit plus comme un progrès : l'appareil, lui, s'en souvient.
  const best = sent ? sent.best : device.best
  const improved = points >= best && (device.improved || sent?.improved === true)
  // Une demande à la fois : l'avis attend que le score soit classé, ou qu'il n'ait pas à l'être.
  const asksFeedback = submission.status === 'sent' || submission.status === 'idle'

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    playGameSound(device.improved ? 'victory' : 'turn')
    if (device.improved) fireConfetti({ particleCount: 90, spread: 75, origin: { x: 0.5, y: 0.35 }, colors: CONFETTI_COLORS })
  }, [device.improved])

  useEffect(() => {
    if (!shared) return
    const timer = window.setTimeout(() => setShared(null), SHARE_FEEDBACK_MS)
    return () => window.clearTimeout(timer)
  }, [shared])

  const share = async () => {
    // Sans langue dans l'adresse : l'ami garde la sienne.
    const url = `${window.location.origin}/games/rafale`
    const text = t('solo.share.text', { date: dates.series(week), marks: rounds.map(mark).join(''), points, max: RAFALE_MAX_POINTS })
    const result = await shareLink({ title: t('solo.title'), text, url, clipboardText: `${text}\n${url}` })
    if (result === 'copied' || result === 'failed') setShared(result)
  }

  return (
    <GameShell
      title={t('solo.title')}
      headerSubtitle={t('solo.series', { date: dates.series(week) })}
      onBack={onExit}
      maxWidth={560}
    >
      <div className="text-center">
        <h2 ref={heading} tabIndex={-1} className="font-poster text-[112px] leading-[0.8] text-pop focus:outline-none">
          {points} <span className="-ml-1 text-[34px] text-ink">{t('solo.outOf', { max: RAFALE_MAX_POINTS })}</span>
        </h2>
        <p className="mt-3 text-balance text-[16.5px] font-semibold">{improved ? t('solo.best') : t('solo.bestStays', { points: best })}</p>
      </div>

      <div className="mt-4">
        {pending ? (
          <ScoreStatus submission={submission} points={pending.points} />
        ) : (
          <Notice tone="plain">{t('solo.unranked')}</Notice>
        )}
      </div>

      <div className="mt-5">
        <RoundBars order={order} points={rounds} />
      </div>

      <PrelobbySection label={t('solo.board')} className="mt-6">
        <RafaleLeaderboard initial={sent?.board ?? null} />
      </PrelobbySection>

      <EndActionDock
        voiceGutter={false}
        feedback={asksFeedback && <FirstGameFeedbackCard variant="banner" mode="local" gameId="rafale" />}
      >
        <div className="grid grid-cols-2 gap-2">
          <Button variant="quiet" size="gameLg" className="whitespace-normal px-2 leading-[0.95]" disabled={held} onClick={onReplay}>
            {tc('replay')}
          </Button>
          {/* Un seul bouton rouge par écran : le pseudo d'abord, le défi ensuite. */}
          <Button
            variant={submission.status === 'guest' ? 'quiet' : 'primary'}
            size="gameLg"
            className="whitespace-normal px-2 leading-[0.95]"
            disabled={held}
            onClick={share}
          >
            <span aria-live="polite">{shared ? t(`solo.share.${shared}`) : t('solo.share.cta')}</span>
          </Button>
        </div>
      </EndActionDock>
    </GameShell>
  )
}
