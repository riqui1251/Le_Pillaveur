/** Les places d'une table en ligne : le même pion et la même couleur sur tous les téléphones et à la télé. */

import type { PawnLook } from '@/lib/pawns/look'
import { tablePawnOf, type TablePawns } from '@/lib/table-pawns'
import { RAFALE_BOT_PAWNS } from './bots'
import { RAFALE_SEAT_COLORS } from './display'
import type { RafaleOnlinePlayerView } from './online-view'

export type RafaleTableSeat = {
  id: string
  name: string
  color: string
  look: PawnLook
  /** A quitté la table. */
  away: boolean
  /** A envoyé sa manche. */
  done: boolean
}

export function rafaleTableSeats(players: readonly RafaleOnlinePlayerView[], pawns: TablePawns): RafaleTableSeat[] {
  return players.map(({ id, name, isBot, leftAt, done }, i) => {
    const { look } = tablePawnOf(pawns, id, name)
    const costume = isBot ? RAFALE_BOT_PAWNS[name] : undefined
    return {
      id,
      name,
      color: RAFALE_SEAT_COLORS[i % RAFALE_SEAT_COLORS.length],
      look: costume ? { ...costume, style: look.style } : look,
      away: leftAt !== null,
      done,
    }
  })
}
