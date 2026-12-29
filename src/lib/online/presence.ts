import { randomBytes } from 'crypto'
import { PRESENCE_BEAT_MS } from '@/hooks/table-presence'

/**
 * Qui est encore là, à chaque table (mono-instance, en mémoire comme le bus
 * temps réel). Un siège naît avec le flux de la salle, qui lui donne son
 * jeton ; la page bat ensuite toutes les PRESENCE_BEAT_MS.
 *
 * Trois silences à ne pas confondre :
 *  - la coupure (plus aucun battement, ou page fermée) : le joueur est PERDU,
 *    reconnect-pause.ts met la partie en pause ;
 *  - la page cachée (écran verrouillé, autre appli), qui prévient en partant :
 *    il reste à table, la règle d'inactivité (replacement.ts) s'applique ;
 *  - l'onglet d'avant cette version, qui ne bat jamais : jamais déclaré perdu.
 *
 * Mémoire seule : un battement ne coûte ni session ni requête en base.
 */

/** Sans nouvelle depuis ce délai : deux battements manqués, plus une marge. */
export const SILENT_LOST_MS = 2 * PRESENCE_BEAT_MS + 2_000

/**
 * Page fermée ou flux tous coupés : perdu plus vite, mais plus d'un battement
 * après, pour qu'un autre onglet (ou la page qui se recharge) ait parlé.
 */
export const BROKEN_LOST_MS = PRESENCE_BEAT_MS + 1_000

/** Siège oublié : plus de flux ni de nouvelle depuis ce délai. */
const SEAT_TTL_MS = 10 * 60_000

/** Pauses accordées à un joueur par fenêtre glissante : au-delà, la table n'attend plus. */
export const PAUSES_PER_PLAYER = 3
export const PAUSE_QUOTA_WINDOW_MS = 10 * 60_000

/** `here` : page visible. `away` : elle se cache. `closing` : elle s'en va. */
export type SeatSignal = 'here' | 'away' | 'closing'

type Seat = {
  token: string
  /** Flux ouverts par ce compte à cette table, tous onglets confondus. */
  streams: number
  lastContactAt: number
  /** Coupure franche, sans nouvelle depuis. */
  brokenAt: number | null
  away: boolean
  /** A déjà battu dans cette partie. */
  tracked: boolean
  lost: boolean
  /** Son prochain battement vérifie en base s'il a une place à reprendre. */
  checkReturn: boolean
  pausedAt: number[]
}

type Tables = Map<string, Map<string, Seat>>

const holder = globalThis as unknown as { __lpSeats?: Tables }
const tables = (holder.__lpSeats ??= new Map())

const seatOf = (roomId: string, userId: string): Seat | undefined => tables.get(roomId)?.get(userId)

/** Un flux de la salle s'ouvre : jeton du siège, et de quoi le relâcher à la fermeture. */
export function openSeat(
  roomId: string,
  userId: string,
  now: number = Date.now()
): { token: string; release: () => void } {
  const seats = tables.get(roomId) ?? new Map<string, Seat>()
  tables.set(roomId, seats)
  const seat: Seat = seats.get(userId) ?? {
    token: randomBytes(12).toString('base64url'),
    streams: 0,
    lastContactAt: now,
    brokenAt: null,
    away: false,
    tracked: false,
    lost: false,
    checkReturn: true,
    pausedAt: [],
  }
  seats.set(userId, seat)
  seat.streams += 1
  seat.brokenAt = null
  return {
    token: seat.token,
    release: () => {
      seat.streams -= 1
      if (seat.streams === 0) seat.brokenAt = Date.now()
    },
  }
}

/**
 * Battement reçu. `returned` : il était perdu, le revoilà ; `check` : une place
 * est peut-être à reprendre. Null si le jeton n'est d'aucun siège (serveur
 * redémarré, table quittée) : la page attend celui de son prochain flux.
 */
export function beatSeat(
  roomId: string,
  token: string,
  signal: SeatSignal,
  now: number = Date.now()
): { userId: string; returned: boolean; check: boolean } | null {
  for (const [userId, seat] of tables.get(roomId) ?? []) {
    if (seat.token !== token) continue
    seat.lastContactAt = now
    seat.brokenAt = signal === 'closing' ? now : null
    if (signal !== 'here') {
      // Cachée puis fermée : l'écran ne reviendra pas de lui-même, c'est une coupure.
      seat.away = signal === 'away'
      return { userId, returned: false, check: false }
    }
    const result = { userId, returned: seat.lost, check: seat.checkReturn }
    Object.assign(seat, { away: false, tracked: true, lost: false, checkReturn: false })
    return result
  }
  return null
}

/**
 * Le joueur vient d'agir : il est joignable. Rien de plus, car un onglet caché
 * envoie encore des ticks de service sans que personne le regarde.
 */
export function noteSeatContact(roomId: string, userId: string, now: number = Date.now()): void {
  const seat = seatOf(roomId, userId)
  if (seat) Object.assign(seat, { lastContactAt: now, brokenAt: null })
}

/** Déclare perdus les sièges silencieux, et rend ceux qui viennent de l'être. */
export function sweepSeats(now: number = Date.now()): { roomId: string; userId: string }[] {
  const lost: { roomId: string; userId: string }[] = []
  for (const [roomId, seats] of tables) {
    for (const [userId, seat] of seats) {
      if (seat.streams === 0 && now - seat.lastContactAt >= SEAT_TTL_MS) {
        seats.delete(userId)
        continue
      }
      if (!seat.tracked || seat.away || seat.lost) continue
      const silent = now - seat.lastContactAt >= SILENT_LOST_MS
      const broken = seat.brokenAt !== null && now - seat.brokenAt >= BROKEN_LOST_MS
      if (!silent && !broken) continue
      seat.lost = true
      lost.push({ roomId, userId })
    }
    if (seats.size === 0) tables.delete(roomId)
  }
  return lost
}

/**
 * Le serveur vient de se figer `ms` millisecondes : les battements de ce temps
 * attendent encore dans sa file, personne n'est en retard.
 */
export function forgiveSilence(ms: number): void {
  for (const seats of tables.values()) {
    for (const seat of seats.values()) {
      seat.lastContactAt += ms
      if (seat.brokenAt !== null) seat.brokenAt += ms
    }
  }
}

export function lostSeats(roomId: string): string[] {
  return [...(tables.get(roomId) ?? [])].filter(([, seat]) => seat.lost).map(([userId]) => userId)
}

export function isSeatLost(roomId: string, userId: string): boolean {
  return seatOf(roomId, userId)?.lost === true
}

/** Décompte une pause à ce joueur ; faux s'il a épuisé les siennes. */
export function spendPause(roomId: string, userId: string, now: number = Date.now()): boolean {
  const seat = seatOf(roomId, userId)
  if (!seat) return false
  const recent = seat.pausedAt.filter((at) => now - at < PAUSE_QUOTA_WINDOW_MS)
  const allowed = recent.length < PAUSES_PER_PLAYER
  seat.pausedAt = allowed ? [...recent, now] : recent
  return allowed
}

/** La table ne l'attend plus : sa place se reprend à son prochain battement. */
export function expectReturn(roomId: string, userId: string): void {
  const seat = seatOf(roomId, userId)
  if (seat) seat.checkReturn = true
}

/** Il a quitté la table : son départ n'est pas une coupure. */
export function forgetSeat(roomId: string, userId: string): void {
  tables.get(roomId)?.delete(userId)
}

/** Nouvelle partie : personne n'est encore perdu, chacun repart avec ses pauses. */
export function settleSeats(roomId: string, now: number = Date.now()): void {
  for (const seat of tables.get(roomId)?.values() ?? []) {
    Object.assign(seat, { lastContactAt: now, brokenAt: null, lost: false, checkReturn: false, pausedAt: [] })
  }
}

/** Retour au salon : on n'y bat plus, le silence n'y veut rien dire. */
export function standSeats(roomId: string): void {
  for (const seat of tables.get(roomId)?.values() ?? []) Object.assign(seat, { tracked: false, lost: false })
}

/** Au moins un siège à surveiller ? */
export function anySeat(): boolean {
  return tables.size > 0
}

/** Remise à zéro, réservée aux tests. */
export function clearSeats(): void {
  tables.clear()
}
