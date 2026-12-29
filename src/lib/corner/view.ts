import type { AchievementType } from '@/lib/online/achievements'
import { SAME_MATCH_WINDOW_MS } from '@/lib/online/match-history'
import { parisDayString } from '@/lib/paris-time'
import type { CornerLook } from './characters'
import type { CornerState } from './corner'
import type { NoteCode } from './notes'
import type { WallId } from './walls'

/**
 * Ce que l'API rend d'un coin, et les calculs purs derrière. Un coin visité ne
 * dit que ce qui se voit dans la pièce : ni e-mail, ni code de compte, ni XP
 * exacte, ni réglages rangés.
 */

export type CornerRecord = {
  games: number
  wins: number
  /** Semaines d'affilée, 0 si la semaine en cours n'a pas encore de partie. */
  streak: number
  favorite: { gameId: string; games: number; wins: number } | null
}

export type CornerNoteView = { authorId: string; name: string; look: CornerLook; code: NoteCode; at: string }

/** Son propre coin : l'état entier, à régler. */
export type OwnCornerView = {
  mine: true
  userId: string
  name: string
  role: string
  xp: number
  grantedKeys: string[]
  look: CornerLook
  corner: CornerState
  /** Du plus récent au plus ancien. */
  earned: AchievementType[]
  record: CornerRecord
  notes: CornerNoteView[]
}

/** Le coin d'un autre : la pièce telle qu'elle est, et ce qui les lie. */
export type VisitCornerView = {
  mine: false
  userId: string
  name: string
  role: string
  level: number
  look: CornerLook
  who: string
  retouched: boolean
  wall: WallId
  lampOff: boolean
  shelf: { id: string; look: CornerLook }[]
  frames: AchievementType[]
  record: CornerRecord
  together: Together
  /** Le mot que j'ai laissé ici, s'il y est encore. */
  leftNote: NoteCode | null
}

export type CornerView = OwnCornerView | VisitCornerView

export type Together = {
  /** Soirées passées à la même table. */
  evenings: number
  games: number
  /** Parties gagnées par l'un et perdues par l'autre. */
  mine: number
  theirs: number
}

export const NEVER_TOGETHER: Together = { evenings: 0, games: 0, mine: 0, theirs: 0 }

export type SharedMatchRow = { roomId: string; gameId: string; userId: string; outcome: string; finishedAt: Date }

/** Une partie finie à 2 h du matin est encore de la soirée d'avant. */
const NIGHT_MS = 6 * 60 * 60 * 1000

/**
 * Ce que deux joueurs ont vécu ensemble, d'après leurs lignes de résultat. La
 * même partie : même salle, même jeu, fins à la fenêtre près (voir
 * match-history.ts). Fonction pure.
 */
export function togetherOf(rows: readonly SharedMatchRow[], me: string, them: string): Together {
  const theirs = new Map<string, SharedMatchRow[]>()
  for (const row of rows) {
    if (row.userId !== them) continue
    const table = `${row.roomId} ${row.gameId}`
    const list = theirs.get(table)
    if (list) list.push(row)
    else theirs.set(table, [row])
  }

  const total = { ...NEVER_TOGETHER }
  const evenings = new Set<string>()
  for (const row of rows) {
    if (row.userId !== me) continue
    const end = row.finishedAt.getTime()
    const other = theirs
      .get(`${row.roomId} ${row.gameId}`)
      ?.find((candidate) => Math.abs(candidate.finishedAt.getTime() - end) <= SAME_MATCH_WINDOW_MS)
    if (!other) continue
    total.games += 1
    evenings.add(parisDayString(new Date(end - NIGHT_MS)))
    if (row.outcome === 'win' && other.outcome !== 'win') total.mine += 1
    if (row.outcome !== 'win' && other.outcome === 'win') total.theirs += 1
  }
  return { ...total, evenings: evenings.size }
}
