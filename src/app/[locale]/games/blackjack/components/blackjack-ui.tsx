"use client"

import { useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { PlayingCard as PlayingCardFace, PlayingCardBack } from '@/components/ui/PlayingCard'
import { CasinoChip, CasinoChipStack, type CasinoChipSize } from '@/components/games/CasinoChip'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import type { GameSuit } from '@/lib/games'
import {
  BJ_STAKES,
  handTotal,
  isRedSuit,
  type BjCard,
  type BjHandResult,
  type BjOutcome,
  type BjViewCard,
} from '@/lib/blackjack/engine'
import { cn } from '@/lib/utils'

/**
 * Habillage commun du Black Jack, local, en ligne et TV : mêmes cartes crème,
 * mêmes jetons de mise, même verdict par main.
 */

const SUIT_TO_GAME_SUIT: Record<BjCard['suit'], GameSuit> = { '♠': 'spade', '♥': 'heart', '♦': 'diamond', '♣': 'club' }

/** `wide*` : la grande table (TV, ordinateur, téléphone couché), en rem pour grandir avec l'écran ; les autres au téléphone. */
export type BjCardSize = 'xs' | 'sm' | 'md' | 'lg' | 'wideSm' | 'wide'

const CARD: Record<BjCardSize, { box: string; rank: string; /** « 10 » : deux chiffres dans le bord que laisse la carte suivante. */ ten: string; suit: string }> = {
  xs: { box: 'h-11 w-8 rounded-md', rank: 'text-[21px]', ten: 'text-[15px]', suit: 'text-sm' },
  sm: { box: 'h-[50px] w-9 rounded-md', rank: 'text-[25px]', ten: 'text-[18px]', suit: 'text-[15px]' },
  md: { box: 'h-14 w-10 rounded-lg', rank: 'text-[28px]', ten: 'text-[21px]', suit: 'text-[17px]' },
  lg: { box: 'h-16 w-[46px] rounded-lg', rank: 'text-[32px]', ten: 'text-[25px]', suit: 'text-[20px]' },
  wideSm: { box: 'h-[4.5rem] w-[3.25rem] rounded-[0.5rem]', rank: 'text-[2.125rem]', ten: 'text-[1.75rem]', suit: 'text-[1.375rem]' },
  wide: { box: 'h-[6.5rem] w-[4.625rem] rounded-[0.75rem]', rank: 'text-[3.125rem]', ten: 'text-[2.5rem]', suit: 'text-[2rem]' },
}
/** Éventail : largeur d'une carte et bord laissé visible par la suivante, dans l'unité de la taille. */
const FAN: Record<BjCardSize, { card: number; edge: number; unit: 'px' | 'rem' }> = {
  xs: { card: 32, edge: 13, unit: 'px' },
  sm: { card: 36, edge: 17, unit: 'px' },
  md: { card: 40, edge: 19, unit: 'px' },
  lg: { card: 46, edge: 22, unit: 'px' },
  wideSm: { card: 3.25, edge: 1.625, unit: 'rem' },
  wide: { card: 4.625, edge: 2.25, unit: 'rem' },
}

export function BjCardFace({ card, size = 'md' }: { card: BjViewCard; size?: BjCardSize }) {
  const { box, rank, ten, suit } = CARD[size]
  if (!card) return <PlayingCardBack className={cn('shrink-0', box)} />
  const ink = isRedSuit(card.suit) ? 'text-suit-red' : 'text-coal'
  // Cartes en éventail : seul le bord gauche dépasse de la suivante, le rang
  // s'y lit donc en coin plutôt qu'au centre.
  return (
    <PlayingCardFace
      suit={SUIT_TO_GAME_SUIT[card.suit]}
      rank={card.rank}
      corners={false}
      className={cn(
        'flex shrink-0 flex-col items-start justify-start',
        FAN[size].unit === 'rem' ? 'pl-[0.3rem] pt-[0.25rem]' : 'pl-[3px] pt-0.5',
        box
      )}
    >
      <span className={cn('flex h-[1.05em] items-center font-poster', card.rank === '10' ? ten : rank, 'leading-[0.95]', ink)}>{card.rank}</span>
      <span className={cn(suit, 'leading-none', ink)}>{card.suit}</span>
    </PlayingCardFace>
  )
}

/**
 * Total lisible : « 7/17 » tant qu'un as compte encore 11 et que la main se
 * joue, sinon le total seul (une main finie vaut son meilleur total).
 */
export function bjTotalLabel(cards: readonly BjViewCard[], final = false): string {
  const visible = cards.filter((c): c is BjCard => c !== null)
  if (visible.length === 0) return ''
  const { total, soft } = handTotal(visible)
  return soft && total < 21 && !final ? `${total - 10}/${total}` : String(total)
}

/** Une main en éventail ; chaque nouvelle carte glisse depuis le sabot. */
export function BjCardsRow({
  cards,
  size = 'md',
  fit,
  className,
}: {
  cards: readonly BjViewCard[]
  size?: BjCardSize
  /** Largeur à tenir, dans l'unité de la taille : une main de quatre cartes et plus se resserre. */
  fit?: number
  className?: string
}) {
  const reduced = useReducedMotion()
  const fan = FAN[size]
  const edge = fit && cards.length > 1 ? Math.min(fan.edge, Math.max(fan.card * 0.2, (fit - fan.card) / (cards.length - 1))) : fan.edge
  return (
    <div className={cn('flex items-center', className)} style={{ perspective: 800 }}>
      {cards.map((card, i) => (
        <motion.div
          key={`${i}-${card ? card.rank + card.suit : 'back'}`}
          initial={reduced ? false : { y: -24, opacity: 0, rotateY: card ? 90 : 0 }}
          animate={{ y: 0, opacity: 1, rotateY: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          style={{ zIndex: i, marginLeft: i > 0 ? `${edge - fan.card}${fan.unit}` : undefined }}
        >
          <BjCardFace card={card} size={size} />
        </motion.div>
      ))}
    </div>
  )
}

/** Pastille de total, jaune : la seule info qu'on cherche d'un coup d'œil. */
export function BjTotalChip({
  cards,
  final = false,
  className,
}: {
  cards: readonly BjViewCard[]
  final?: boolean
  className?: string
}) {
  const label = bjTotalLabel(cards, final)
  if (!label) return null
  const over = handTotal(cards.filter((c): c is BjCard => c !== null)).total > 21
  return (
    <span
      className={cn(
        'inline-flex min-w-[2.5rem] items-center justify-center rounded-full border-2 border-coal px-2 font-poster text-[19px] leading-tight',
        over ? 'bg-suit-red text-cream' : 'bg-gold text-coal',
        className
      )}
    >
      {label}
    </span>
  )
}

/**
 * Unités du jeu selon l'ambiance : gorgées (bues, distribuées) ou, en mode
 * Sans alcool, points (perdus, gagnés). Le moteur ne compte que des mises ;
 * seul l'habillage change.
 */
export function useBjUnits() {
  const t = useTranslations('games.blackjack')
  const tCommon = useTranslations('common')
  const soft = useAmbianceMode().mode === 'soft'
  return {
    soft,
    amount: (count: number) => (soft ? t('soft.points', { count }) : tCommon('sipsCount', { count })),
    lose: (count: number) => (soft ? t('soft.lose', { count }) : t('drink', { count })),
    win: (count: number) => (soft ? t('soft.win', { count }) : t('give', { count })),
  }
}

/** Mise posée sur la case : un jeton de la valeur misée, deux s'il a doublé. */
export function BjStakeChip({
  count,
  doubled = false,
  size = 'sm',
  rem,
}: {
  count: number
  doubled?: boolean
  size?: CasinoChipSize
  rem?: number
}) {
  return <CasinoChipStack value={count} count={doubled ? 2 : 1} size={size} rem={rem} />
}

const OUTCOME_STYLE: Record<BjOutcome, string> = {
  blackjack: 'bg-gold text-coal',
  win: 'bg-emerald-700 text-cream',
  push: 'bg-paper text-ink',
  lose: 'bg-suit-red text-cream',
  bust: 'bg-suit-red text-cream',
}

/** Verdict d'une main : l'issue et ce qu'elle coûte ou rapporte. */
export function BjOutcomeBadge({ result, className }: { result: BjHandResult; className?: string }) {
  const t = useTranslations('games.blackjack')
  const units = useBjUnits()
  const detail = result.drink > 0 ? units.lose(result.drink) : result.give > 0 ? units.win(result.give) : null
  return (
    <span
      className={cn(
        'inline-flex flex-wrap items-center gap-x-1.5 rounded-full border-2 border-line px-2.5 py-0.5 text-[15px] font-bold',
        OUTCOME_STYLE[result.outcome],
        className
      )}
    >
      {t(`outcome.${result.outcome}`)}
      {detail && <span className="font-semibold">{detail}</span>}
    </span>
  )
}

/** Choix de la mise : trois jetons de casino, 1 à 3 gorgées (ou points). */
export function BjStakePicker({
  onPick,
  disabled,
  pendingStake,
  label,
  chipsOnly = false,
}: {
  onPick: (stake: number) => void
  disabled?: boolean
  pendingStake?: number | null
  label: string
  /** Colonne étroite (paysage) : les jetons seuls, la mise en aria-label. */
  chipsOnly?: boolean
}) {
  const units = useBjUnits()
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
      {BJ_STAKES.map((stake) => (
        <button
          key={stake}
          type="button"
          disabled={disabled}
          onClick={() => onPick(stake)}
          aria-busy={pendingStake === stake || undefined}
          aria-label={chipsOnly ? units.amount(stake) : undefined}
          className={cn(
            'group relative flex flex-col items-center justify-center gap-1.5 rounded-2xl border-[2.5px] border-line bg-paper px-1 py-2 text-ink transition-transform enabled:hover:bg-gold/40 motion-safe:active:scale-95 disabled:opacity-40',
            chipsOnly ? 'min-h-[52px]' : 'min-h-[76px]',
            pendingStake === stake && 'disabled:opacity-100'
          )}
        >
          <CasinoChip
            value={stake}
            size={chipsOnly ? 'md' : 'lg'}
            className="transition-transform motion-safe:group-enabled:group-hover:-translate-y-0.5"
          />
          {!chipsOnly && <span className="text-[15px] font-bold leading-none">{units.amount(stake)}</span>}
          {pendingStake === stake && <Loader2 aria-hidden className="absolute right-1.5 top-1.5 h-4 w-4 motion-safe:animate-spin" />}
        </button>
      ))}
    </div>
  )
}
