"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import type { BjHand, BjHandResult, BjViewCard } from '@/lib/blackjack/engine'
import type { PawnLook } from '@/lib/pawns/look'
import { cn } from '@/lib/utils'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { TvPawn } from '@/components/tv/TvPawn'
import { tvColor } from '@/components/tv/tv-shared'
import { tvFit } from '@/components/tv/tv-fit'
import { BjCardsRow, BjOutcomeBadge, BjStakeChip, BjTotalChip, type BjCardSize } from './blackjack-ui'

/**
 * La table du Black Jack : demi-lune de feutre au rebord jaune cerné d'encre,
 * mentions imprimées (« paie 3 pour 2 », règle de la banque), croupier en
 * haut et places des joueurs le long du rebord, chacune posée par son bas.
 * Partagée par le jeu local, la table en ligne et l'écran TV.
 *
 * Deux dessins : le téléphone (une main et sa plaque par place) et la grande
 * table (une case de mise en plus), chacun dans un repère fixe.
 */

export type BjTableSeat = {
  id: string
  name: string
  /** Pion du joueur, debout au bord de la table devant son nom ; l'anneau prend la couleur de la place. */
  pawn?: { look: PawnLook; initial?: string }
  stake: number | null
  hands: readonly BjHand[]
  results: readonly BjHandResult[]
  /** Index de la main au tour, si c'est à cette place. */
  activeHand: number | null
  isMe?: boolean
  away?: boolean
}

/**
 * `phone` : téléphone en portrait ; `wide` : téléphone en paysage, dessinée en
 * grand puis réduite à l'échelle (BjLandscapeShell) ; `tv` : grand écran.
 */
export type BjTableVariant = 'phone' | 'wide' | 'tv'
type WideVariant = Exclude<BjTableVariant, 'phone'>

/**
 * Table du téléphone, dessinée sur 360 de large puis mise à l'échelle de
 * l'écran. `tall` : la hauteur ne manque pas, cartes et mentions grandissent ;
 * sinon la table tient au-dessus des boutons d'un petit téléphone.
 */
const PHONE_W = 360
const PHONE = {
  short: { h: 315, print: 'text-[22px]', rule: 'text-[13px]', printBottom: 176 },
  tall: { h: 420, print: 'text-[29px]', rule: 'text-[15px]', printBottom: 246 },
}
/** Places du téléphone, de la droite vers le bas : écart au centre et bas de la place (part de la hauteur). La gauche est en miroir. */
const PHONE_SEATS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0.93]],
  2: [[84, 0.82]],
  3: [[112, 0.62], [0, 0.93]],
  4: [[112, 0.6], [54, 0.91]],
  5: [[122, 0.42], [100, 0.74], [0, 0.945]],
  6: [[122, 0.36], [116, 0.64], [52, 0.915]],
  7: [[122, 0.31], [118, 0.56], [84, 0.8], [0, 0.95]],
}

function phoneSpots(n: number, h: number): { x: number; y: number }[] {
  const half = PHONE_SEATS[Math.min(7, Math.max(1, n))]
  return Array.from({ length: n }, (_, i) => {
    const mirrored = i >= half.length
    const [dx, y] = half[mirrored ? n - 1 - i : i] ?? [0, 0.93]
    return { x: PHONE_W / 2 + (mirrored ? -dx : dx), y: y * h }
  })
}

/**
 * Grande table, dans un repère où 16 unités font 1 rem. `reach` : écart au
 * centre des places du bout ; les autres se répartissent à pas égaux.
 */
const WIDE: Record<WideVariant, { w: number; h: number; reach: number }> = {
  wide: { w: 1000, h: 560, reach: 400 },
  tv: { w: 1232, h: 540, reach: 492 },
}
/** Part de `reach` occupée selon le nombre de joueurs : à deux, on ne s'assied pas aux deux bouts. */
const WIDE_REACH = [0, 0, 0.42, 0.66, 0.85, 0.95, 1, 1]
/** Impression de la grande table : deux arcs de même centre, la règle de la banque dans son bandeau. */
const WIDE_PRINT = { cy: -110, rx: 520, ry: 360, pays: { size: 42, lift: 35 }, rule: { size: 22 } }

/** Places de la grande table, de droite à gauche : le bas de chaque place suit le rebord. */
function wideSeats(n: number, variant: WideVariant): { spots: { x: number; y: number }[]; step: number } {
  const { w, h, reach } = WIDE[variant]
  const far = reach * (WIDE_REACH[n] ?? 1)
  const top = h * 0.42
  const spots = Array.from({ length: n }, (_, i) => {
    const dx = n > 1 ? far * (1 - (2 * i) / (n - 1)) : 0
    return { x: w / 2 + dx, y: top + (h - 32 - top) * Math.sqrt(1 - (dx / (reach * 1.05)) ** 2) }
  })
  return { spots, step: n > 1 ? (2 * far) / (n - 1) : w }
}

function resultLabel(results: readonly BjHandResult[]): { text: string; tone: 'good' | 'bad' | 'even' } | null {
  if (results.length === 0) return null
  const give = results.reduce((s, r) => s + r.give, 0)
  const drink = results.reduce((s, r) => s + r.drink, 0)
  if (give > drink) return { text: `+${give - drink}`, tone: 'good' }
  if (drink > give) return { text: `−${drink - give}`, tone: 'bad' }
  return { text: '=', tone: 'even' }
}

const resultTone = (blackjack: boolean, tone: 'good' | 'bad' | 'even') =>
  blackjack
    ? 'bg-gold text-coal'
    : tone === 'good'
      ? 'bg-emerald-700 text-cream'
      : tone === 'bad'
        ? 'bg-suit-red text-cream'
        : 'bg-carton text-coal'

/** Une place au téléphone : la main, sa mise en jeton sur le coin, la plaque du nom dessous. */
function PhoneSeat({
  seat,
  ringColor,
  showResults,
  cardSize,
  crowded,
}: {
  seat: BjTableSeat
  /** Couleur de la place (palette TV, rang à la table) : anneau du pion. */
  ringColor: string
  showResults: boolean
  cardSize: BjCardSize
  crowded: boolean
}) {
  const t = useTranslations('games.blackjack')
  const reduced = useReducedMotion()
  const active = seat.activeHand !== null
  const result = showResults ? resultLabel(seat.results) : null
  const blackjack = showResults && seat.results.some((r) => r.outcome === 'blackjack')
  const several = seat.hands.length > 1
  return (
    <div className={cn('flex w-max flex-col items-center gap-1', seat.away && 'opacity-50')}>
      <div className="relative">
        {seat.hands.length === 0 ? (
          <div className={cn('rounded-lg border-2 border-dashed', crowded ? 'h-[50px] w-9' : 'h-14 w-10', active ? 'border-gold' : 'border-cream/50')} />
        ) : (
          <div className={cn('items-end justify-center gap-x-2 gap-y-2.5', seat.hands.length > 2 ? 'grid grid-cols-2 justify-items-center' : 'flex')}>
            {seat.hands.map((hand, i) => (
              <div
                key={i}
                className={cn('relative rounded-lg', seat.activeHand === i && 'outline outline-[3px] outline-offset-2 outline-gold')}
              >
                <BjCardsRow cards={hand.cards} size={several ? 'xs' : cardSize} fit={several ? 46 : crowded ? 72 : 92} />
                <BjTotalChip
                  cards={hand.cards}
                  final={hand.stood}
                  className={cn(
                    'absolute z-20 min-w-[1.625rem] whitespace-nowrap px-1 text-[17px] leading-[1.2]',
                    // Un total souple (« 8/18 ») s'allonge vers le dehors : l'indice de la dernière carte reste lisible.
                    several ? '-right-2.5' : 'left-[calc(100%-1rem)]',
                    crowded ? '-top-1.5' : '-top-2.5'
                  )}
                />
              </div>
            ))}
          </div>
        )}
        {result ? (
          <span
            className={cn(
              'absolute -bottom-1.5 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-coal px-1.5 font-poster text-[18px] leading-[1.15]',
              resultTone(blackjack, result.tone)
            )}
          >
            {blackjack ? `BJ ${result.text}` : result.text}
          </span>
        ) : (
          seat.stake !== null && (
            <motion.span
              key={`${seat.stake}-${seat.hands.some((h) => h.doubled)}`}
              initial={reduced ? false : { y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.25 }}
              // Sans cartes, le jeton attend au milieu de sa case ; puis sur le coin libre de la main.
              className={cn('absolute z-20 flex', seat.hands.length === 0 ? 'inset-0 items-center justify-center' : '-bottom-1.5 -right-3')}
            >
              <BjStakeChip count={seat.stake} doubled={!several && Boolean(seat.hands[0]?.doubled)} size={crowded ? 'xs' : 'sm'} />
            </motion.span>
          )
        )}
      </div>

      <div
        className={cn(
          'flex items-center gap-1 rounded-full font-bold',
          crowded ? 'h-6 px-2 text-sm' : 'h-7 pl-2 pr-2.5 text-[15px]',
          active ? 'bg-gold text-coal' : cn('bg-felt-deep', seat.isMe && 'text-pop')
        )}
      >
        {seat.pawn && (
          // Marge négative : le pion dépasse au-dessus de la plaque sans la faire grandir.
          <span aria-hidden className="-mt-1.5 flex shrink-0 self-end">
            <PlayerPawn look={seat.pawn.look} height={crowded ? 22 : 27} ringColor={ringColor} active={active} initial={seat.pawn.initial} />
          </span>
        )}
        <span className={cn('truncate', crowded ? 'max-w-[3.75rem]' : 'max-w-[4.75rem]')}>{seat.isMe ? t('table.me') : seat.name}</span>
      </div>
    </div>
  )
}

/** Une place de la grande table : tout en rem, posée par son bas sur le rebord. */
function WideSeat({
  seat,
  ringColor,
  showResults,
  roomRem,
  nameRem,
}: {
  seat: BjTableSeat
  ringColor: string
  showResults: boolean
  /** Largeur libre jusqu'à la place voisine. */
  roomRem: number
  nameRem: number
}) {
  const t = useTranslations('games.blackjack')
  const reduced = useReducedMotion()
  const active = seat.activeHand !== null
  const result = showResults ? resultLabel(seat.results) : null
  const blackjack = showResults && seat.results.some((r) => r.outcome === 'blackjack')
  const several = seat.hands.length > 1
  return (
    <div className={cn('flex w-max flex-col items-center gap-[0.375rem]', seat.away && 'opacity-50')}>
      <div
        className={cn(
          'items-end justify-center gap-x-[0.875rem] gap-y-[0.75rem]',
          seat.hands.length > 2 ? 'grid grid-cols-2 justify-items-center' : 'flex'
        )}
      >
        {seat.hands.map((hand, i) => (
          <div
            key={i}
            className={cn(
              'relative rounded-[0.75rem]',
              seat.activeHand === i && 'outline outline-[0.25rem] outline-offset-[0.1875rem] outline-gold'
            )}
          >
            <BjCardsRow
              cards={hand.cards}
              size={several ? 'wideSm' : 'wide'}
              fit={several ? Math.max(5.5, roomRem * 0.6) : Math.max(7.5, roomRem)}
            />
            <BjTotalChip
              cards={hand.cards}
              final={hand.stood}
              className="absolute -right-[0.75rem] -top-[0.75rem] min-w-[2.25rem] border-[0.125rem] px-[0.375rem] text-[1.75rem] leading-[1.1]"
            />
          </div>
        ))}
      </div>

      <div
        className={cn(
          'relative flex h-[3.25rem] w-[3.25rem] items-center justify-center rounded-[0.625rem] border-[0.125rem] border-dashed',
          active ? 'border-gold' : 'border-cream/50'
        )}
      >
        {seat.stake !== null && (
          <motion.span
            key={`${seat.stake}-${seat.hands.some((h) => h.doubled)}`}
            initial={reduced ? false : { y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="flex"
          >
            <BjStakeChip count={seat.stake} doubled={seat.hands.length === 1 && seat.hands[0].doubled} rem={2.625} />
          </motion.span>
        )}
        {result && (
          <span
            className={cn(
              'absolute left-full top-1/2 ml-[0.5rem] -translate-y-1/2 whitespace-nowrap rounded-full border-[0.125rem] border-coal px-[0.625rem] font-poster text-[2rem] leading-[1.15]',
              resultTone(blackjack, result.tone)
            )}
          >
            {blackjack ? `BJ ${result.text}` : result.text}
          </span>
        )}
      </div>

      <div
        className={cn(
          'flex h-[2.25rem] items-center gap-[0.375rem] rounded-full pl-[0.625rem] pr-[0.875rem] font-poster leading-none',
          active ? 'bg-gold text-coal' : cn('bg-felt-deep', seat.isMe && 'text-pop')
        )}
      >
        {seat.pawn && (
          // Marge négative : le pion dépasse au-dessus de la plaque sans la faire grandir.
          <span aria-hidden className="-mt-[0.75rem] flex shrink-0 self-end pb-[0.125rem]">
            <TvPawn look={seat.pawn.look} height={2.5} ringColor={ringColor} active={active} initial={seat.pawn.initial} />
          </span>
        )}
        <span className="truncate py-[0.08em]" style={{ fontSize: `${nameRem}rem`, maxWidth: `${Math.max(4.5, roomRem - 2.25)}rem` }}>
          {seat.isMe ? t('table.me') : seat.name}
        </span>
      </div>
    </div>
  )
}

/** Mentions imprimées de la grande table : le paiement en lettre d'affiche, la règle de la banque dans son bandeau. */
function WidePrint({ w, h, pays, rule }: { w: number; h: number; pays: string; rule: string }) {
  const id = useId().replace(/:/g, '')
  const { cy, rx, ry } = WIDE_PRINT
  const point = (d: number, half: number) => {
    const a = Math.asin(half / (rx + d))
    return `${(w / 2 + (rx + d) * Math.sin(a)).toFixed(1)} ${(cy + (ry + d) * Math.cos(a)).toFixed(1)}`
  }
  const arc = (d: number, half: number) => `M ${point(d, -half)} A ${rx + d} ${ry + d} 0 0 0 ${point(d, half)}`
  // Demi-largeur du bandeau d'après la longueur du texte : la mention change de taille avec la langue.
  const half = Math.min(300, rule.length * WIDE_PRINT.rule.size * 0.25 + 26)
  return (
    <svg aria-hidden viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        <path id={`${id}-pays`} d={arc(-WIDE_PRINT.pays.lift, 440)} />
        <path id={`${id}-rule`} d={arc(0, 440)} />
      </defs>
      <text className="font-poster" fontSize={WIDE_PRINT.pays.size} fill="var(--cream)">
        <textPath href={`#${id}-pays`} startOffset="50%" textAnchor="middle">
          {pays}
        </textPath>
      </text>
      <path
        d={`${arc(9, half)} L ${point(-21, half)} A ${rx - 21} ${ry - 21} 0 0 1 ${point(-21, -half)} Z`}
        fill="none"
        stroke="rgb(var(--cream-rgb) / 0.5)"
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <text fontSize={WIDE_PRINT.rule.size} fill="var(--cream)" fontWeight={600}>
        <textPath href={`#${id}-rule`} startOffset="50%" textAnchor="middle">
          {rule}
        </textPath>
      </text>
    </svg>
  )
}

type TableProps = {
  dealer: readonly BjViewCard[]
  dealerBlackjack?: boolean
  seats: readonly BjTableSeat[]
  showResults: boolean
  className?: string
}

export function BjTable({ variant = 'phone', tall, ...props }: TableProps & { variant?: BjTableVariant; /** Téléphone haut : la table prend la place. */ tall?: boolean }) {
  return variant === 'phone' ? <PhoneTable {...props} tall={tall} /> : <WideTable {...props} variant={variant} />
}

function WideTable({ dealer, dealerBlackjack = false, seats, showResults, variant, className }: TableProps & { variant: WideVariant }) {
  const t = useTranslations('games.blackjack')
  const { w, h } = WIDE[variant]
  const { spots, step } = wideSeats(seats.length, variant)
  const roomRem = Math.min(15, step / 16 - 0.5)
  const nameRem = tvFit(seats.map((s) => (s.isMe ? t('table.me') : s.name)), Math.max(4.5, roomRem - 2.25), 1.75, 1.25)
  const dealerVisible = dealer.length >= 2 && dealer.every(Boolean)
  return (
    <div
      role="group"
      aria-label={t('tableLabel')}
      className={cn('on-felt relative isolate select-none', className)}
      style={{ width: `${w / 16}rem`, height: `${h / 16}rem` }}
    >
      <div
        aria-hidden
        className="absolute inset-0 border-[0.3125rem] border-coal bg-felt"
        style={{
          borderRadius: '1.875rem 1.875rem 50% 50% / 1.875rem 1.875rem 46% 46%',
          boxShadow: 'inset 0 0 0 0.875rem var(--gold), inset 0 0 0 1.0625rem var(--coal)',
        }}
      />
      <WidePrint w={w} h={h} pays={t('table.pays')} rule={t('table.rule')} />

      <div className="absolute left-1/2 top-[1.75rem] flex -translate-x-1/2 flex-col items-center gap-[0.375rem]">
        <div className="flex h-[2rem] items-center gap-[0.5rem]">
          <span className="text-[1.5rem] font-bold leading-none">{t('dealer')}</span>
          <BjTotalChip cards={dealer} final={dealerVisible} className="border-[0.125rem] text-[1.75rem] leading-[1.1]" />
        </div>
        {dealer.length > 0 ? (
          <BjCardsRow cards={dealer} size="wide" fit={15} />
        ) : (
          <div className="h-[6.5rem] w-[4.625rem] rounded-[0.75rem] border-[0.125rem] border-dashed border-cream/50" />
        )}
        {dealerBlackjack && (
          <span className="rounded-full border-[0.125rem] border-coal bg-suit-red px-[0.875rem] font-poster text-[2rem] leading-[1.15] text-cream">
            {t('dealerBlackjack')}
          </span>
        )}
      </div>

      {seats.map((seat, i) => (
        <div
          key={seat.id}
          className="absolute -translate-x-1/2 -translate-y-full"
          // Les places du haut passent devant : leur plaque descend vers la place voisine.
          style={{ left: `${(spots[i].x / w) * 100}%`, top: `${(spots[i].y / h) * 100}%`, zIndex: Math.round(h - spots[i].y) }}
        >
          <WideSeat seat={seat} ringColor={tvColor(i)} showResults={showResults} roomRem={roomRem} nameRem={nameRem} />
        </div>
      ))}
    </div>
  )
}

function PhoneTable({ dealer, dealerBlackjack = false, seats, showResults, tall = false, className }: TableProps & { tall?: boolean }) {
  const t = useTranslations('games.blackjack')
  const boxRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const update = () => setScale(box.clientWidth / PHONE_W || 1)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const { h, print, rule, printBottom } = PHONE[tall ? 'tall' : 'short']
  const crowded = seats.length > 4
  const cardSize: BjCardSize = tall ? (crowded ? 'md' : 'lg') : crowded ? 'sm' : 'md'
  const spots = phoneSpots(seats.length, h)
  const dealerVisible = dealer.length >= 2 && dealer.every(Boolean)
  const dealerTop = tall ? 20 : 14
  const printTop = dealerTop + 24 + (tall ? 64 : crowded ? 50 : 56) + 6
  return (
    <div
      ref={boxRef}
      role="group"
      aria-label={t('tableLabel')}
      // `isolate` : le z-index des places reste dans la table (les modales passent devant).
      className={cn('on-felt relative isolate mx-auto w-full max-w-[26rem] select-none', className)}
      style={{ aspectRatio: `${PHONE_W} / ${h}` }}
    >
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: PHONE_W, height: h, transform: `scale(${scale})` }}>
        <div
          aria-hidden
          className="absolute inset-0 border-[3px] border-coal bg-felt"
          style={{
            borderRadius: '30px 30px 50% 50% / 30px 30px 46% 46%',
            boxShadow: 'inset 0 0 0 8px var(--gold), inset 0 0 0 10.5px var(--coal)',
          }}
        />

        <div
          aria-hidden
          className="absolute left-1/2 flex w-[9.25rem] -translate-x-1/2 flex-col items-center justify-center gap-1.5 text-center"
          style={{ top: printTop, height: printBottom - printTop }}
        >
          <p className={cn('text-balance font-poster', print, 'leading-[0.95]')}>{t('table.pays')}</p>
          <p className={cn('text-balance font-semibold', rule, 'leading-tight')}>{t('table.rule')}</p>
        </div>

        <div className="absolute left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1" style={{ top: dealerTop }}>
          <div className="flex h-5 items-center gap-1.5">
            <span className="text-[15px] font-bold leading-none">{t('dealer')}</span>
            <BjTotalChip cards={dealer} final={dealerVisible} className="min-w-[1.75rem] px-1.5 text-[17px] leading-[1.15]" />
          </div>
          {dealer.length > 0 ? (
            <BjCardsRow cards={dealer} size={cardSize} fit={110} />
          ) : (
            <div className={cn('rounded-lg border-2 border-dashed border-cream/50', tall ? 'h-16 w-[46px]' : 'h-14 w-10')} />
          )}
          {dealerBlackjack && (
            <span className="rounded-full border-2 border-coal bg-suit-red px-2.5 font-poster text-[19px] leading-tight text-cream">
              {t('dealerBlackjack')}
            </span>
          )}
        </div>

        {seats.map((seat, i) => (
          <div
            key={seat.id}
            className="absolute -translate-x-1/2 -translate-y-full"
            // Les places du bas passent devant : leur total ne se cache pas sous la plaque du dessus.
            style={{ left: spots[i].x, top: spots[i].y, zIndex: Math.round(spots[i].y) + 11 }}
          >
            <PhoneSeat seat={seat} ringColor={tvColor(i)} showResults={showResults} cardSize={cardSize} crowded={crowded} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Pion d'un joueur hors de la table (bilan, résultats, bandeau), à la couleur de sa place. */
export function BjSeatPawn({ pawn, seat, height }: { pawn: { look: PawnLook; initial?: string }; seat: number; height: number }) {
  return <PlayerPawn look={pawn.look} height={height} ringColor={tvColor(seat)} initial={pawn.initial} />
}

/** Sous la table, en fin de manche : le verdict détaillé de chaque main. */
export function BjResultsList({
  rows,
}: {
  rows: readonly { id: string; name: ReactNode; avatar?: ReactNode; results: readonly BjHandResult[] }[]
}) {
  const t = useTranslations('games.blackjack')
  const shown = rows.filter((r) => r.results.length > 0)
  if (shown.length === 0) return null
  return (
    <section aria-label={t('phase.results')} className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-2">
      {shown.map((row) => (
        <div key={row.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t-2 border-dashed border-line/40 py-2 first:border-t-0">
          {row.avatar && <span aria-hidden className="flex shrink-0 items-center text-base leading-none">{row.avatar}</span>}
          <span className="min-w-0 max-w-[40%] truncate font-poster text-[24px] leading-[1.1]">{row.name}</span>
          <span className="flex flex-wrap gap-1">
            {row.results.map((r, i) => (
              <BjOutcomeBadge key={i} result={r} />
            ))}
          </span>
        </div>
      ))}
    </section>
  )
}
