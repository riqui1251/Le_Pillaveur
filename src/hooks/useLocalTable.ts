'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePlayers } from '@/hooks/usePlayers'
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers'
import { useLocalTablePawns } from '@/hooks/useTablePawns'
import type { TablePawn } from '@/components/table-scene/TableScene'
import { validateLocalPlayerName } from '@/lib/name-moderation'
import { PLAYER_NAME_MAX_LENGTH, type Player } from '@/lib/players'
import { tablePawnOf, type TablePawns } from '@/lib/table-pawns'

const withPawns = (players: readonly Player[], pawns: TablePawns): TablePawn[] =>
  players.map(({ id, name }) => ({ id, name, look: tablePawnOf(pawns, id, name).look }))

/**
 * La table réunie autour de cet appareil : ceux qui sont assis, ceux qu'il
 * connaît et qui attendent sur le banc, et de quoi asseoir, lever, ajouter.
 */
export function useLocalTable() {
  const t = useTranslations('hub.selectedPlayers')
  const { players, loading, addPlayers } = usePlayers()
  const { selectedIds, add, remove } = useSelectedPlayers()
  const [said, setSaid] = useState('')

  const seatedPlayers = players.filter((player) => selectedIds.includes(player.id))
  const benchPlayers = players.filter((player) => !selectedIds.includes(player.id))
  const seated = withPawns(seatedPlayers, useLocalTablePawns(seatedPlayers))
  const bench = withPawns(benchPlayers, useLocalTablePawns(benchPlayers))

  const sit = (player: { id: string; name: string }) => {
    add(player.id)
    setSaid(t('announceAdded', { name: player.name }))
  }
  const stand = (player: { id: string; name: string }) => {
    remove(player.id)
    setSaid(t('announceRemoved', { name: player.name }))
  }

  /** Assoit quelqu'un par son prénom. Rend le refus à afficher, ou null si c'est fait. */
  const addByName = (raw: string): string | null => {
    const name = raw.trim()
    if (!name) return null
    // Un prénom que l'appareil connaît déjà : on l'assoit, on n'en crée pas un double.
    const known = players.find((player) => player.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())
    const player = known ?? (validateLocalPlayerName(name, PLAYER_NAME_MAX_LENGTH).ok ? addPlayers([name]).created[0] : undefined)
    if (!player) return t('refused', { name })
    sit(player)
    return null
  }

  return { seated, bench, loading, sit, stand, addByName, said }
}
