import { describe, expect, it } from 'vitest'
import { PAWN_STYLES } from '@/lib/pawns/catalog'
import type { PawnLook } from '@/lib/pawns/look'
import { onlineTablePawns } from '@/lib/table-pawns'
import { RAFALE_BOT_PAWNS } from './bots'
import type { RafaleOnlinePlayerView } from './online-view'
import { rafaleTableSeats } from './table-seats'

const LOOK: PawnLook = { style: 'email', shape: 'cavalier', finish: 'rouge', hat: 'beret', acc: 'noeud', base: 'jeton', trail: 'confettis', win: 'toupie' }
const player = (id: string, name: string, isBot = false): RafaleOnlinePlayerView => ({ id, name, isBot, leftAt: null, done: false })
const PLAYERS = [player('ck-alice', 'Alice'), player('bot-1', 'Raoul', true), player('bot-2', 'Ginette', true), player('bot-3', 'Roger', true)]
const seats = (players = PLAYERS) => rafaleTableSeats(players, onlineTablePawns(players, [{ userId: 'ck-alice', preferences: { pawn: LOOK } }]))

describe('les places d’une table de La Rafale', () => {
  it('chaque bot garde son costume, et les trois styles sont à la table', () => {
    const [me, ...bots] = seats()
    expect(me.look).toEqual(LOOK)
    for (const { name, look } of bots) expect({ ...look, style: '' }, name).toEqual({ ...RAFALE_BOT_PAWNS[name], style: '' })
    expect(new Set(bots.map((bot) => bot.look.style))).toEqual(new Set(PAWN_STYLES))
  })

  it('un humain qui s’appelle comme un personnage garde son pion', () => {
    const players = [player('ck-alice', 'Raoul'), ...PLAYERS.slice(1)]
    expect(seats(players)[0].look).toEqual(LOOK)
  })
})
