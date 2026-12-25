"use client"

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useReducedMotion } from 'framer-motion'
import type { PawnLook } from '@/lib/pawns/look'
import { loadPawnArt, pawnArtKey, pawnArtState, pawnDataUri, subscribePawnArt } from '@/lib/pawns/render'

const waiting = () => 'waiting' as const

/**
 * Image d'un pion, pour un <img>. Son dessin se télécharge au premier
 * affichage : jusque-là (et dans le HTML du serveur) le socle est seul.
 */
export function usePawnImage(look: PawnLook, counter?: number): string {
  const reducedMotion = useReducedMotion() ?? false
  const art = pawnArtKey(look)
  const state = useSyncExternalStore(subscribePawnArt, () => pawnArtState(art), waiting)
  useEffect(() => {
    void loadPawnArt(art)
  }, [art])
  return useMemo(() => pawnDataUri(look, { counter, reducedMotion, state }), [look, counter, reducedMotion, state])
}
