"use client"

import { useMemo } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'

/**
 * L'identité EN LIGNE du compte connecté : nom affiché aux tables, look
 * (icône, effet, cadre) et progression partagée, pour la fiche compte et la
 * feuille « Mon compte ». Tout cela se règle dans son coin (CornerScreen).
 */
export function useOnlineIdentity() {
  const { user } = useAuth()
  const { progression, loading: progressionLoading } = useOnlineProgression()
  const name = user?.onlineDisplayName ?? user?.displayName ?? 'Joueur'
  const cosmetics = useMemo(
    () => ({
      preferences: { color: 'bg-gold' as const, ...user?.onlinePreferences },
      level: progression?.level ?? 1,
      role: user?.role ?? 'user',
    }),
    [user?.onlinePreferences, user?.role, progression?.level]
  )
  return { name, cosmetics, progression, progressionLoading }
}
