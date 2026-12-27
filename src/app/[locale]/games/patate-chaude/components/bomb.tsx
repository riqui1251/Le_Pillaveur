"use client"

import { forwardRef } from 'react'
import { cn } from '@/lib/utils'

/**
 * La bombe et le souffle du BOUM, en aplats cernés d'encre (encre, carton, or, orange), sans
 * dégradé ni ombre : le même dessin vaut sur le papier, sur le rouge et sur le feutre de la télé.
 * L'étincelle crépite en CSS (fixe si l'appareil demande moins d'animations).
 */

type BombArtProps = {
  /** Mèche allumée : l'étincelle brille au bout du cordon. */
  lit: boolean
  className?: string
}

const FUSE = 'M76 36C81 20 92 12 106 16'

export const BombArt = forwardRef<HTMLDivElement, BombArtProps>(function BombArt({ lit, className }, ref) {
  return (
    <div ref={ref} aria-hidden className={cn('relative', className)}>
      <svg viewBox="0 0 120 120" className="h-full w-full overflow-visible" strokeLinejoin="round" strokeLinecap="round">
        <path d={FUSE} fill="none" strokeWidth={10} className="stroke-coal" />
        <path d={FUSE} fill="none" strokeWidth={4.5} className={lit ? 'stroke-gold' : 'stroke-carton'} />
        <rect x="62" y="26" width="26" height="20" rx="4" transform="rotate(38 75 36)" strokeWidth={3.5} className="fill-gold stroke-coal" />
        <circle cx="54" cy="72" r="43" strokeWidth={4} className="fill-coal stroke-coal" />
        <path d="M27 66C28 53 36 43 49 40" fill="none" strokeWidth={9} className="stroke-cream" />
        <circle cx="26" cy="79" r="4.5" className="fill-cream" />
        {lit && (
          <g className="pc-spark" strokeWidth={2.5}>
            <path
              d="M106 -2L111 8L122 6L116 15L123 24L112 23L108 34L102 24L91 27L96 17L89 9L101 9Z"
              className="fill-orange-500 stroke-coal"
            />
            <path d="M106 7L109 13L115 16L109 19L107 25L103 19L98 17L103 14Z" className="fill-gold" />
          </g>
        )}
      </svg>
      <style jsx global>{`
        .pc-spark {
          transform-box: fill-box;
          transform-origin: center;
        }
        @media (prefers-reduced-motion: no-preference) {
          .pc-spark {
            animation: pc-flick 0.16s steps(2) infinite alternate;
          }
        }
        @keyframes pc-flick {
          from {
            transform: scale(1) rotate(0deg);
          }
          to {
            transform: scale(1.25) rotate(14deg);
          }
        }
      `}</style>
    </div>
  )
})

/**
 * Rayons du souffle, derrière le « BOUM ! » : des parts franches, bien plus grandes que leur
 * cadre pour que leur bord ne se voie jamais. Le parent coupe ce qui dépasse.
 */
export function BoomBurst({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute left-1/2 top-[40%] h-[200vmax] w-[200vmax] -translate-x-1/2 -translate-y-1/2', className)}
      style={{
        backgroundImage: 'repeating-conic-gradient(rgb(var(--cream-rgb) / 0.11) 0deg 9deg, transparent 9deg 20deg)',
      }}
    />
  )
}
