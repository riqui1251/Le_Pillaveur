"use client"

import { useMemo } from 'react'
import { useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import type { PawnLook } from '@/lib/pawns/look'
import { pawnDataUri } from '@/lib/pawns/render'
import { PAWN_RATIO } from '@/components/pawns/PlayerPawn'

const rem = (value: number) => `${Math.round(value * 1000) / 1000}rem`

/**
 * Pion d'un joueur pour la toile TV, tout en rem. PlayerPawn tient en px son
 * anneau et son initiale, qui ne suivent pas l'échelle de l'écran (1 rem vaut
 * 16 px sur un 720p, 48 px sur une 4K) : l'anneau, qui dit QUI est ce pion à
 * trois mètres, devenait un fil. Même dessin, même anneau à la couleur du
 * siège, même halo or pour le joueur au tour.
 */
export function TvPawn({
  look,
  height,
  ringColor,
  active = false,
  initial,
  className,
}: {
  look: PawnLook
  /** Hauteur en rem ; la largeur suit les proportions du dessin. */
  height: number
  ringColor: string
  active?: boolean
  /** Initiale affichée quand un autre joueur a le même pion. */
  initial?: string
  className?: string
}) {
  const reduced = useReducedMotion() ?? false
  const src = useMemo(() => pawnDataUri(look, { reducedMotion: reduced }), [look, reduced])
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
            ? `0 0 0 ${rem(ring)} rgb(var(--felt-deep-rgb)), 0 0 0 ${rem(ring * 2.2)} rgb(var(--gold-rgb)), 0 0 ${rem(height * 0.2)} 0 ${ringColor}`
            : `0 0 ${rem(height * 0.16)} 0 ${ringColor}`,
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
      <img src={src} alt="" draggable={false} className="relative block h-full w-full select-none" />
      {initial && (
        <span
          className="absolute right-0 top-0 flex translate-x-1/4 items-center justify-center rounded-full font-black leading-none text-[#24201A] shadow"
          style={{ width: rem(badge), height: rem(badge), fontSize: rem(badge * 0.62), background: ringColor }}
        >
          {initial}
        </span>
      )}
    </span>
  )
}
