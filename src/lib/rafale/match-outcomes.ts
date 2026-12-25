import type { MatchOutcome } from '@/lib/online/match-results'
import { rafaleRanking, type RafaleOnlineState } from './server-adapter'

/** Issue d'une partie en ligne pour le classement et l'XP : le rang au total des huit manches. */
export function rafaleMatchOutcomes(state: unknown): MatchOutcome[] {
  const s = state as RafaleOnlineState
  const rows = new Map(rafaleRanking(s).map((row) => [row.playerId, row]))
  return s.players.map((p) => {
    const row = rows.get(p.id)
    return { playerId: p.id, isBot: p.isBot, won: Boolean(row?.won), rank: row?.rank }
  })
}
