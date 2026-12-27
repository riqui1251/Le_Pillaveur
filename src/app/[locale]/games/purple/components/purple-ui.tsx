"use client"

import { useRef, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Loader2, X } from 'lucide-react'
import { PlayingCard as PlayingCardFace, PlayingCardBack } from '@/components/ui/PlayingCard'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { GameSuit } from '@/lib/games'
import { cn } from '@/lib/utils'

/**
 * Habillage commun du Purple, local et en ligne : mêmes cartes crème, mêmes
 * paris, même compteur, même verdict. Le joueur qui passe d'un mode à l'autre
 * retrouve ses repères (le « noir » était zinc en ligne, encre en local).
 */

export type PurpleBetType = 'rouge' | 'double-rouge' | 'noir' | 'double-noir' | 'purple' | 'double-purple'

/** Forme commune d'une carte : celle du jeu local et la SerializedCard en ligne. */
export type PurpleCardData = { value: string; suit: string; color: 'red' | 'black' }

type BetLabelKey = 'rouge' | 'doubleRouge' | 'noir' | 'doubleNoir' | 'purple' | 'doublePurple'

export const PURPLE_BET_META: Record<PurpleBetType, { cards: number; gulps: number; labelKey: BetLabelKey }> = {
  'rouge':         { cards: 1, gulps: 1, labelKey: 'rouge' },
  'double-rouge':  { cards: 2, gulps: 2, labelKey: 'doubleRouge' },
  'noir':          { cards: 1, gulps: 1, labelKey: 'noir' },
  'double-noir':   { cards: 2, gulps: 2, labelKey: 'doubleNoir' },
  'purple':        { cards: 2, gulps: 2, labelKey: 'purple' },
  'double-purple': { cards: 4, gulps: 4, labelKey: 'doublePurple' },
}

/** Ordre de la grille : sur deux colonnes, chaque pari simple à côté de son double. */
export const PURPLE_BET_TYPES: readonly PurpleBetType[] = [
  'rouge', 'double-rouge', 'noir', 'double-noir', 'purple', 'double-purple',
]

// Couleurs de contenu : rouge carreau, encre et violet signature du Purple, en aplats.
const BET_STYLE: Record<PurpleBetType, string> = {
  'rouge':         'bg-suit-red text-cream',
  'double-rouge':  'bg-suit-red text-cream',
  'noir':          'bg-coal text-cream',
  'double-noir':   'bg-coal text-cream',
  'purple':        'bg-violet-500 text-cream',
  'double-purple': 'bg-violet-500 text-cream',
}

// Mini-cartes du bouton : un paquet par paire tirée. Les emojis 🔴 ⚫ 🟣
// prenaient la couleur de leur propre bouton (1,0 à 1,6:1) et « Rouge » ne se
// distinguait plus de « Double rouge » que par un filet d'un pixel.
const BET_GLYPH: Record<PurpleBetType, ReadonlyArray<ReadonlyArray<'heart' | 'spade'>>> = {
  'rouge':         [['heart']],
  'double-rouge':  [['heart', 'heart']],
  'noir':          [['spade']],
  'double-noir':   [['spade', 'spade']],
  'purple':        [['heart', 'spade']],
  'double-purple': [['heart', 'spade'], ['heart', 'spade']],
}

const SUIT_TO_GAME_SUIT: Record<string, GameSuit> = { '♠': 'spade', '♥': 'heart', '♦': 'diamond', '♣': 'club' }

export type PurpleCardSize = 'sm' | 'md' | 'lg'

const CARD_SIZE: Record<PurpleCardSize, string> = {
  sm: 'h-14 w-10 rounded-lg',
  md: 'h-24 w-16',
  lg: 'h-32 w-20 sm:h-36 sm:w-24',
}
const VALUE_TEXT: Record<PurpleCardSize, string> = { sm: 'text-[20px]', md: 'text-[34px]', lg: 'text-[46px] sm:text-[52px]' }
const SUIT_TEXT: Record<PurpleCardSize, string> = { sm: 'text-[15px]', md: 'text-xl', lg: 'text-2xl sm:text-3xl' }

export function PurpleCard({ card, size = 'lg' }: { card: PurpleCardData; size?: PurpleCardSize }) {
  const ink = card.color === 'red' ? 'text-suit-red' : 'text-coal'
  return (
    <PlayingCardFace
      suit={SUIT_TO_GAME_SUIT[card.suit]}
      rank={card.value}
      corners={size !== 'sm'}
      className={cn('flex shrink-0 flex-col items-center justify-center', CARD_SIZE[size])}
    >
      <span className={cn('font-poster leading-none', VALUE_TEXT[size], ink)}>{card.value}</span>
      <span className={cn('leading-tight', SUIT_TEXT[size], ink)}>{card.suit}</span>
    </PlayingCardFace>
  )
}

/**
 * Cartes du pari en cours. `hidden` : dos de carte (le temps du suspense en
 * local) ; à la révélation, chaque carte se retourne. `drawKey` change à
 * chaque tirage pour rejouer le retournement, et seulement là.
 */
export function PurpleDrawnCards({
  cards,
  hidden = false,
  drawKey,
}: {
  cards: readonly PurpleCardData[]
  hidden?: boolean
  drawKey: string | number
}) {
  const reduced = useReducedMotion()
  // Quatre cartes (double Purple) tiennent sur une rangée à 375 px en taille moyenne.
  const size: PurpleCardSize = cards.length > 2 ? 'md' : 'lg'
  return (
    <div className={cn('flex flex-wrap justify-center', size === 'md' ? 'gap-2' : 'gap-3')} style={{ perspective: 800 }}>
      {cards.map((card, i) =>
        hidden ? (
          <PlayingCardBack key={`back-${drawKey}-${i}`} className={cn('shrink-0', CARD_SIZE[size])} />
        ) : (
          <motion.div
            key={`face-${drawKey}-${i}`}
            initial={reduced ? false : { rotateY: 90 }}
            animate={{ rotateY: 0 }}
            transition={{ duration: 0.3, delay: i * 0.08, ease: 'easeOut' }}
          >
            <PurpleCard card={card} size={size} />
          </motion.div>
        )
      )}
    </div>
  )
}

function BetGlyph({ bet }: { bet: PurpleBetType }) {
  return (
    <span aria-hidden className="flex h-10 items-center justify-center gap-1.5">
      {BET_GLYPH[bet].map((group, g) => {
        // Même enseigne : cartes presque superposées (on lit « deux cartes ») ;
        // enseignes mêlées : assez décalées pour voir le ♥ ET le ♠.
        const sameSuit = group.every((suit) => suit === group[0])
        return (
          <span key={g} className="flex items-center">
            {group.map((suit, i) => (
              <PlayingCardFace
                key={i}
                suit={suit}
                corners={false}
                className={cn(
                  'flex h-10 w-7 items-center justify-center rounded-md',
                  group.length > 1 && i === 0 && '-rotate-6',
                  i > 0 && (sameSuit ? '-ml-5 rotate-6' : '-ml-2 rotate-6')
                )}
              >
                <span className={cn('text-base leading-none', suit === 'heart' ? 'text-suit-red' : 'text-coal')}>
                  {suit === 'heart' ? '♥' : '♠'}
                </span>
              </PlayingCardFace>
            ))}
          </span>
        )
      })}
    </span>
  )
}

/** Bouton de pari : mini-cartes, nom du pari en lettres d'affiche, gain dessous. */
export function PurpleBetButton({
  bet,
  onClick,
  disabled,
  pending = false,
}: {
  bet: PurpleBetType
  onClick: () => void
  disabled?: boolean
  /** Pari parti, en attente du serveur : roue, pleine lumière. */
  pending?: boolean
}) {
  const t = useTranslations('games.purple')
  const tCommon = useTranslations('common')
  const meta = PURPLE_BET_META[bet]
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={pending || undefined}
      className={cn(
        'relative flex min-h-[7rem] flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-coal px-2 py-2.5 text-center transition-transform enabled:hover:-translate-y-0.5 motion-safe:active:scale-95 disabled:opacity-40',
        pending && 'disabled:opacity-100',
        BET_STYLE[bet]
      )}
    >
      <BetGlyph bet={bet} />
      <span className="text-balance font-poster text-[27px] leading-[0.95]">{t(`bets.${meta.labelKey}`)}</span>
      <span className="text-[15px] font-bold leading-tight tabular-nums">{tCommon('sipsCount', { count: meta.gulps })}</span>
      {pending && <Loader2 aria-hidden className="absolute right-2 top-2 h-5 w-5 motion-safe:animate-spin" />}
    </button>
  )
}

/** Grille des six paris : deux colonnes au téléphone, simples en haut et doubles en bas dès `sm`. */
export function PurpleBetGrid({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-flow-col sm:grid-cols-3 sm:grid-rows-2">
      {children}
    </div>
  )
}

/**
 * Compteur, le plus gros chiffre de l'écran, et paquet. Le message « nouveau paquet » s'affiche
 * sous le nombre de cartes au lieu de le remplacer. `showCards` : faux quand l'en-tête le dit déjà.
 */
export function PurplePotRow({
  counter,
  cardsLeft,
  newDeck,
  showCards = true,
  className,
}: {
  counter: number
  cardsLeft: number
  newDeck: boolean
  showCards?: boolean
  className?: string
}) {
  const t = useTranslations('games.purple')
  return (
    <div className={cn('flex flex-col items-center gap-1 text-center', className)}>
      <p className="font-poster text-[104px] leading-[0.8] tabular-nums text-pop [@media(max-height:760px)]:text-[76px]">{counter}</p>
      <p className="text-base font-bold leading-tight">{t('potUnit', { count: counter })}</p>
      {showCards && <p className="text-[15px] font-medium text-ink/75">{t('cardsLeft', { count: cardsLeft })}</p>}
      {newDeck && (
        <p className="rounded-full border-2 border-coal bg-gold px-3 py-1 text-[15px] font-semibold text-coal">{t('newDeck')}</p>
      )}
    </div>
  )
}

/** Dernières cartes sorties du paquet. */
export function PurpleHistory({ cards }: { cards: readonly PurpleCardData[] }) {
  const t = useTranslations('games.purple')
  if (cards.length === 0) return null
  return (
    <section className="border-t-2 border-dashed border-line/40 pt-3 text-center">
      <h2 className="mb-2 text-[15px] font-bold text-pop">{t('lastCards')}</h2>
      <div className="flex flex-wrap justify-center gap-2">
        {cards.map((card, i) => (
          <PurpleCard key={i} card={card} size="sm" />
        ))}
      </div>
    </section>
  )
}

/**
 * Verdict d'un pari raté : QUI boit COMBIEN, en grand, avec les cartes qui
 * l'ont fait perdre. Porté en portail (Radix) : rendu dans la scène en ligne,
 * un voile `fixed` restait sous la barre du site.
 *
 * Sans `onDismiss`, ni croix ni Échap : seul le joueur au tour ferme (en
 * ligne, les autres attendent sa décision).
 */
export function PurpleVerdictDialog({
  open,
  name,
  amount,
  cards,
  onDismiss,
  children,
}: {
  open: boolean
  name: string
  amount: number
  cards: readonly PurpleCardData[]
  onDismiss?: () => void
  /** L'action (« Compris, au tour de Léa ») ou la ligne d'attente. */
  children: ReactNode
}) {
  const t = useTranslations('games.purple')
  const tCommon = useTranslations('common')
  // Radix garde le contenu monté le temps du fondu de sortie, or l'état a
  // déjà tourné à la fermeture : sans ce gel, le verdict affichait pendant
  // 200 ms le joueur SUIVANT, « 0 gorgée » et plus aucune carte.
  const shownRef = useRef({ name, amount, cards, children, dismissible: Boolean(onDismiss) })
  if (open) shownRef.current = { name, amount, cards, children, dismissible: Boolean(onDismiss) }
  const shown = shownRef.current
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onDismiss?.()
      }}
    >
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={onDismiss ? undefined : (e) => e.preventDefault()}
        className="max-h-[92dvh] max-w-sm gap-0 overflow-y-auto rounded-[22px] border-[3px] p-5 sm:p-6"
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <DialogTitle className="px-10">{t('wrongCombo')}</DialogTitle>
          {shown.cards.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2">
              {shown.cards.map((card, i) => (
                <PurpleCard key={i} card={card} size={shown.cards.length > 2 ? 'sm' : 'md'} />
              ))}
            </div>
          )}
          <DialogDescription className="text-balance break-words font-poster text-[46px] leading-[0.95] text-red-300">
            {t('mustDrink', { name: shown.name, count: shown.amount })}
          </DialogDescription>
          <p className="text-base font-medium">{t('counterReset')}</p>
          <div className="w-full">{shown.children}</div>
        </div>
        {shown.dismissible && (
          <button
            type="button"
            onClick={() => onDismiss?.()}
            aria-label={tCommon('close')}
            className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full border-2 border-line bg-sheet text-ink transition-colors hover:bg-gold/40"
          >
            <X aria-hidden className="h-4 w-4" strokeWidth={3} />
          </button>
        )}
      </DialogContent>
    </Dialog>
  )
}
