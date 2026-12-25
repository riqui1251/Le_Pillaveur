/**
 * La Rafale EN LIGNE : ce qu'un téléphone ou la TV reçoit, et les durées que le serveur
 * (server-adapter.ts, online-adapter.ts) et les écrans (RafaleOnline, TvRafale) partagent.
 */

import type { RafaleLabel } from './engine'
import type { RelayHop } from './relay'
import type { RafaleCard, RafaleRoundId, RafaleTablePlan } from './rounds'

export const RAFALE_ONLINE_MIN_PLAYERS = 2
export const RAFALE_ONLINE_MAX_PLAYERS = 12

/** Avant la première manche : tout le monde arrive sur la page, et pose le doigt sur son pion. */
export const RAFALE_READY_MS = 5_000
/** Le temps que la manche atteigne tous les téléphones : ils partent ensemble. */
export const RAFALE_LEAD_MS = 600
/** Une manche n'attend pas un téléphone muet plus longtemps que ça. */
export const RAFALE_POST_MS = 5_000
/** La même marge pour celui qui tient la patate : toute la table le regarde. */
export const RAFALE_RELAY_POST_MS = 4_000
/** L'explosion se voit avant les résultats. */
export const RAFALE_BLAST_MS = 1_500
export const RAFALE_REVEAL_MS = 7_000
/** Course des pions vers leurs points, au début de la révélation : rien n'annonce le dernier avant. */
export const RAFALE_REVEAL_RUN_MS = 1_800
/** Consigne la plus courte pour un téléphone qui arrive en retard. */
export const RAFALE_LATE_BRIEF_MS = 1_000

export type RafaleOnlinePhase = 'ready' | 'round' | 'reveal' | 'finished'

export type RafaleOnlinePlayer = { id: string; name: string; isBot: boolean; leftAt: number | null }

export type RafaleOnlinePlayerView = RafaleOnlinePlayer & {
  /** A envoyé sa manche (un bot est toujours prêt). */
  done: boolean
}

export type RafaleRankingRow = {
  playerId: string
  rank: number
  score: number
  /** Gorgées bues. */
  sips: number
  /** Manches où il a fait le meilleur score, ex æquo compris. */
  best: number
  won: boolean
}

export type RafaleRevealRow = {
  playerId: string
  points: number
  label: RafaleLabel
  best: boolean
  drinks: boolean
}

/** La bonne réponse, quand il y en a une. */
export type RafaleAnswer =
  | { t: 'glasses'; n: number }
  | { t: 'limit'; n: number }
  | { t: 'target'; seconds: number }
  | { t: 'card'; card: RafaleCard; up: boolean }

export type RafaleReveal = {
  /** Dans l'ordre de la table : chacun garde son couloir toute la partie. */
  rows: RafaleRevealRow[]
  answer: RafaleAnswer | null
}

/** La patate, pour tous les téléphones : son trajet, jamais ce qu'il reste de mèche. */
export type RafalePotatoView = {
  seq: number
  from: string | null
  hops: RelayHop[]
  holder: string | null
  boomed: string | null
  /** Mèche brûlée au départ du trajet, au dixième, 1 au plus : elle chauffe à vue d'œil. */
  heat: number
  /** Pour celui qui la tient seulement : le temps qu'il a, et vers qui elle partira. */
  hand: { leftMs: number; next: string | null } | null
}

export type RafaleClientView = {
  version: number
  phase: RafaleOnlinePhase
  phaseSeq: number
  phaseEndsAt: number | null
  phaseKey: string
  /** Heure du serveur à la dernière écriture : les téléphones y calent leur horloge. */
  at: number
  players: RafaleOnlinePlayerView[]
  rematchVotes: string[]
  /** Manche en cours, à partir de 0. */
  index: number
  total: number
  roundId: RafaleRoundId | null
  /** Pile Poil : la durée à viser, dans la consigne. */
  seconds: number | null
  /** Départ de l'épreuve, en heure du serveur. */
  playAt: number | null
  /** La manche tirée, pour le téléphone d'un joueur assis ; null pour la TV, un spectateur, ou la patate. */
  plan: RafaleTablePlan | null
  potato: RafalePotatoView | null
  reveal: RafaleReveal | null
  ranking: RafaleRankingRow[]
}

/** Les humains encore à table : on n'attend qu'eux. */
export function rafalePresentHumans<P extends { isBot: boolean; leftAt: number | null }>(players: readonly P[]): P[] {
  return players.filter((p) => !p.isBot && !p.leftAt)
}

/** Le total d'avant la manche révélée : la vue porte déjà ses points, l'écran les retire tant que les pions courent. */
export function rafaleScoreBefore(view: Pick<RafaleClientView, 'reveal' | 'ranking'>, playerId: string): number {
  const score = view.ranking.find((row) => row.playerId === playerId)?.score ?? 0
  return score - (view.reveal?.rows.find((row) => row.playerId === playerId)?.points ?? 0)
}

/** Le classement d'avant la manche révélée. Ex æquo dans l'ordre de la table : le leur trahirait la suite. */
export function rafaleRankingBefore(
  view: Pick<RafaleClientView, 'players' | 'reveal' | 'ranking'>
): Pick<RafaleRankingRow, 'playerId' | 'rank' | 'score'>[] {
  const rows = view.players.map(({ id }) => ({ playerId: id, score: rafaleScoreBefore(view, id) }))
  return rows
    .map((row) => ({ ...row, rank: 1 + rows.filter((other) => other.score > row.score).length }))
    .sort((a, b) => a.rank - b.rank)
}
