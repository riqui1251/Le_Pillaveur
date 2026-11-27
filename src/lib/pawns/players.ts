import { defaultPawnLook, gatePawnLook, samePawnLook, sanitizePawnLook, type PawnLook } from './look'

/** Pion choisi par un joueur local : pièces gratuites seulement ; null s'il n'en a pas choisi. */
export function localPlayerPawn(preferences: { pawn?: unknown } | null | undefined): PawnLook | null {
  const look = sanitizePawnLook(preferences?.pawn)
  return look ? gatePawnLook(look, null) : null
}

/** Pion choisi par un compte en ligne (contrôlé par le serveur à l'enregistrement) ; null s'il n'en a pas choisi. */
export function accountPawn(preferences: { pawn?: unknown } | null | undefined): PawnLook | null {
  return sanitizePawnLook(preferences?.pawn)
}

export type PawnSeat = {
  /** Identifiant stable du joueur (id local, id du compte ou du bot). */
  id: string
  /** Pion choisi, null pour un joueur qui n'en a pas choisi. */
  look: PawnLook | null
}

/**
 * Pions d'une table, dans l'ordre des sièges. Un joueur sans pion choisi reçoit
 * un pion de base tiré de son id, retiré tant qu'il double celui d'un autre :
 * 48 combinaisons gratuites, et dès huit joueurs une collision arrivait près
 * d'une fois sur deux. Les doublons qui restent (deux joueurs ont CHOISI le
 * même pion) sont rendus pour afficher leur initiale en plus de l'anneau.
 */
export function seatPawns(seats: readonly PawnSeat[]): { looks: Map<string, PawnLook>; duplicates: Set<string> } {
  const looks = new Map<string, PawnLook>()
  const taken: PawnLook[] = []
  for (const seat of seats) {
    if (seat.look) {
      looks.set(seat.id, seat.look)
      taken.push(seat.look)
    }
  }
  for (const seat of seats) {
    if (seat.look) continue
    let look = defaultPawnLook(seat.id)
    for (let k = 1; k < 64 && taken.some((other) => samePawnLook(other, look)); k++) {
      look = defaultPawnLook(`${seat.id}#${k}`)
    }
    looks.set(seat.id, look)
    taken.push(look)
  }
  const duplicates = new Set<string>()
  const entries = [...looks.entries()]
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      if (samePawnLook(entries[i][1], entries[j][1])) {
        duplicates.add(entries[i][0])
        duplicates.add(entries[j][0])
      }
    }
  }
  return { looks, duplicates }
}
