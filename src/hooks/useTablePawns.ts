"use client"

import { useMemo } from 'react'
import { localTablePawns, onlineTablePawns, type TablePawns } from '@/lib/table-pawns'

/*
 * Clé texte : les joueurs d'une partie changent d'objet à chaque coup
 * (positions, gorgées), leurs pions seulement quand la table change.
 */

/** Pions d'une table locale, recalculés seulement quand la table ou un pion choisi change. */
export function useLocalTablePawns(players: readonly { id: string; preferences?: { pawn?: unknown } | null }[]): TablePawns {
  const key = JSON.stringify(players.map((p) => [p.id, p.preferences?.pawn ?? null]))
  return useMemo(() => {
    const rows = JSON.parse(key) as [string, unknown][]
    return localTablePawns(rows.map(([id, pawn]) => ({ id, preferences: { pawn } })))
  }, [key])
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
