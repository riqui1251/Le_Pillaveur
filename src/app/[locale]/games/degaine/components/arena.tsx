"use client"

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import type { Player } from '@/lib/players'
import type { AmbianceMode } from '@/lib/ambiance-mode'
import { Button } from '@/components/ui/button'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { PlayerName } from '@/components/ui/PlayerName'
import { cn } from '@/lib/utils'
import {
  currentRoundRecord,
  currentScore,
  otherSide,
  stampFrom,
  type DegaineState,
  type DuelSide,
} from '@/lib/degaine/engine'
import {
  matchLabel,
  roundNumber,
  sideOutcome,
  sideTime,
  type SideOutcomeView,
  type TextRef,
} from '@/lib/degaine/display'
import type { DegaineText } from './use-degaine-text'

/**
 * Après le verdict, les boutons attendent un instant : un doigt encore lancé vers sa moitié ne
 * doit pas enchaîner la manche suivante par mégarde.
 */
const ACTIONS_ARM_MS = 700

/** Clavier (ordinateur, deux joueurs côte à côte) : F pour la moitié du haut, J pour celle du bas. */
const KEY_SIDES: Record<string, DuelSide> = { KeyF: 'a', KeyJ: 'b' }
const KEY_LABELS: Record<DuelSide, string> = { a: 'F', b: 'J' }

type ArenaProps = {
  state: DegaineState
  players: Player[]
  ambiance: AmbianceMode
  /** Téléphone posé entre deux joueurs face à face : la moitié du haut se lit à l'envers. */
  faceToFace: boolean
  text: DegaineText
  formatMs: (ms: number) => string
  onPress: (side: DuelSide, at: number) => void
  onNextRound: () => void
  onRematch: () => void
  onClose: () => void
}

const SIGNAL_CLASS = 'whitespace-nowrap font-poster text-[clamp(4rem,21vw,10rem)] leading-[0.9] text-gold'

export function DuelArena({
  state,
  players,
  ambiance,
  faceToFace,
  text,
  formatMs,
  onPress,
  onNextRound,
  onRematch,
  onClose,
}: ArenaProps) {
  const rootRef = useRef<HTMLElement>(null)
  /** Doigts posés : chacun compte pour la moitié où il s'est posé, une seule fois. */
  const pointersRef = useRef(new Map<number, DuelSide>())
  const [armedSeq, setArmedSeq] = useState<number | null>(null)

  const duel = state.duel
  const settled = duel?.settled ?? false
  const seq = state.duelSeq

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!settled) return
    const timer = window.setTimeout(() => setArmedSeq(seq), ACTIONS_ARM_MS)
    return () => window.clearTimeout(timer)
  }, [settled, seq])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
      const side = KEY_SIDES[event.code]
      if (side) {
        event.preventDefault()
        onPress(side, stampFrom(event.timeStamp, performance.now()))
      } else if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onPress, onClose])

  if (!duel || typeof document === 'undefined') return null

  const playerById = (id: string) => players.find(p => p.id === id)
  const record = currentRoundRecord(state)
  const score = currentScore(state) ?? { a: 0, b: 0 }
  const bestOf3 = state.settings.roundsPerDuel === 3
  const labelParts = [
    ...matchLabel(state, duel.matchId).map(ref => text(ref.key, ref.values)),
    ...(bestOf3 ? [text('arena.roundNumber', { number: roundNumber(state) })] : []),
  ]
  const armed = settled && armedSeq === seq

  const down = (side: DuelSide) => (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (pointersRef.current.has(event.pointerId)) return
    pointersRef.current.set(event.pointerId, side)
    try {
      // Souris : sans capture, un relâcher hors de la moitié laisserait ce pointeur « posé ».
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // pointeur déjà levé : rien à capturer
    }
    onPress(side, stampFrom(event.timeStamp, performance.now()))
  }
  const release = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId)
  }

  let actions: { primary: { label: string; onClick: () => void }; secondary?: { label: string; onClick: () => void } } | null = null
  if (settled && record) {
    if (record.outcome !== 'win') actions = { primary: { label: text('arena.actions.replayRound'), onClick: onNextRound } }
    else if (!record.decided) actions = { primary: { label: text('arena.actions.nextRound'), onClick: onNextRound } }
    else if (state.settings.format === 'free') {
      actions = {
        primary: { label: text('arena.actions.rematch'), onClick: onRematch },
        secondary: { label: text('arena.actions.otherDuellists'), onClick: onClose },
      }
    } else if (state.finished) actions = { primary: { label: text('arena.actions.seeChampion'), onClick: onClose } }
    else actions = { primary: { label: text('arena.actions.nextDuel'), onClick: onClose } }
  }

  const half = (side: DuelSide) => {
    const id = duel[side]
    const player = playerById(id)
    const opponent = playerById(duel[otherSide(side)])
    const outcome = duel.phase === 'result' && record ? sideOutcome(state, record, side, ambiance) : null
    return (
      <DuelHalf
        side={side}
        rotated={faceToFace && side === 'a'}
        soft={ambiance === 'soft'}
        player={player}
        opponentName={opponent?.name ?? ''}
        state={state}
        outcome={outcome}
        mine={score[side]}
        theirs={score[otherSide(side)]}
        showScore={bestOf3}
        keyHint={faceToFace ? null : KEY_LABELS[side]}
        text={text}
        formatMs={formatMs}
        onPointerDown={down(side)}
        onPointerEnd={release}
        onReady={() => onPress(side, performance.now())}
      />
    )
  }

  // Rendue sous <body> : dans la coquille des jeux (space-y), la section prenait une marge haute et
  // laissait au-dessus du duelliste du haut une bande de la barre du site, encore touchable.
  return createPortal(
    <section
      ref={rootRef}
      tabIndex={-1}
      aria-label={text('arena.label', { a: playerById(duel.a)?.name ?? '', b: playerById(duel.b)?.name ?? '' })}
      className="on-felt fixed inset-0 z-[45] flex touch-none select-none flex-col overflow-hidden bg-felt text-cream [-webkit-touch-callout:none] focus:outline-none"
      onContextMenu={event => event.preventDefault()}
    >
      {half('a')}

      <div className="on-paper relative z-10 flex h-16 shrink-0 items-center gap-2 border-y-[3px] border-coal bg-sheet px-3 text-ink">
        <Button
          type="button"
          variant="outline"
          size="gameIcon"
          onClick={onClose}
          aria-label={text('arena.close')} className="shrink-0"
        >
          <X aria-hidden className="h-5 w-5" />
        </Button>
        {actions ? (
          <div className="flex min-w-0 flex-1 gap-2">
            {actions.secondary && (
              <Button
                type="button"
                variant="quiet"
                size="game"
                disabled={!armed}
                onClick={actions.secondary.onClick}
                className="flex-1 whitespace-normal px-2 text-[20px] leading-none"
              >
                {actions.secondary.label}
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="game"
              disabled={!armed}
              onClick={actions.primary.onClick}
              className="flex-1 whitespace-normal px-2 text-[20px] leading-none"
            >
              {actions.primary.label}
            </Button>
          </div>
        ) : (
          // Sur deux lignes : tronqué à une seule, « Manche N » disparaissait à 375 px. Chaque partie reste
          // d'un tenant, pour ne jamais laisser un numéro seul à la ligne.
          <p className="flex max-h-full min-w-0 flex-1 flex-wrap content-center justify-center gap-x-3 overflow-hidden text-center font-poster text-[23px] leading-[1.05]">
            {labelParts.map((part, index) => (
              <span key={index} className="whitespace-nowrap">{part}</span>
            ))}
          </p>
        )}
        {/* Contrepoids du bouton de sortie : le libellé reste centré sur l'écran. */}
        {!actions && <span aria-hidden className="h-11 w-11 shrink-0" />}
      </div>

      {half('b')}
    </section>,
    document.body
  )
}

type DuelHalfProps = {
  side: DuelSide
  rotated: boolean
  /** Sans alcool : le tapis passe au bleu, la moitié du haut doit s'en distinguer. */
  soft: boolean
  player: Player | undefined
  opponentName: string
  state: DegaineState
  outcome: SideOutcomeView | null
  mine: number
  theirs: number
  showScore: boolean
  keyHint: string | null
  text: DegaineText
  formatMs: (ms: number) => string
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void
  onPointerEnd: (event: ReactPointerEvent<HTMLDivElement>) => void
  onReady: () => void
}

function DuelHalf({
  side,
  rotated,
  soft,
  player,
  opponentName,
  state,
  outcome,
  mine,
  theirs,
  showScore,
  keyHint,
  text,
  formatMs,
  onPointerDown,
  onPointerEnd,
  onReady,
}: DuelHalfProps) {
  const duel = state.duel
  if (!duel) return null
  const phase = duel.phase
  const ready = duel.ready[side]
  const tr = (ref: TextRef) => text(ref.key, ref.values)
  const tone = outcome?.tone ?? null

  const large = phase === 'ready' || phase === 'result'
  const name = player ? (
    <span className="flex min-w-0 max-w-full items-center justify-center gap-3">
      <PlayerCoaster player={player} className={large ? 'h-16 w-16 text-3xl' : 'h-14 w-14 text-2xl'} />
      <span className={cn('min-w-0 break-words font-poster', large ? 'text-[44px] leading-[1]' : 'text-[38px] leading-[1]')}>
        <PlayerName player={player} />
      </span>
    </span>
  ) : null

  const scoreLine = showScore ? (
    <p className="text-[17px] font-bold">
      {text('arena.score', { mine, theirs })}
    </p>
  ) : null

  let body: ReactNode
  if (phase === 'ready') {
    body = (
      <>
        {name}
        {scoreLine}
        {ready ? (
          <div className="flex flex-col items-center gap-2">
            <p className="font-poster text-[64px] leading-[0.9] text-gold">{text('arena.onGuard')}</p>
            <p className="text-pretty text-[17px] font-semibold">{text('arena.waitingFor', { name: opponentName })}</p>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={onReady}
              className="flex h-[min(8rem,22vh)] w-[min(8rem,22vh)] shrink-0 items-center justify-center rounded-full border-4 border-coal bg-gold font-poster text-[42px] leading-none text-coal"
            >
              {text('arena.ready')}
            </button>
            {/* L'avis d'interruption remplace la consigne : empilés, ils débordaient d'une moitié d'écran court. */}
            {duel.interrupted ? (
              <p className="max-w-xs text-pretty rounded-xl border-2 border-coal bg-suit-red px-3 py-1.5 text-[15px] font-bold leading-snug text-cream">
                {text('arena.interrupted')}
              </p>
            ) : (
              <p className="max-w-xs text-pretty text-[16px] font-semibold leading-snug">{text('arena.readyHint')}</p>
            )}
          </>
        )}
      </>
    )
  } else if (phase === 'waiting') {
    body = (
      <>
        {name}
        <p className="font-poster text-[72px] leading-[0.9] motion-safe:animate-pulse">{text('arena.attention')}</p>
      </>
    )
  } else if (phase === 'decoy') {
    const word = duel.decoyIndex !== null ? duel.decoys[duel.decoyIndex]?.word : undefined
    body = (
      <>
        {name}
        {/* Même allure que « FEU ! » : un leurre qui se distinguerait au premier coup d'œil ne piégerait personne. */}
        <p className={SIGNAL_CLASS}>{word ? text(`arena.decoys.${word}`) : text('arena.attention')}</p>
      </>
    )
  } else if (phase === 'fire') {
    body = (
      <>
        {name}
        <p className={SIGNAL_CLASS}>{text('arena.fire')}</p>
      </>
    )
  } else {
    const time = sideTime(duel, side)
    body = (
      <>
        {name}
        <p className="font-poster text-[48px] leading-[0.9] lining-nums tabular-nums">
          {time.kind === 'ms'
            ? formatMs(time.ms)
            : time.kind === 'early'
              ? text('arena.tooEarly')
              : time.kind === 'decoy'
                ? text('arena.fellFor', { word: text(`arena.decoys.${time.word}`) })
                : text('arena.noTime')}
        </p>
        {outcome && (
          <div className="flex max-w-full flex-col items-center gap-1">
            <p className="text-balance font-poster text-[32px] leading-[0.95]">{tr(outcome.title)}</p>
            {outcome.costs.length > 0 && (
              <p className="text-balance font-poster text-[clamp(2.25rem,11vw,3.25rem)] leading-[0.95]">
                {outcome.costs.map(tr).join(', ')}
              </p>
            )}
          </div>
        )}
        {scoreLine}
      </>
    )
  }

  return (
    <div
      className={cn(
        'relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-6 transition-colors duration-300',
        tone === 'win'
          ? 'bg-gold text-coal'
          : tone === 'lose'
            ? 'bg-suit-red text-cream'
            : side === 'b'
              ? 'bg-felt text-cream'
              : soft
                ? 'bg-violet-800 text-cream'
                : 'bg-chip-blue text-cream'
      )}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
    >
      <div
        className={cn(
          'flex w-full min-w-0 max-w-md flex-col items-center text-center',
          phase === 'ready' || phase === 'result' ? 'gap-2' : 'gap-3',
          rotated && 'rotate-180'
        )}
      >
        {body}
        {keyHint && (
          <p className="rounded-md border-2 border-current px-2 py-0.5 text-sm font-semibold">
            {text('arena.keyHint', { key: keyHint })}
          </p>
        )}
      </div>
    </div>
  )
}
