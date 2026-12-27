"use client"

import { usePawnImage } from '@/hooks/usePawnImage'
import { cn } from '@/lib/utils'
import type { PawnLook } from '@/lib/pawns/look'
import { PAWN_RATIO } from '@/components/pawns/PlayerPawn'

const rem = (value: number) => `${Math.round(value * 1000) / 1000}rem`

/**
 * Pion d'un joueur pour la toile TV, tout en rem. PlayerPawn tient en px son
 * anneau et son initiale, qui ne suivent pas l'échelle de l'écran (1 rem vaut
 * 16 px sur un 720p, 48 px sur une 4K) : l'anneau, qui dit QUI est ce pion à
 * trois mètres, devenait un fil. Même dessin, même anneau à la couleur du
 * siège, cerné d'encre, et un second anneau jaune pour le joueur au tour.
 */
export function TvPawn({
  look,
  height,
  ringColor,
  active = false,
  down = false,
  initial,
  className,
}: {
  look: PawnLook
  /** Hauteur en rem ; la largeur suit les proportions du dessin. */
  height: number
  ringColor: string
  active?: boolean
  /** Pion renversé ; son anneau, lui, reste en place. */
  down?: boolean
  /** Initiale affichée quand un autre joueur a le même pion. */
  initial?: string
  className?: string
}) {
  const src = usePawnImage(look)
  const ring = Math.max(0.1, height * 0.045)
  const badge = Math.max(0.75, height * 0.28)
  return (
    <span
      aria-hidden
      className={cn('relative inline-block shrink-0', className)}
      style={{ width: rem(height * PAWN_RATIO), height: rem(height) }}
    >
      <span
        className="absolute left-1/2 top-[90%] h-[17%] w-[96%] -translate-x-1/2 -translate-y-1/2 rounded-[50%]"
        style={{
          border: `${rem(ring)} solid ${ringColor}`,
          boxShadow: active
            ? `0 0 0 ${rem(ring * 0.6)} var(--coal), 0 0 0 ${rem(ring * 2.2)} var(--gold), 0 0 0 ${rem(ring * 2.8)} var(--coal)`
            : `0 0 0 ${rem(ring * 0.6)} var(--coal)`,
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
      <img
        src={src}
        alt=""
        draggable={false}
        className={cn(
          'relative block h-full w-full select-none',
          down && 'origin-[50%_92%] -translate-y-[14%] translate-x-[14%] rotate-[82deg] transition-transform duration-300 ease-out'
        )}
      />
      {initial && (
        <span
          className="absolute right-0 top-0 flex translate-x-1/4 items-center justify-center rounded-full border-[0.125rem] border-coal font-poster leading-none text-coal"
          style={{ width: rem(badge), height: rem(badge), fontSize: rem(badge * 0.72), background: ringColor }}
        >
          {initial}
        </span>
      )}
    </span>
  )
}
