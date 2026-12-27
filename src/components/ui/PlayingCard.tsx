import type { GameSuit } from '@/lib/games'
import { cn } from '@/lib/utils'

/**
 * Carte à jouer, LE composant signature de l'identité : carton cerné d'encre,
 * coins rang + enseigne (♠♥♦♣). Utilisée par les cartes de rôle, les jeux de
 * cartes et le mode TV.
 */

const SUIT_GLYPH: Record<GameSuit, string> = {
  spade: '♠',
  heart: '♥',
  diamond: '♦',
  club: '♣',
}

const SUIT_IS_RED: Record<GameSuit, boolean> = {
  spade: false,
  club: false,
  heart: true,
  diamond: true,
}

export function suitGlyph(suit: GameSuit): string {
  return SUIT_GLYPH[suit]
}

export function suitIsRed(suit: GameSuit): boolean {
  return SUIT_IS_RED[suit]
}

function Corner({ rank, glyph, red, className }: { rank?: string; glyph: string; red: boolean; className: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute select-none text-center font-poster text-[17px] leading-[0.9]',
        red ? 'text-suit-red' : 'text-coal',
        className
      )}
    >
      {rank}
      <span className="block font-sans text-[12px] leading-none">{glyph}</span>
    </span>
  )
}

export function PlayingCard({
  suit,
  rank,
  corners = true,
  className,
  children,
}: {
  suit?: GameSuit
  rank?: string
  /** Afficher les coins rang+enseigne (haut-gauche + bas-droite inversé). */
  corners?: boolean
  className?: string
  children?: React.ReactNode
}) {
  const glyph = suit ? SUIT_GLYPH[suit] : null
  const red = suit ? SUIT_IS_RED[suit] : false

  return (
    <div className={cn('relative rounded-xl border-2 border-coal bg-carton text-coal', className)}>
      {corners && glyph && (
        <>
          <Corner rank={rank} glyph={glyph} red={red} className="left-1.5 top-1" />
          <Corner rank={rank} glyph={glyph} red={red} className="bottom-1 right-1.5 rotate-180" />
        </>
      )}
      {children}
    </div>
  )
}

/** Dos de carte : rayures rouges (bleues en Sans alcool) dans leur filet de carton. Sert aussi de face cachée (rôle masqué). */
export function PlayingCardBack({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn('relative overflow-hidden rounded-xl border-2 border-coal bg-action', className)}
      style={{
        backgroundImage: 'repeating-linear-gradient(45deg, transparent 0 4px, rgb(253 236 203 / 0.28) 4px 8px)',
        boxShadow: 'inset 0 0 0 3px #fffaf0',
      }}
    />
  )
}
