import type { GameAdapter, ServiceTick } from '@/lib/online/game-adapters'
import { phaseKey } from '@/lib/online/phase-clock'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { humanDrinkTally } from '@/lib/online/drink-tally'
import { shiftAt, shiftPhaseClock } from '@/lib/online/game-pause'
import { RAFALE_ONLINE_MAX_PLAYERS, RAFALE_ONLINE_MIN_PLAYERS, rafalePresentHumans } from './online-view'
import {
  applyRafaleRoomAction,
  convertRafalePlayerToBot,
  isRafaleHoldMs,
  markRafalePlayerLeft,
  parseRafaleOnlineState,
  rafaleClientViewJson,
  rafaleSpectatorViewJson,
  rejoinRafalePlayer,
  serializeRafaleOnlineState,
  toRafaleClientView,
  type RafaleOnlineState,
  type RafaleRoomActionInput,
} from './server-adapter'

/** Entrée du registre des jeux en ligne (src/lib/online/game-adapters.ts) pour La Rafale. */

/** Courses attendues entre arbitres et téléphones : 409, muettes côté client. */
const CONFLICTS: ReadonlySet<string> = new Set([
  'NOTHING_TO_REPLACE',
  'NOT_EXPIRED',
  'PHASE_CHANGED',
  'NO_DEADLINE',
  'NOTHING_TO_ADVANCE',
  // Mesure ou patate arrivée juste après la fin de la manche, ou envoyée deux fois.
  'WRONG_PHASE',
  'ALREADY_ANSWERED',
])

const isIndex = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0

function inputOf(body: Record<string, unknown>): RafaleRoomActionInput | null {
  switch (body.action) {
    case 'measure':
      return isIndex(body.index) ? { type: 'measure', index: body.index, measure: body.measure } : null
    case 'pass':
      return isIndex(body.index) && isIndex(body.seq) && isRafaleHoldMs(body.ms) && typeof body.boom === 'boolean'
        ? { type: 'pass', index: body.index, seq: body.seq, ms: body.ms, boom: body.boom }
        : null
    case 'advance':
      return typeof body.phaseKey === 'string' ? { type: 'advance', phaseKey: body.phaseKey } : null
    case 'replace-left':
      return { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    default:
      return null
  }
}

export const rafaleAdapter: GameAdapter = {
  // Tout le monde joue en même temps ; avec l'option bots du lobby, un joueur
  // seul peut lancer (buildRafaleOnlineState comble jusqu'à 2).
  minPlayers: RAFALE_ONLINE_MIN_PLAYERS,
  maxPlayers: RAFALE_ONLINE_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseRafaleOnlineState(json),
  serialize: (state) => serializeRafaleOnlineState(state as RafaleOnlineState),
  applyAction(rawState, userId, body) {
    const input = inputOf(body)
    if (!input) return { ok: false, error: 'invalid_action', status: 400 }
    const result = applyRafaleRoomAction(rawState as RafaleOnlineState, userId, input)
    if (result.ok) return { ok: true, state: result.state }
    if (result.error === 'BAD_MEASURE') return { ok: false, error: 'invalid_action', status: 400 }
    return { ok: false, error: result.error, status: CONFLICTS.has(result.error) ? 409 : 403 }
  },
  convertToBot: (state, userId) => convertRafalePlayerToBot(state as RafaleOnlineState, userId),
  isFinished: (state) => (state as RafaleOnlineState).phase === 'finished',
  drinkTally(rawState) {
    const state = rawState as RafaleOnlineState
    return humanDrinkTally(state.players, (p) => state.sips[p.id])
  },
  // Manches simultanées : personne « au tour ». Celui qui tient la patate a sa
  // propre échéance, trois secondes et la marge du réseau : pas d'anti-AFK.
  currentActorId: () => null,
  clientViewJson: (state, viewerId) => rafaleClientViewJson(state as RafaleOnlineState, viewerId),
  spectatorViewJson: (state) => rafaleSpectatorViewJson(state as RafaleOnlineState),
  actionResponse: (state, viewerId) => ({
    view: toRafaleClientView(state as RafaleOnlineState, viewerId),
    viewJson: rafaleClientViewJson(state as RafaleOnlineState, viewerId),
  }),
  markLeft: (state, userId, at) => markRafalePlayerLeft(state as RafaleOnlineState, userId, at),
  rejoin: (state, userId) => rejoinRafalePlayer(state as RafaleOnlineState, userId),
  pause: {
    awaits: () => false,
    // La patate relance `round` à chaque passage, au sein de la même manche.
    opensRound: (before, after) =>
      (after as RafaleOnlineState).phase === 'round' && (before as RafaleOnlineState).phase !== 'round',
    // `at` est l'heure du serveur à l'écriture : les téléphones y calent leur horloge.
    shiftClock(rawState, ms, now) {
      const state = rawState as RafaleOnlineState
      return { ...shiftPhaseClock(state, ms), playAt: shiftAt(state.playAt, ms), at: now }
    },
  },
  // Les bots jouent au moment de la révélation : il n'y a que des échéances à
  // honorer, et seulement tant qu'un humain est à table.
  serviceTick(rawState): ServiceTick | null {
    const state = rawState as RafaleOnlineState
    if (state.phaseEndsAt === null || rafalePresentHumans(state.players).length === 0) return null
    return { body: { action: 'advance', phaseKey: phaseKey(state) }, dueAt: state.phaseEndsAt }
  },
}
