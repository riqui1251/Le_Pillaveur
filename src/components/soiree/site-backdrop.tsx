"use client"

import { useEffect, useSyncExternalStore, type CSSProperties } from 'react'
import { usePathname } from '@/i18n/navigation'
import { gamePoster } from '@/lib/moods'
import { DEFAULT_BACKDROP, claimBackdrop, readBackdrop, subscribeBackdrop } from './site-backdrop-store'

/** Enseignes qui montent du bas de l'écran comme des bulles : colonne, taille, durée du trajet, départ décalé. */
const RISING_SUITS = [
  { glyph: '♠', left: '6%', size: '2.6rem', duration: '31s', delay: '-4s', sway: '18px' },
  { glyph: '♥', left: '19%', size: '1.9rem', duration: '38s', delay: '-15s', sway: '-22px' },
  { glyph: '♦', left: '33%', size: '3rem', duration: '45s', delay: '-9s', sway: '26px' },
  { glyph: '♣', left: '48%', size: '2.1rem', duration: '35s', delay: '-19s', sway: '-16px' },
  { glyph: '♥', left: '63%', size: '2.7rem', duration: '41s', delay: '-2s', sway: '20px' },
  { glyph: '♠', left: '77%', size: '1.8rem', duration: '33s', delay: '-12s', sway: '-24px' },
  { glyph: '♦', left: '90%', size: '2.4rem', duration: '48s', delay: '-24s', sway: '14px' },
] as const

const PAPER = [253, 236, 203] as const

/** La couleur d'affiche du jeu, noyée dans le papier. */
function tintOf(gameId: string): string {
  const hex = gamePoster(gameId).color
  const mixed = PAPER.map((paper, i) => Math.round(paper + (parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) - paper) * 0.15))
  return `rgb(${mixed.join(' ')})`
}

/**
 * Le fond animé, fixé à l'écran : des enseignes qui montent comme des bulles,
 * ton sur ton avec le papier, pour ne jamais gêner ce qui est écrit dessus.
 * Décor seulement : effacé si l'appareil réduit les animations.
 */
export function SoireeBackdrop({ accent }: { accent?: string }) {
  return (
    <div
      aria-hidden
      className="soiree-backdrop-in pointer-events-none fixed inset-0 select-none overflow-hidden text-[#f5dcae] transition-colors duration-1000"
      style={accent ? { color: tintOf(accent) } : undefined}
    >
      {RISING_SUITS.map((s, i) => (
        <span
          key={i}
          className="soiree-rise absolute top-full leading-none"
          style={{ left: s.left, fontSize: s.size, animationDuration: s.duration, animationDelay: s.delay, '--sway': s.sway } as CSSProperties}
        >
          {s.glyph}
        </span>
      ))}
    </div>
  )
}

// ─── Le fond de tout le site ─────────────────────────────────────────────────

/** Teinte du fond (celle d'un jeu), le temps que la page est affichée. */
export function useSiteBackdrop(accent?: string) {
  useEffect(() => claimBackdrop({ accent }), [accent])
}

/**
 * La télé garde son feutre uni : écran lu à distance, navigateurs de
 * téléviseur souvent poussifs, et chaque écran y couvre déjà toute la surface.
 */
function keepsPlainFelt(pathname: string): boolean {
  return pathname === '/tv' || pathname.startsWith('/tv/')
}

/**
 * Posé UNE fois dans la coquille du site (layout de langue), avant la barre et
 * le contenu : fixe et sans z-index, il passe sous le contenu (lui-même
 * positionné, sans z-index non plus) et sous tous les calques fixes — barre,
 * arènes plein écran, dock, fenêtres. Il reste monté d'une page à l'autre :
 * seule la teinte change.
 */
export function SiteBackdrop() {
  const pathname = usePathname()
  const options = useSyncExternalStore(subscribeBackdrop, readBackdrop, () => DEFAULT_BACKDROP)
  if (keepsPlainFelt(pathname)) return null
  return <SoireeBackdrop accent={options.accent} />
}
