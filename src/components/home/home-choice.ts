export type HomePick = 'soiree' | 'libre'

export const HOME_PICK_KEY = 'lp-home-pick-v1'

/** Bornes de la bande du Mode Soirée, comme /soiree?joueurs= les relit (SoireeApp). */
export const SOIREE_PLAYERS = { min: 2, max: 12, initial: 4 } as const

export function parseHomePick(raw: unknown): HomePick | null {
  return raw === 'soiree' || raw === 'libre' ? raw : null
}

/**
 * Un compte dont la dernière partie était en ligne retrouve « Jeu libre » : le
 * Mode Soirée se joue autour d'un seul téléphone. Sinon, le dernier choix fait
 * sur cet appareil ; sinon rien, les deux cartes attendent.
 */
export function initialHomePick({
  playMode,
  stored,
}: {
  playMode: 'local' | 'online' | null
  stored: HomePick | null
}): HomePick | null {
  return playMode === 'online' ? 'libre' : stored
}
