"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { X } from 'lucide-react'
import { loadPawnArt, pawnArtKey } from '@/lib/pawns/render'
import { playGameSound } from '@/lib/sound/game-sounds'
import { rafaleBots } from '@/lib/rafale/bots'
import { RAFALE_SEAT_COLORS, rafaleSeatView } from '@/lib/rafale/display'
import { createRafale, seedRafale, type RafaleState } from '@/lib/rafale/engine'
import { isMiniPlan } from '@/lib/rafale/mini'
import { RAFALE_ROUNDS, rafaleHasBots, type RafaleRoundId } from '@/lib/rafale/rounds'
import { SoundButton, Thread } from './bar'
import { BotSeat, PlayerSeat, type ArenaSeat } from './bench'
import type { Point } from './fx'
import { preloadMiniArt } from './mini/cast'
import { MiniStage } from './mini/mini-stage'
import { FlyingPotato, Scene } from './scene'
import { useArenaBody } from './use-arena-body'
import { useArenaInput, useStillPage } from './use-arena-input'
import { useRafaleEngine } from './use-rafale-engine'
import { useRafaleText } from './use-rafale-text'
import '@/styles/rafale.css'

export type RafaleArenaProps = {
  player: ArenaSeat
  order: readonly RafaleRoundId[]
  /** Graine de la série ; null tant que le serveur n'a pas répondu. */
  seed: string | null
  onEnd: (state: RafaleState) => void
  onQuit: () => void
  /** Écran quitté en pleine série : elle ne compte plus. */
  onInterrupted: () => void
}

/** Le tic-tac : la mèche de la patate, qui se resserre, et les deux premières secondes de Pile Poil. */
function useMetronome() {
  const lastTick = useRef(0)
  const lastFrame = useRef(0)
  return useCallback(({ phase, round }: RafaleState, at: number) => {
    const from = lastFrame.current
    lastFrame.current = at
    if (phase !== 'play' || !round) return
    if (round.id === 'patate') {
      const burnt = Math.min(1, (at - round.startedAt) / round.fuseMs)
      if (at - lastTick.current <= 420 - 300 * burnt) return
      lastTick.current = at
      playGameSound('tick')
    } else if (round.id === 'pile') {
      const second = Math.floor((at - round.startedAt) / 1000)
      if (second > Math.floor((from - round.startedAt) / 1000) && second > 0 && second < 3) playGameSound('tick')
    }
  }, [])
}

/**
 * La Rafale en solo, plein écran : le pion du joueur en bas, la scène au milieu, les trois bots en face
 * quand la manche en a. Le moteur (`@/lib/rafale/engine`) décide de tout ; ici, une horloge à la cadence
 * de l'écran, le doigt, le clavier, les sons et les effets.
 */
export function RafaleArena({ player, order, seed, onEnd, onQuit, onInterrupted }: RafaleArenaProps) {
  const t = useTranslations('games.rafale')
  const text = useRafaleText()
  const [host, setHost] = useState<HTMLElement | null>(null)
  const body = useArenaBody()
  const { root, fx, calm, flash, register, rect, centre, hop } = body

  /* ── Les adversaires de la série : leurs dessins se chargent avant leur première manche ── */
  const seats = useMemo<ArenaSeat[]>(() => {
    const bots = seed === null ? [] : rafaleBots(seed)
    return [player, ...bots.map(({ name, look }, i) => ({ name, look, color: RAFALE_SEAT_COLORS[i + 1] }))]
  }, [player, seed])
  const botNames = useMemo(() => seats.slice(1).map((seat) => seat.name), [seats])
  const companions = useMemo(() => seats.slice(1).map((seat) => seat.look), [seats])
  useEffect(() => seats.forEach((seat) => void loadPawnArt(pawnArtKey(seat.look))), [seats])
  useEffect(() => preloadMiniArt(player.look), [player.look])

  /** Où la patate se pose devant chaque pion : côté scène, sous le nom d'un bot. `half` : sa demi-hauteur. */
  const place = useCallback(
    (seat: number, half = 42): Point => {
      const r = rect(seat)
      return r ? { x: r.left + r.width / 2, y: seat === 0 ? r.top - 14 : r.bottom + half + 6 } : centre()
    },
    [rect, centre]
  )

  const { state, live, play, press, onPoke, onFinish } = useRafaleEngine({
    open: () => createRafale({ now: performance.now(), order, seed }),
    until: 'end',
    body,
    place,
    onFrame: useMetronome(),
    onOver: onEnd,
  })
  const { onPress, onAssistedPress } = useArenaInput(root, press, onQuit)

  /* ── La graine de la série arrive pendant que le joueur touche son pion ── */
  useEffect(() => {
    if (seed === null || live.current.seed !== null) return
    play({ state: seedRafale(live.current, seed, order), events: [] })
  }, [seed, order, live, play])

  useEffect(() => {
    const onVisibility = () => {
      const { phase } = live.current
      if (document.hidden && phase !== 'gather' && phase !== 'end') onInterrupted()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [live, onInterrupted])

  const { phase, index, plan, result } = state
  useEffect(() => {
    if (phase === 'settle' && result?.seats[0].tone === 'top') hop(0, 1.3)
  }, [phase, result, hop])

  /* ── La page autour ── */
  // Dans <body> : la coquille des jeux décale ses enfants et laisserait dépasser la barre du site.
  useEffect(() => setHost(document.body), [])
  useStillPage(root, host !== null)
  useEffect(() => {
    if (!host) return
    root.current?.focus({ preventScroll: true })
    // La barre du site et la page, cachées dessous, ne répondent plus au clavier ni au lecteur d'écran.
    const shell = document.querySelector('.fullscreen-container')
    const hidden = Array.from(shell?.children ?? []).filter((child) => !child.hasAttribute('inert'))
    hidden.forEach((child) => child.setAttribute('inert', ''))
    return () => hidden.forEach((child) => child.removeAttribute('inert'))
  }, [host, root])

  /* ── Une seule voix pour le lecteur d'écran ── */
  let voice = ''
  if (phase === 'gather') voice = `${t('gather.title')}. ${t('gather.sub')}`
  else if (phase === 'brief' && plan) {
    const { title, sub } = text.brief(plan)
    voice = [title, sub, ...(rafaleHasBots(plan.id) ? [t('arena.against', { names: text.names(botNames) })] : [])].join('. ')
  } else if (phase === 'verdict' && result) {
    voice = [...(result.note ? [text.note(result.note, botNames)] : []), t('solo.points', { points: result.points })].join('. ')
  }

  const earned = state.history.reduce((sum, round) => sum + round.points, 0)
  const drawn = plan !== null && phase !== 'count' && isMiniPlan(plan) ? plan : null
  // À la course, les bots sont sur la piste : en face, ils feraient double emploi.
  const facing = plan !== null && rafaleHasBots(plan.id) && plan.id !== 'coups'
  const view = (seat: number) => {
    const { label, ...rest } = rafaleSeatView(state, seat)
    return { seat: seats[seat], index: seat, bubble: label ? text.label(label) : null, register, ...rest }
  }

  if (!host) return null
  return createPortal(
    <section
      ref={root}
      tabIndex={-1}
      aria-label={t('title')}
      className="rf-arena"
      data-phase={phase}
      data-facing={facing ? '' : undefined}
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="rf-bar">
        <button type="button" className="rf-bar-button" onClick={onQuit} aria-label={t('arena.quit')}>
          <X aria-hidden size={20} />
        </button>
        <Thread points={earned} index={phase === 'gather' || phase === 'count' ? null : index} total={RAFALE_ROUNDS} over={phase === 'end'} />
        <SoundButton />
      </header>
      {facing && (
        <div className="rf-bench" data-row="bots">
          {seats.slice(1).map((bot, i) => (
            <BotSeat key={bot.name} {...view(i + 1)} />
          ))}
        </div>
      )}
      {drawn ? (
        <MiniStage
          key={`drawn-${index}`}
          state={state}
          plan={drawn}
          seat={player}
          companions={companions}
          text={text}
          body={body}
          onFinish={onFinish}
        />
      ) : (
        <>
          <Scene state={state} seats={seats} text={text} onPoke={onPoke} />
          <div className="rf-bench" data-row="player">
            <PlayerSeat {...view(0)} label={t('arena.mySeat')} onPress={onPress} onAssistedPress={onAssistedPress} />
          </div>
        </>
      )}

      <FlyingPotato state={state} still={calm} place={place} centre={centre} />
      <div ref={fx} className="rf-fx" aria-hidden />
      {flash > 0 && !calm && <div key={flash} className="rf-flash" aria-hidden />}
      <p className="sr-only" role="status" aria-live="polite">
        {voice}
      </p>
    </section>,
    host
  )
}
