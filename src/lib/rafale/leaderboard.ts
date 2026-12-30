import type { PawnLook } from '@/lib/pawns/look'

/** Contrat du classement de La Rafale entre les routes /api/rafale et les écrans. Sans dépendance serveur. */

export const RAFALE_BOARD_TOP = 10

/** 'week' : la série en cours ; 'all' : le record de chacun, toutes séries confondues. */
export type RafaleBoardPeriod = 'week' | 'all'

export type RafaleBoardRow = {
  position: number
  points: number
  /** Le compte, pour passer dans son coin ; null, comme le pseudo : le lecteur n'est pas connecté. */
  userId: string | null
  name: string | null
  /** Pion du joueur, null quand son pseudo est masqué. */
  pawn: PawnLook | null
  me: boolean
}

export type RafaleBoard = {
  period: RafaleBoardPeriod
  /** Semaine en cours : clé (date du jeudi) et instant où la série change. */
  week: string
  endsAt: number
  total: number
  top: RafaleBoardRow[]
  /** Ma ligne avec sa vraie position, même quand elle est dans le top. */
  me: RafaleBoardRow | null
  signedIn: boolean
}

/** Départ d'une série : la graine dont sortent les huit manches, et le jeton qui prouve son heure de départ. */
export type RafaleRun = { week: string; endsAt: number; seed: string; token: string }

export type RafaleScoreResponse = {
  points: number
  /** Mon meilleur score sur cette série, celui qui compte au classement. */
  best: number
  improved: boolean
  board: RafaleBoard
}
