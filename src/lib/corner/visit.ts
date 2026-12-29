import { accountPawn } from '@/lib/pawns/players'
import { defaultPawnLook, type PawnLook } from '@/lib/pawns/look'
import { withVoice, type CornerLook } from './characters'
import { cornerLookOf } from './corner'

/** Celui chez qui on passe : ce qu'on sait déjà de lui, montré tout de suite, avant la réponse du serveur. */
export type CornerVisit = {
  userId: string
  name: string
  look: CornerLook
  level?: number
  /** Il n'a jamais choisi de pion : celui que la table lui a tiré, à garder d'un écran à l'autre. */
  drawnPawn?: PawnLook
}

type Preferences = Parameters<typeof cornerLookOf>[0]

/** Ce que porte le compte connecté ; sans pion choisi, celui que les tables lui tirent de son nom. */
export function accountLook(account: { id: string; displayName: string; onlinePreferences?: Preferences }): CornerLook {
  const preferences = account.onlinePreferences ?? {}
  return withVoice(cornerLookOf(preferences, accountPawn(preferences) ?? defaultPawnLook(account.displayName)), account.id)
}

/** Le coin d'un joueur assis à la table. `seen` : son pion tel que la table le montre. */
export function memberVisit(
  member: { userId: string; displayName: string; preferences: Preferences; level: number },
  seen?: PawnLook
): CornerVisit {
  const chosen = accountPawn(member.preferences)
  const drawn = chosen ? undefined : (seen ?? defaultPawnLook(member.displayName))
  return {
    userId: member.userId,
    name: member.displayName,
    look: withVoice(cornerLookOf(member.preferences, chosen ?? drawn), member.userId),
    level: member.level,
    drawnPawn: drawn,
  }
}
