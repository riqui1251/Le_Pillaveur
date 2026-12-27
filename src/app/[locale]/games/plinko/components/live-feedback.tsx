'use client'

import { memo, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { motion } from 'framer-motion'
import { CirclePlus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SPECIAL_PIN_COLORS, type SpecialPinType } from '@/lib/plinko-pins'
import { JACKPOT_VALUE, type BallColor } from '../plinko-scoring'
import {
  ballsInCategory,
  modifierSummary,
  type LiveBall,
  type LiveBalls,
  type LivePinHit,
  type ModifierToken,
} from '../plinko-live'

export interface PinBubble {
  key: number
  x: number
  y: number
  hit: LivePinHit
  category: BallColor
}

const MOBILE_CHIPS = 2
const WIDE_CHIPS = 5
const DISPLAY_CAP = 999

function useLiveText() {
  const t = useTranslations('games.plinko')
  const pinLabel = (type: LivePinHit['type']) => t(`pinLabels.${type}`)
  const categoryLabel = (category: BallColor) => (category === 'red' ? t('game.drinks') : t('game.gives'))
  const hitLabel = (hit: LivePinHit): string => {
    const details: string[] = []
    if (hit.type === 'mystery') details.push(hit.resolved ? pinLabel(hit.resolved) : t('game.live.nothing'))
    else if (hit.inert) details.push(t('game.live.nothing'))
    if (hit.doubled) details.push(t('game.live.doubled'))
    return details.length > 0 ? `${pinLabel(hit.type)} (${details.join(', ')})` : pinLabel(hit.type)
  }
  const formatModifier = (token: ModifierToken): string => {
    switch (token.kind) {
      case 'cancelled': return t('game.live.cancelled')
      case 'jackpot': return t('game.live.jackpot', { value: token.value })
      case 'multiplier': return `×${token.factor}`
      case 'add': return `+${token.n}`
      case 'subtract': return `−${token.n}`
      case 'swapped': return t('game.live.swapped')
    }
  }
  return { t, categoryLabel, hitLabel, formatModifier }
}

const PIN_DOT_SIZE = {
  sm: 'h-5 w-5 border text-sm',
  md: 'h-6 w-6 border-2 text-sm',
} as const

/** Pastille d'un pion spécial hors plateau (bande d'effets, bulles, légende, récapitulatif) : couleur de sa famille, glyphe ≥ 12 px. */
export function PinDot({ type, size = 'sm', className }: { type: SpecialPinType; size?: keyof typeof PIN_DOT_SIZE; className?: string }) {
  const c = SPECIAL_PIN_COLORS[type]
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-full leading-none', PIN_DOT_SIZE[size], c.border, c.bg, className)}>
      {c.glyph}
    </span>
  )
}

function LivePinChip({ hit, label, reduceMotion, className }: { hit: LivePinHit; label: string; reduceMotion: boolean; className: string }) {
  const nothing = (hit.type === 'mystery' && !hit.resolved) || hit.inert
  return (
    <motion.span
      role="img"
      aria-label={label}
      title={label}
      initial={reduceMotion ? false : { opacity: 0, scale: 0.4 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 24 }}
      className={cn('shrink-0 items-center gap-0.5', className)}
    >
      <PinDot type={hit.type} />
      {(hit.type === 'mystery' || hit.inert) && (
        <>
          <span aria-hidden className="text-sm font-bold leading-none text-ink/80">→</span>
          {nothing
            ? <span aria-hidden className="text-sm font-bold leading-none text-ink/80">∅</span>
            : hit.resolved && <PinDot type={hit.resolved} />}
        </>
      )}
      {/* En ligne et non en exposant : la bande de hauteur fixe rognerait un badge débordant. */}
      {hit.doubled && (
        <span aria-hidden className="rounded-full bg-gold px-1 font-poster text-[16px] leading-none text-coal">×2</span>
      )}
    </motion.span>
  )
}

function LiveSegment({ ball, first, isCumulativeMode, reduceMotion }: { ball: LiveBall; first: boolean; isCumulativeMode: boolean; reduceMotion: boolean }) {
  const { t, hitLabel, formatModifier } = useLiveText()
  const summary = modifierSummary(ball.effects, isCumulativeMode, ball.isMain, JACKPOT_VALUE).map(formatModifier)
  if (!ball.isMain && ball.landed && ball.finalSips !== null) summary.push(`= ${ball.finalSips}`)
  const start = Math.max(0, ball.hits.length - WIDE_CHIPS)
  const hiddenWide = start
  const hiddenMobile = Math.max(0, ball.hits.length - MOBILE_CHIPS)
  return (
    <span className={cn('flex shrink-0 items-center gap-1', !first && 'border-l-2 border-dashed border-line/40 pl-1.5')}>
      {!ball.isMain && (
        <span role="img" aria-label={t('game.live.extraBall')} className="flex shrink-0">
          <CirclePlus aria-hidden className="h-3.5 w-3.5 text-ink/90" />
        </span>
      )}
      {hiddenMobile > 0 && (
        <span className={cn('text-sm font-bold leading-none text-ink/80 sm:hidden')}>+{hiddenMobile}</span>
      )}
      {hiddenWide > 0 && (
        <span className="hidden text-sm font-bold leading-none text-ink/80 sm:inline">+{hiddenWide}</span>
      )}
      {ball.hits.slice(start).map((hit, i) => (
        <LivePinChip
          key={start + i}
          hit={hit}
          label={hitLabel(hit)}
          reduceMotion={reduceMotion}
          className={start + i < hiddenMobile ? 'hidden sm:inline-flex' : 'inline-flex'}
        />
      ))}
      {summary.length > 0 && (
        <span className={cn('whitespace-nowrap font-poster text-[18px] tabular-nums leading-none', ball.category === 'red' ? 'text-red-300' : 'text-emerald-300')}>
          {summary.join(', ')}
        </span>
      )}
    </span>
  )
}

/**
 * Bande de hauteur fixe (« Boit » | « Donne ») posée en haut du plateau, sous les balles (z-20).
 * Bas de bande à 30 px (mobile) / 28 px (sm) : au-dessus de la 1re rangée de pions, même plateau à 360 px
 * (pion spécial de 24 px : mobile 6 rangées → haut du pion à 39 px ; sm 8 rangées → 28 px). Masquée au repos.
 */
export const LiveEffectsBar = memo(function LiveEffectsBar({ live, idle, isCumulativeMode, reduceMotion }: {
  live: LiveBalls
  idle: boolean
  isCumulativeMode: boolean
  reduceMotion: boolean
}) {
  const { t, categoryLabel } = useLiveText()
  return (
    <div
      role="group"
      aria-label={t('game.live.effectsLabel')}
      aria-hidden={idle || undefined}
      className={cn(
        'pointer-events-none absolute inset-x-1 top-1 z-10 grid h-[26px] grid-cols-2 rounded-lg border-2 border-line bg-sheet transition-opacity duration-300 sm:h-6',
        idle && 'opacity-0',
      )}
    >
      {(['red', 'green'] as const).map((category) => {
        const segments = ballsInCategory(live, category).filter((b) => !b.isMain || b.hits.length > 0)
        return (
          <div key={category} className={cn('flex min-w-0 items-center gap-1.5 overflow-hidden px-1.5', category === 'green' && 'border-l-2 border-line')}>
            <span className={cn('flex shrink-0 items-center gap-1 font-poster text-[18px] leading-none', category === 'red' ? 'text-red-300' : 'text-emerald-300')}>
              <span aria-hidden className={cn('h-2 w-2 rounded-full', category === 'red' ? 'bg-suit-red' : 'bg-emerald-700')} />
              {categoryLabel(category)}
            </span>
            <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-hidden">
              {segments.length === 0
                ? <span className="truncate text-sm font-medium text-ink/75">{t('game.live.none')}</span>
                : segments.map((ball, i) => (
                  <LiveSegment key={ball.id} ball={ball} first={i === 0} isCumulativeMode={isCumulativeMode} reduceMotion={reduceMotion} />
                ))}
            </div>
          </div>
        )
      })}
    </div>
  )
})

/**
 * Contenu d'une case du bas pendant un tour : valeur finale de chaque balle principale si elle
 * tombait là (rouge en haut, vert en bas), tenu dans la hauteur de la case (h-11 / sm:h-14).
 * `redBallValue` / `greenBallValue` : entrée `slot` de previewSlotValues pour la balle principale de cet id.
 */
export const LiveSlotValues = memo(function LiveSlotValues({ live, slot, base, redBallValue, greenBallValue }: {
  live: LiveBalls
  slot: number
  base: number
  redBallValue: number
  greenBallValue: number
}) {
  const { t, categoryLabel } = useLiveText()
  const entries = [live.red, live.green]
    .sort((a, b) => (a.category === b.category ? 0 : a.category === 'red' ? -1 : 1))
    .map((ball) => {
      const faded = ball.landed && ball.slot !== slot
      const atLanding = ball.landed && !faded
      const projected = ball.id === 'red' ? redBallValue : greenBallValue
      const value = atLanding ? (ball.finalSips ?? projected) : projected
      const differs = atLanding ? value !== (ball.landedBase ?? base) : value !== base
      return { ball, faded, atLanding, value, differs }
    })
  const values = entries
    .filter((e) => !e.faded)
    .map((e) => `${categoryLabel(e.ball.category)} ${e.value}`)
    .join(', ')
  return (
    <>
      <span className="sr-only">{t('game.live.slotLabel', { n: slot + 1, values })}</span>
      {entries.map(({ ball, faded, atLanding, value, differs }) => (
        <span
          key={ball.id}
          aria-hidden
          className={cn(
            'flex h-5 w-full max-w-[32px] items-center justify-center rounded-md border-2 px-px font-poster text-[19px] leading-none tabular-nums text-cream transition-opacity duration-300 sm:h-6 sm:max-w-[44px] sm:text-[22px]',
            ball.category === 'red' ? 'bg-suit-red' : 'bg-emerald-700',
            // Pointillé : la balle a changé de camp. Filet or : sa valeur diffère de celle de la case.
            ball.category !== ball.id ? 'border-dashed' : 'border-solid',
            differs ? 'border-gold' : 'border-coal',
            faded && 'opacity-0',
            atLanding && 'outline outline-2 outline-coal',
          )}
        >
          {value > DISPLAY_CAP ? `${DISPLAY_CAP}+` : value}
        </span>
      ))}
    </>
  )
})

function bubblePosition(x: number, y: number): CSSProperties {
  const ty = y < 12 ? '14px' : 'calc(-100% - 14px)'
  if (x < 25) return { left: `${Math.max(2, x)}%`, top: `${y}%`, transform: `translate(-12px, ${ty})` }
  if (x > 75) return { right: `${Math.max(2, 100 - x)}%`, top: `${y}%`, transform: `translate(12px, ${ty})` }
  return { left: `${x}%`, top: `${y}%`, transform: `translate(-50%, ${ty})` }
}

/** Bulles éphémères au-dessus des pions touchés par une balle principale ; à rendre dans le plateau. */
export const PinBubbleLayer = memo(function PinBubbleLayer({ bubbles, reduceMotion }: { bubbles: PinBubble[]; reduceMotion: boolean }) {
  const { t } = useLiveText()
  return (
    <>
      {bubbles.map(({ key, x, y, hit, category }) => {
        const shown = hit.type === 'mystery' && hit.resolved ? hit.resolved : hit.type
        const nothing = (hit.type === 'mystery' && !hit.resolved) || hit.inert
        const short = nothing ? t('game.live.nothing') : t(`game.live.short.${shown}`)
        // « +1 », « −1 », « ×2 » : la pastille dit déjà le libellé court.
        const repeatsGlyph = !nothing && short === SPECIAL_PIN_COLORS[shown].text
        return (
          <div key={key} aria-hidden className="pointer-events-none absolute z-40 max-w-[45%]" style={bubblePosition(x, y)}>
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: y < 12 ? -6 : 6, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.18 }}
              className={cn(
                'flex max-w-full items-center gap-1 overflow-hidden whitespace-nowrap rounded-full border-2 border-coal py-0.5 pl-0.5 pr-2 font-poster text-[18px] leading-none text-cream',
                category === 'red' ? 'bg-suit-red' : 'bg-emerald-700',
              )}
            >
              <PinDot type={hit.type} />
              {hit.type === 'mystery' && hit.resolved && (
                <>
                  <span className="shrink-0">→</span>
                  <PinDot type={hit.resolved} />
                </>
              )}
              {!repeatsGlyph && <span className="min-w-0 truncate">{short}</span>}
              {hit.doubled && <span className="shrink-0 rounded-full bg-gold px-1 py-px text-coal">×2</span>}
            </motion.div>
          </div>
        )
      })}
    </>
  )
})
