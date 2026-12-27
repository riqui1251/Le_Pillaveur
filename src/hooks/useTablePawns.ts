"use client"

import { useMemo } from 'react'
import { useLocalPawnUnlocks } from '@/hooks/useLocalPawnUnlocks'
import type { LocalPawnUnlocks } from '@/lib/pawns/players'
import type { PawnLook } from '@/lib/pawns/look'
import { localTablePawns, onlineTablePawns, waitingTablePawns, type TablePawns } from '@/lib/table-pawns'

/*
 * Clé texte : les joueurs d'une partie changent d'objet à chaque coup
 * (positions, gorgées), leurs pions seulement quand la table change.
 */

type LocalRow = { id: string; preferences?: { pawn?: unknown } | null }

function useTablePawnsWith(players: readonly LocalRow[], unlocks: LocalPawnUnlocks): TablePawns {
  const key = JSON.stringify(players.map((p) => [p.id, p.preferences?.pawn ?? null]))
  return useMemo(() => {
    const rows = JSON.parse(key) as [string, unknown][]
    return localTablePawns(rows.map(([id, pawn]) => ({ id, preferences: { pawn } })), unlocks)
  }, [key, unlocks])
}

/** Pions d'une table locale : pièces débloquées par le compte connecté sur l'appareil, de base sans compte. */
export function useLocalTablePawns(players: readonly LocalRow[]): TablePawns {
  return useTablePawnsWith(players, useLocalPawnUnlocks())
}

/** Pions d'une table diffusée à la TV : le téléphone les a déjà ramenés à ce que chaque joueur peut porter. */
export function useCastTablePawns(players: readonly LocalRow[]): TablePawns {
  return useTablePawnsWith(players, 'as-is')
}

/** Pions d'une table en ligne (joueurs du moteur, préférences des membres de la salle). */
export function useOnlineTablePawns(
  players: readonly { id: string; name: string; isBot?: boolean }[],
  members: readonly { userId: string; preferences?: { pawn?: unknown } | null }[]
): TablePawns {
  const key = JSON.stringify(
    players.map((p) => [
      p.id,
      p.name,
      Boolean(p.isBot),
      p.isBot ? null : (members.find((m) => m.userId === p.id)?.preferences?.pawn ?? null),
    ])
  )
  return useMemo(() => {
    const rows = JSON.parse(key) as [string, string, boolean, unknown][]
    return onlineTablePawns(
      rows.map(([id, name, isBot]) => ({ id, name, isBot })),
      rows.map(([id, , , pawn]) => ({ userId: id, preferences: { pawn } }))
    )
  }, [key])
}

/** Pions d'une salle d'attente : ses membres, et ses bots désignés par leur numéro. */
export function useWaitingTablePawns(
  roomId: string,
  members: readonly { userId: string; displayName: string; preferences?: { pawn?: unknown } | null }[],
  bots: readonly number[]
): ReadonlyMap<string, PawnLook> {
  const key = JSON.stringify([members.map((m) => [m.userId, m.displayName, m.preferences?.pawn ?? null]), bots])
  return useMemo(() => {
    const [rows, seated] = JSON.parse(key) as [[string, string, unknown][], number[]]
    return waitingTablePawns(
      roomId,
      rows.map(([userId, displayName, pawn]) => ({ userId, displayName, preferences: { pawn } })),
      seated
    )
  }, [roomId, key])
}
