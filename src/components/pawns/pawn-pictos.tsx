import { cn } from '@/lib/utils'

/**
 * Pictogrammes des traînées et des victoires (viewBox 60 × 60) : ces pièces
 * ne se voient pas sur un pion immobile, la grille les montre par un dessin.
 */
const PICTOS: Readonly<Record<string, string>> = {
  'trail:none': `<circle cx="30" cy="30" r="15" fill="none" stroke="#F3EAD3" stroke-opacity=".35" stroke-width="2" stroke-dasharray="4 4"/>`,
  'trail:bulles': `<g fill="none" stroke="#e7f6ff" stroke-width="1.8"><circle cx="22" cy="38" r="7"/><circle cx="37" cy="26" r="5"/><circle cx="28" cy="16" r="3.4"/><circle cx="42" cy="42" r="3"/></g><circle cx="19.5" cy="35.5" r="1.6" fill="#fff"/>`,
  'trail:mousse': `<g fill="#FBF3E2" stroke="#1d1914" stroke-width="1.2"><circle cx="20" cy="36" r="8"/><circle cx="32" cy="30" r="10"/><circle cx="43" cy="38" r="6.5"/><circle cx="28" cy="42" r="6"/></g>`,
  'trail:confettis': `<g><rect x="14" y="16" width="5" height="9" fill="#EBC665" transform="rotate(-20 16 20)"/><rect x="34" y="12" width="5" height="9" fill="#F28B7E" transform="rotate(25 36 16)"/><rect x="26" y="30" width="5" height="9" fill="#8DB2F2" transform="rotate(60 28 34)"/><rect x="42" y="34" width="5" height="9" fill="#7FD6A0" transform="rotate(-35 44 38)"/><rect x="16" y="40" width="5" height="9" fill="#F3EAD3" transform="rotate(15 18 44)"/></g>`,
  'trail:etincelles': `<g stroke="#FFD970" stroke-width="2.2" stroke-linecap="round"><path d="M30 12v10M30 38v10M12 30h10M38 30h10M18 18l6 6M36 36l6 6M42 18l-6 6M18 42l6-6"/></g><circle cx="30" cy="30" r="3.4" fill="#fff"/>`,
  'trail:cartes': `<g stroke="#1d1914" stroke-width="1"><rect x="12" y="18" width="16" height="22" rx="2" fill="#F8F1DF" transform="rotate(-18 20 29)"/><rect x="24" y="14" width="16" height="22" rx="2" fill="#F8F1DF"/><rect x="34" y="20" width="16" height="22" rx="2" fill="#F8F1DF" transform="rotate(16 42 31)"/></g><text x="32" y="30" text-anchor="middle" font-size="11" fill="#B3382E">♥</text><text x="43" y="36" text-anchor="middle" font-size="10" fill="#24201A" transform="rotate(16 43 33)">♠</text>`,
  'trail:paillettes': `<g fill="#F7C948"><path d="M20 16l2.2 6 6 2.2-6 2.2-2.2 6-2.2-6-6-2.2 6-2.2z"/><path d="M40 28l1.7 4.6 4.6 1.7-4.6 1.7-1.7 4.6-1.7-4.6-4.6-1.7 4.6-1.7z" fill="#FFE7A0"/><path d="M24 40l1.3 3.4 3.4 1.3-3.4 1.3-1.3 3.4-1.3-3.4-3.4-1.3 3.4-1.3z" fill="#fff"/></g>`,
  'trail:jetons': `<g stroke="#1d1914" stroke-width="1"><circle cx="20" cy="36" r="9" fill="#D9A441"/><circle cx="36" cy="24" r="9" fill="#B3382E"/><circle cx="40" cy="42" r="7" fill="#EFE4C8"/></g><g fill="none" stroke="#F3EAD3" stroke-width="2" stroke-dasharray="3 3"><circle cx="20" cy="36" r="6"/><circle cx="36" cy="24" r="6"/></g>`,
  'win:saut': `<path d="M18 46h24" stroke="#F3EAD3" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/><path d="M30 38c-4 0-6-4-6-8s3-6 6-6 6 2 6 6-2 8-6 8z" fill="#EFE4C8" stroke="#1d1914" stroke-width="1.2"/><path d="M20 20q10-12 20 0" fill="none" stroke="#EBC665" stroke-width="2.2" stroke-linecap="round"/><path d="M37 15l3 5-5.6.6" fill="none" stroke="#EBC665" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  'win:toupie': `<path d="M30 14a16 16 0 1 1-14 8" fill="none" stroke="#EBC665" stroke-width="2.4" stroke-linecap="round"/><path d="M12 16l4 6 6-3" fill="none" stroke="#EBC665" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="30" cy="30" r="6" fill="#EFE4C8" stroke="#1d1914" stroke-width="1.2"/>`,
  'win:culsec': `<g transform="rotate(-38 30 34)"><path d="M22 16h16l-2 26h-12z" fill="#EBC665" fill-opacity=".85" stroke="#1d1914" stroke-width="1.3" stroke-linejoin="round"/><path d="M22 16h16v6h-16z" fill="#FBF3E2"/></g><g fill="none" stroke="#e7f6ff" stroke-width="1.4"><circle cx="16" cy="18" r="2.6"/><circle cx="11" cy="11" r="1.8"/></g>`,
  'win:feu': `<g stroke-width="2.2" stroke-linecap="round"><path d="M30 30l0-16M30 30l11 -11M30 30l16 0M30 30l11 11M30 30l0 16M30 30l-11 11M30 30l-16 0M30 30l-11 -11" stroke="#F28DB3"/><path d="M30 22l0-4M38 30l4 0M30 38l0 4M22 30l-4 0" stroke="#EBC665"/></g><circle cx="30" cy="30" r="3" fill="#fff"/>`,
  'win:pluie': `<g stroke="#1d1914" stroke-width="1"><rect x="10" y="8" width="13" height="18" rx="2" fill="#F8F1DF" transform="rotate(-14 16 17)"/><rect x="30" y="16" width="13" height="18" rx="2" fill="#F8F1DF" transform="rotate(12 36 25)"/><rect x="18" y="34" width="13" height="18" rx="2" fill="#F8F1DF" transform="rotate(-6 24 43)"/></g><text x="17" y="21" font-size="9" text-anchor="middle" fill="#B3382E">♦</text><text x="37" y="29" font-size="9" text-anchor="middle" fill="#24201A">♣</text><text x="25" y="47" font-size="9" text-anchor="middle" fill="#B3382E">♥</text>`,
  'win:champagne': `<g transform="rotate(-28 30 36)"><path d="M26 54V34q0-6 2.4-9V18h3.2v7q2.4 3 2.4 9v20z" fill="#1f6b4a" stroke="#1d1914" stroke-width="1.2" stroke-linejoin="round"/><rect x="27" y="36" width="6" height="7" fill="#EFE4C8"/></g><rect x="36" y="6" width="6" height="8" rx="2" fill="#c49a6c" stroke="#1d1914" stroke-width="1" transform="rotate(30 39 10)"/><g fill="#FBF3E2"><circle cx="34" cy="18" r="2.4"/><circle cx="29" cy="14" r="1.8"/><circle cx="38" cy="22" r="1.6"/></g>`,
  'win:maison': `<g stroke="#6e4a12" stroke-width="1"><ellipse cx="30" cy="44" rx="14" ry="4.4" fill="#c4912f"/><rect x="16" y="36" width="28" height="8" fill="#D9A441"/><ellipse cx="30" cy="36" rx="14" ry="4.4" fill="#EBC665"/><rect x="16" y="28" width="28" height="8" fill="#D9A441"/><ellipse cx="30" cy="28" rx="14" ry="4.4" fill="#fbe39a"/></g><text x="30" y="31" text-anchor="middle" font-size="8" fill="#6e4a12">♠</text><path d="M22 12l3 7 5-8 5 8 3-7v9H22z" fill="#EBC665" stroke="#6e4a12" stroke-width="1" stroke-linejoin="round"/>`,
}

export type PawnPictoSlot = 'trail' | 'win'

const uriCache = new Map<string, string>()

/** Le pictogramme en data URI (vide pour une pièce sans dessin). */
export function pawnPictoUri(slot: PawnPictoSlot, id: string): string {
  const key = `${slot}:${id}`
  const hit = uriCache.get(key)
  if (hit !== undefined) return hit
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60">${PICTOS[key] ?? ''}</svg>`
  const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  uriCache.set(key, uri)
  return uri
}

/** Pictogramme décoratif d'une traînée ou d'une victoire. */
export function PawnPicto({ slot, id, size = 56, className }: { slot: PawnPictoSlot; id: string; size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG statique en data URI, comme les pions
    <img
      src={pawnPictoUri(slot, id)}
      alt=""
      aria-hidden
      draggable={false}
      width={size}
      height={size}
      className={cn('block select-none', className)}
    />
  )
}
