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

/** Un joueur croisé sur le site (classement, amis, discussion…), avec ce que l'écran sait de lui. */
export type Passerby = {
  userId: string
  name: string
  level?: number
  /** Toute sa tenue, quand le serveur l'a donnée. */
  look?: CornerLook
  /** Ses réglages, quand on les a : sans pion dedans, il n'en a jamais choisi. */
  preferences?: Preferences
  /** Son pion tel que l'écran le montre. */
  seen?: PawnLook
  /** Avec `look` : le pion que la table lui a tiré (voir CornerVisit). */
  drawnPawn?: PawnLook
}

/** De quoi ouvrir le coin d'un joueur croisé : ce qui manque arrive avec la réponse du serveur. */
export function visitOf({ userId, name, level, look, preferences, seen, drawnPawn }: Passerby): CornerVisit {
  if (look) return { userId, name, look, level, drawnPawn }
  const chosen = accountPawn(preferences)
  const pawn = chosen ?? seen ?? defaultPawnLook(name)
  return {
    userId,
    name,
    look: withVoice(cornerLookOf(preferences ?? {}, pawn), userId),
    level,
    drawnPawn: preferences && !chosen ? pawn : undefined,
  }
}

/** Chez qui passer, du plus proche au plus lointain. Personne n'est dans deux groupes. */
export const NEIGHBOUR_GROUPS = ['table', 'friends', 'recent', 'top'] as const
export type NeighbourGroup = (typeof NEIGHBOUR_GROUPS)[number]
export type Neighbour = { userId: string; name: string; level: number; look: CornerLook }
export type Neighbours = Record<NeighbourGroup, Neighbour[]>

/** Quelqu'un au hasard, plutôt que celui de chez qui on revient ; null quand il n'y a personne. */
export function drawNeighbour(people: Neighbours, last: string | null, random: () => number = Math.random): Neighbour | null {
  const all = NEIGHBOUR_GROUPS.flatMap((group) => people[group])
  const others = all.filter(({ userId }) => userId !== last)
  const pool = others.length > 0 ? others : all
  return pool[Math.floor(random() * pool.length)] ?? null
}

/** Le coin d'un joueur assis à la table. `seen` : son pion tel que la table le montre. */
export function memberVisit(
  { userId, displayName, preferences, level }: { userId: string; displayName: string; preferences: Preferences; level: number },
  seen?: PawnLook
): CornerVisit {
  return visitOf({ userId, name: displayName, preferences, level, seen })
}
