"use client"

import type { CSSProperties, Ref } from 'react'
import { usePawnImage } from '@/hooks/usePawnImage'
import type { Act } from '@/lib/corner/temperaments'
import type { PawnLook } from '@/lib/pawns/look'

/**
 * L'image d'un pion et de ses bras, posée sur la place du pion seul : le socle
 * au même endroit, de quoi lever un verre autour (POSE_BOX, lib/pawns/render).
 */
const POSE: CSSProperties = { left: '-40%', top: `${-3400 / 142}%`, width: '180%', height: `${17600 / 142}%`, transformOrigin: '50% 90.3%' }

/** Le socle d'un pion, et le bas de son cadre, dans les unités de son dessin (de -12 à 130). */
export const PAWN_FEET = 126
export const PAWN_RATIO = 1.42

/** Un pion qui parle. Son parent, positionné, fait la taille du pion seul (100 × 142). */
export function PosedPawn({ look, act, imgRef }: { look: PawnLook; act?: Partial<Act>; imgRef?: Ref<HTMLImageElement> }) {
  const src = usePawnImage(look, { face: act?.face, gesture: act?.gesture, frame: 'pose' })
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI)
    <img ref={imgRef} src={src} alt="" draggable={false} className="absolute max-w-none" style={POSE} />
  )
}
