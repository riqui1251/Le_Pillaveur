import type { UnlockContext } from '@/lib/online/cosmetics'
import { defaultPawnLook, gatePawnLook, samePawnLook, sanitizePawnLook, type PawnLook } from './look'

/**
 * Pièces qu'un joueur local peut porter : celles du compte connecté sur
 * l'appareil, `'free'` sans compte (pièces de base), `'as-is'` quand le pion a
 * déjà été contrôlé (diffusion vers la TV, compte encore en chargement : l'écran
 * « Mon pion » n'enregistre jamais une pièce verrouillée).
 */
export type LocalPawnUnlocks = UnlockContext | 'free' | 'as-is'

/** Pion choisi par un joueur local, ramené à ce qu'il peut porter ; null s'il n'en a pas choisi. */
export function localPlayerPawn(preferences: { pawn?: unknown } | null | undefined, unlocks: LocalPawnUnlocks = 'free'): PawnLook | null {
  const look = sanitizePawnLook(preferences?.pawn)
  if (!look) return null
  if (unlocks === 'as-is') return look
  return gatePawnLook(look, unlocks === 'free' ? null : unlocks)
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
  /** Pièces du pion de base que la table impose (les bots) ; les autres sont tirées de l'id. */
  parts?: Partial<PawnLook>
}

/**
 * Pions d'une table, dans l'ordre des sièges. Un joueur sans pion choisi reçoit
 * un pion de base tiré de son id, retiré tant qu'il double celui d'un autre :
 * 144 combinaisons gratuites, et à huit joueurs une collision arriverait encore
 * près d'une fois sur cinq. Les doublons qui restent (deux joueurs ont CHOISI le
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
    const draw = (seed: string): PawnLook => ({ ...defaultPawnLook(seed), ...seat.parts })
    let look = draw(seat.id)
    for (let k = 1; k < 64 && taken.some((other) => samePawnLook(other, look)); k++) {
      look = draw(`${seat.id}#${k}`)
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
