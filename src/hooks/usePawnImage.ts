"use client"

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { PawnLook } from '@/lib/pawns/look'
import { loadPawnArt, pawnArtKey, pawnArtState, pawnDataUri, pawnTop, subscribePawnArt, type PawnArtState, type PawnSvgOptions } from '@/lib/pawns/render'

const waiting = () => 'waiting' as const

/** Télécharge le dessin d'un pion à son premier affichage, et suit son arrivée. */
function usePawnArt(look: PawnLook): PawnArtState {
  const art = pawnArtKey(look)
  const state = useSyncExternalStore(subscribePawnArt, () => pawnArtState(art), waiting)
  useEffect(() => {
    void loadPawnArt(art)
  }, [art])
  return state
}

/**
 * Image d'un pion, pour un <img>. Tant que son dessin n'est pas là (et dans le
 * HTML du serveur), le socle est seul.
 */
export function usePawnImage(look: PawnLook, { counter, face, gesture, frame }: Pick<PawnSvgOptions, 'counter' | 'face' | 'gesture' | 'frame'> = {}): string {
  const reducedMotion = useReducedMotion() ?? false
  const state = usePawnArt(look)
  return useMemo(() => pawnDataUri(look, { counter, face, gesture, frame, reducedMotion, state }), [look, counter, face, gesture, frame, reducedMotion, state])
}

/** Le haut du pion coiffé, dans le repère de son image : là où se pose une bulle. */
export function usePawnTop(look: PawnLook): number {
  const state = usePawnArt(look)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `state` : la hauteur n'est connue qu'une fois le dessin arrivé
  return useMemo(() => pawnTop(look), [look, state])
}
