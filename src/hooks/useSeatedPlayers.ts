'use client'

import { useEffect, useMemo, useState } from 'react'
import { subscribePlayersUpdated } from '@/hooks/usePlayers'
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers'
import { getStoredPlayers, type Player } from '@/lib/players'

/**
 * Les joueurs assis autour de cet appareil, dans l'ordre où les jeux les font
 * jouer (celui du stockage). Une sélection peut garder l'id d'un joueur supprimé
 * depuis : seuls ceux que l'appareil connaît encore comptent, relus au montage,
 * quand un autre onglet les change et quand un écran de la page en crée un.
 */
export function useSeatedPlayers(): Player[] {
  const { selectedIds } = useSelectedPlayers()
  const [known, setKnown] = useState<Player[]>([])
  useEffect(() => {
    const read = () => setKnown(getStoredPlayers())
    read()
    window.addEventListener('storage', read)
    const unsubscribe = subscribePlayersUpdated(read)
    return () => {
      window.removeEventListener('storage', read)
      unsubscribe()
    }
  }, [])
  return useMemo(() => known.filter((player) => selectedIds.includes(player.id)), [known, selectedIds])
}
