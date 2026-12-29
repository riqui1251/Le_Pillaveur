"use client"

import type { CSSProperties } from 'react'
import { usePawnImage } from '@/hooks/usePawnImage'
import type { CornerLook } from '@/lib/corner/characters'
import { idleFace } from '@/lib/corner/temperaments'
import { wallPalette } from '@/lib/corner/walls'
import type { PawnFace } from '@/lib/pawns/expressions'
import type { PawnLook } from '@/lib/pawns/look'
import { hasOwnFace } from '@/lib/pawns/render'
import type { PawnStyle } from '@/lib/pawns/render/art'
import { cn } from '@/lib/utils'

/** La tête de quelqu'un qui se tait : celle de son caractère. Une forme sans visage n'en prend un que pour parler. */
export function quietFace({ pawn, voice }: Pick<CornerLook, 'pawn' | 'voice'>): PawnFace | undefined {
  return voice && hasOwnFace(pawn.style as PawnStyle, pawn.shape) ? idleFace(voice.temper) : undefined
}

/** La tête d'un pion, en gros plan dans un carré. */
export function PawnFaceImage({ look, face, className }: { look: PawnLook; face?: PawnFace; className?: string }) {
  const src = usePawnImage(look, { face, frame: 'tete' })
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI)
    <img src={src} alt="" draggable={false} className={cn('block select-none', className)} />
  )
}

/** Le même visage, dans un rond de la couleur de son mur. */
export function PawnHead({ look, size, face = quietFace(look), className, style }: { look: CornerLook; size: number; face?: PawnFace; className?: string; style?: CSSProperties }) {
  return (
    <span
      aria-hidden
      className={cn('relative block shrink-0 overflow-hidden rounded-full border-[2.5px] border-coal', className)}
      style={{ width: size, height: size, background: wallPalette(look.specialEffect).base, ...style }}
    >
      <PawnFaceImage look={look.pawn} face={face} className="absolute inset-0 h-full w-full max-w-none" />
    </span>
  )
}
