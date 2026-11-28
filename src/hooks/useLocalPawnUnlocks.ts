"use client"

import { useMemo } from 'react'
import { pawnUnlockContext } from '@/components/pawns/pawn-screen'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import type { LocalPawnUnlocks } from '@/lib/pawns/players'

/**
 * Pièces des joueurs locaux de l'appareil : celles du compte connecté, les
 * pièces de base sans compte. Tant que la session ou la progression se
 * chargent (ou sans réseau, jeux locaux hors ligne), les pions enregistrés
 * passent tels quels plutôt que de retomber sur les pièces de base.
 */
export function useLocalPawnUnlocks(): LocalPawnUnlocks {
  const { user, loading } = useAuth()
  const { progression } = useOnlineProgression()
  const role = user?.role ?? null
  return useMemo<LocalPawnUnlocks>(() => {
    if (loading) return 'as-is'
    if (role === null) return 'free'
    if (!progression) return 'as-is'
    return pawnUnlockContext(role, progression)
  }, [loading, role, progression])
}
