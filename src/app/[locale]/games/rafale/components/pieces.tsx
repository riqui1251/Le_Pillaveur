import { SUIT_PATHS } from './suits'
import type { RafaleCard, RafaleDieFace } from '@/lib/rafale/rounds'

/** Dessins de la scène, au trait des pions : contour encre, filet crème, aplats. Décoratifs : le texte dit déjà tout. */

const INK = '#24201A'
const CREAM = '#F3EAD3'

const POTATO = 'M60 14C84 10 108 30 108 60C108 88 88 108 60 108C32 108 13 92 13 64C13 40 32 18 60 14Z'

export function PotatoArt() {
  return (
    <svg viewBox="0 0 120 120" className="rf-art" aria-hidden="true">
      <path d={POTATO} fill="none" stroke={CREAM} strokeWidth="13" strokeLinejoin="round" />
      <path d="M63 17c2-7 8-10 14-9" fill="none" stroke={CREAM} strokeWidth="13" strokeLinecap="round" />
      <path d="M63 17c2-7 8-10 14-9" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d={POTATO} fill="#C98647" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M94 34c8 12 9 32 1 46-7 13-20 21-35 22 20-9 34-31 34-68z" fill="#8F5527" opacity=".55" />
      <path d="M27 46c4-10 12-17 22-20" fill="none" stroke="#F0C48D" strokeWidth="6" strokeLinecap="round" />
      <g fill="#7A4520">
        <circle cx="30" cy="78" r="3" />
        <circle cx="42" cy="93" r="2.5" />
        <circle cx="88" cy="48" r="2.5" />
        <circle cx="78" cy="94" r="3" />
      </g>
      <g fill={INK}>
        <ellipse cx="46" cy="53" rx="6.5" ry="10" />
        <ellipse cx="72" cy="53" rx="6.5" ry="10" />
      </g>
      <path d="M46 53l7-7v7zM72 53l7-7v7z" fill={CREAM} />
      <path d="M41 73c9 10 27 10 36 0-3 15-12 20-18 20s-15-5-18-20z" fill={INK} />
      <path d="M50 86c5-4 13-4 18 0-3 5-6 7-9 7s-6-2-9-7z" fill="#D8453A" />
      <g className="rf-fuse">
        <circle cx="79" cy="7" r="9" fill="#F0C35F" />
        <circle cx="79" cy="7" r="4.5" fill="#FFF6DC" />
      </g>
    </svg>
  )
}

const BALLOON = 'M60 6C90 6 110 30 110 60C110 92 84 118 66 122L72 132H48L54 122C36 118 10 92 10 60C10 30 30 6 60 6Z'

export function BalloonArt() {
  return (
    <svg viewBox="0 0 120 150" className="rf-art" aria-hidden="true">
      <path d="M60 128c-8 8 9 12 0 22" fill="none" stroke={CREAM} strokeWidth="3" strokeLinecap="round" />
      <path d={BALLOON} fill="none" stroke={CREAM} strokeWidth="12" strokeLinejoin="round" />
      <path d={BALLOON} fill="#D8453A" stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M96 34c9 26-2 60-34 82 46-20 50-60 34-82z" fill="#8E211A" opacity=".5" />
      <path d="M27 48c3-12 10-20 20-25" fill="none" stroke="#FFD9CF" strokeWidth="7" strokeLinecap="round" />
      <g fill={INK}>
        <ellipse cx="47" cy="60" rx="6" ry="9" />
        <ellipse cx="73" cy="60" rx="6" ry="9" />
        <ellipse cx="60" cy="86" rx="7" ry="8" />
      </g>
      <path d="M47 60l6-6v6zM73 60l6-6v6z" fill={CREAM} />
    </svg>
  )
}

export function GlassArt() {
  return (
    <svg viewBox="0 0 60 76" className="rf-art" aria-hidden="true">
      <path d="M8 8H52L46 68H14Z" fill="none" stroke={CREAM} strokeWidth="10" strokeLinejoin="round" />
      <path d="M8 8H52L46 68H14Z" fill="#FFF8E7" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M11.5 26H48.5L44.5 64H15.5Z" fill="#E3A234" />
      <path d="M11.5 26H48.5L47.6 33H12.3Z" fill="#F6D58A" />
      <path d="M18 34l2.5 24" stroke="#FFF3CF" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}

const PIPS: Record<RafaleDieFace, readonly (readonly [number, number])[]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
}

/** Le trois a ses points rouges : c'est lui qu'on guette. */
export function DieArt({ face }: { face: RafaleDieFace }) {
  const three = face === 3
  return (
    <svg viewBox="0 0 100 100" className="rf-art" aria-hidden="true">
      <rect x="4" y="4" width="92" height="92" rx="20" fill="#FBF5E6" stroke={INK} strokeWidth="5" />
      <path d="M80 8c8 2 12 6 12 14v56c0 9-5 14-14 14H22c-6 0-10-2-12-6 40 2 70-10 70-78z" fill="#D8CCAE" opacity=".6" />
      {PIPS[face].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={three ? 10 : 9} fill={three ? '#B3382E' : INK} />
      ))}
    </svg>
  )
}

const RANK_NAMES: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }

export function rankName(rank: number): string {
  return RANK_NAMES[rank] ?? String(rank)
}

function Suit({ suit }: { suit: RafaleCard['suit'] }) {
  return (
    <svg viewBox="0 0 24 24" className="rf-suit" aria-hidden="true">
      <path d={SUIT_PATHS[suit]} />
    </svg>
  )
}

export function CardArt({ card }: { card: RafaleCard }) {
  const corner = (
    <>
      {rankName(card.rank)}
      <Suit suit={card.suit} />
    </>
  )
  return (
    <span className="rf-playing" data-red={card.suit === 'heart' || card.suit === 'diamond' ? '' : undefined}>
      <span className="rf-corner">{corner}</span>
      <span className="rf-heart"><Suit suit={card.suit} /></span>
      <span className="rf-corner rf-corner-low" aria-hidden="true">{corner}</span>
    </span>
  )
}

export function CardBackArt() {
  return <span className="rf-playing rf-back" aria-hidden="true" />
}
