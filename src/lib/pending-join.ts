/**
 * Le code d'une table qu'on n'a pas encore pu rejoindre. Un lien ou un QR amène
 * souvent quelqu'un sans compte : le code l'attend ici le temps d'un détour par
 * l'inscription, et le hub le consomme à son retour.
 */

const PENDING_JOIN_KEY = 'lp-pending-join'

export const ROOM_CODE_LENGTH = 6

/** Ce qu'on a tapé ou collé, ramené aux caractères d'un code (« k7p 2qm » → « K7P2QM »). */
export function typedRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH)
}

/** Un code entier, ou null. */
export function parseRoomCode(raw: string | null | undefined): string | null {
  const code = raw?.trim().toUpperCase() ?? ''
  return /^[A-Z0-9]{6}$/.test(code) ? code : null
}

export function readPendingJoin(): string | null {
  try {
    return parseRoomCode(window.localStorage.getItem(PENDING_JOIN_KEY))
  } catch {
    return null
  }
}

export function notePendingJoin(code: string): void {
  try {
    window.localStorage.setItem(PENDING_JOIN_KEY, code)
  } catch {
    // Stockage indisponible : le code ne survivra pas à l'inscription.
  }
}

export function clearPendingJoin(): void {
  try {
    window.localStorage.removeItem(PENDING_JOIN_KEY)
  } catch {
    // Rien à nettoyer.
  }
}
