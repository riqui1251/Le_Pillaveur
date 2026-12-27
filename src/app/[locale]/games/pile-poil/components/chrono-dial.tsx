"use client"

import { useEffect, useState, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'
import {
  PILE_POIL_REVEAL_MS,
  digitsVisible,
  ringProgress,
  type PilePoilLevel,
} from '@/lib/pile-poil/engine'

export type ChronoDialView =
  | { kind: 'idle' }
  | { kind: 'running'; startedAt: number }
  | { kind: 'result'; elapsedMs: number; deltaMs: number; bullseye: boolean }

type ChronoDialProps = {
  view: ChronoDialView
  targetMs: number
  level: PilePoilLevel
  /** Secondes au centième, sans unité (« 10,03 »), selon la langue. */
  formatSeconds: (ms: number) => string
  /** Écart signé au centième (« +0,03 », « −0,59 »). */
  formatDelta: (ms: number) => string
}

const RADIUS = 42
/** Largeur de la piste, entre ses deux cernes d'encre. */
const TRACK = 11
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const arc = (part: number) => `${Math.max(0, Math.min(part, 1)) * CIRCUMFERENCE} ${CIRCUMFERENCE}`

/**
 * Le cadran du chrono : piste jaune (la cible = un tour complet), chiffres au
 * centre. Pendant la mesure, il ne sert qu'à l'œil : le temps vient des
 * horodatages des appuis, jamais de ce qui est affiché. Il ne bouge que
 * jusqu'à 3 s (chiffres en Normal, anneau dans les deux niveaux), puis se
 * fige — après, aucun indice.
 */
export function ChronoDial({ view, targetMs, level, formatSeconds, formatDelta }: ChronoDialProps) {
  const t = useTranslations('games.pile-poil.dial')
  const startedAt = view.kind === 'running' ? view.startedAt : null
  const [shownMs, setShownMs] = useState(0)

  useEffect(() => {
    if (startedAt === null) return
    let frame = 0
    const tick = () => {
      const elapsed = Math.max(0, performance.now() - startedAt)
      setShownMs(Math.min(elapsed, PILE_POIL_REVEAL_MS))
      // Au-delà de 3 s, plus rien ne change à l'écran : la boucle s'arrête.
      if (elapsed < PILE_POIL_REVEAL_MS) frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [startedAt])

  const unit = t('unit')
  // Espace insécable : l'unité ne part jamais seule à la ligne.
  const target = `${formatSeconds(targetMs)}\u00a0${unit}`

  let progress = 0
  let overshoot = 0
  if (view.kind === 'running') progress = ringProgress(shownMs, targetMs)
  if (view.kind === 'result' && targetMs > 0) {
    progress = Math.min(view.elapsedMs / targetMs, 1)
    // Un pile poil un poil en retard ne doit pas montrer de dépassement rouge.
    overshoot = view.bullseye ? 0 : Math.max(0, view.elapsedMs - targetMs) / targetMs
  }

  const hint = level === 'normal' ? t('hint.normal') : t('hint.pro')
  const bullseye = view.kind === 'result' && view.bullseye

  return (
    <div className="flex flex-col items-center gap-2">
      {/* Sur un petit écran, le cadran rétrécit : il reste entier au-dessus du bouton. */}
      <div
        className="relative aspect-square w-[var(--dial)]"
        style={{ '--dial': 'clamp(12.5rem, 100vh - 27rem, min(19rem, 80vw))' } as CSSProperties}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true" className="h-full w-full">
          <circle
            cx="50"
            cy="50"
            r={RADIUS - TRACK / 2}
            className={bullseye ? 'fill-gold' : 'fill-sheet'}
          />
          <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth={TRACK} className="stroke-carton" />
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            strokeWidth={TRACK}
            transform="rotate(-90 50 50)"
            className={cn(
              'stroke-gold',
              view.kind === 'result' && 'motion-safe:transition-[stroke-dasharray] motion-safe:duration-700 motion-safe:ease-out'
            )}
            style={{ strokeDasharray: arc(progress) }}
          />
          {overshoot > 0 && (
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              strokeWidth={TRACK}
              transform="rotate(-90 50 50)"
              className="stroke-suit-red"
              style={{ strokeDasharray: arc(overshoot) }}
            />
          )}
          <circle cx="50" cy="50" r={RADIUS + TRACK / 2} fill="none" strokeWidth="1" className="stroke-coal" />
          <circle cx="50" cy="50" r={RADIUS - TRACK / 2} fill="none" strokeWidth="1" className="stroke-coal" />
          {/* La cible : le haut du cadran, où la piste boucle son tour. */}
          <line x1="50" y1="1" x2="50" y2="15" strokeWidth="2.4" strokeLinecap="round" className="stroke-coal" />
        </svg>

        <div
          className={cn(
            'absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-[13%] text-center',
            bullseye && 'text-coal'
          )}
        >
          {view.kind === 'idle' ? (
            <>
              <span className="text-[15px] font-bold text-pop">{t('target')}</span>
              <span className="whitespace-nowrap font-poster text-[length:calc(var(--dial)*0.276)] leading-[0.8] tabular-nums">
                {formatSeconds(targetMs)}
                <small className="ml-1 text-[length:calc(var(--dial)*0.1)]">{unit}</small>
              </span>
              <span className="mt-1 max-w-[calc(var(--dial)*0.52)] text-balance text-[length:min(15px,calc(var(--dial)*0.068))] font-semibold leading-tight">{hint}</span>
            </>
          ) : view.kind === 'running' ? (
            <>
              <span className="text-[15px] font-bold text-pop">{t('targetSmall', { target })}</span>
              <span role="timer" className="whitespace-nowrap font-poster text-[length:calc(var(--dial)*0.276)] leading-[0.8] tabular-nums">
                {digitsVisible(level, shownMs) ? formatSeconds(shownMs) : t('hidden')}
                <small className="ml-1 text-[length:calc(var(--dial)*0.1)]">{unit}</small>
              </span>
              <span className="mt-1 max-w-[calc(var(--dial)*0.52)] text-balance text-[length:min(15px,calc(var(--dial)*0.068))] font-semibold leading-tight">{hint}</span>
            </>
          ) : (
            <>
              <span className={cn('text-[15px] font-bold', !bullseye && 'text-pop')}>{t('targetSmall', { target })}</span>
              <span className="whitespace-nowrap font-poster text-[length:calc(var(--dial)*0.276)] leading-[0.8] tabular-nums">
                {formatSeconds(view.elapsedMs)}
                <small className="ml-1 text-[length:calc(var(--dial)*0.1)]">{unit}</small>
              </span>
              <span
                className={cn(
                  'font-poster text-[length:calc(var(--dial)*0.1)] leading-none tabular-nums',
                  !view.bullseye && Math.abs(view.deltaMs) >= 1_000 && 'text-red-300'
                )}
              >
                {formatDelta(view.deltaMs)}
              </span>
            </>
          )}
        </div>
      </div>

      {view.kind === 'result' && (
        <p
          className={cn(
            'text-center font-poster leading-[0.95]',
            view.bullseye
              ? 'rounded-2xl border-2 border-coal bg-emerald-600 px-6 py-2 text-[44px] text-cream motion-safe:animate-pulse'
              : 'text-[52px] text-red-300'
          )}
        >
          {view.bullseye ? t('exact') : view.deltaMs < 0 ? t('early') : t('late')}
        </p>
      )}
    </div>
  )
}
