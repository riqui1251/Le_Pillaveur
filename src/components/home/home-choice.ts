export type HomePick = 'soiree' | 'rafale' | 'libre'

export const HOME_PICK_KEY = 'lp-home-pick-v1'

/** `/?carte=rafale` : l'accueil s'ouvre sur cette carte. */
export const HOME_PICK_PARAM = 'carte'

export const homePickHref = (pick: HomePick) => `/?${HOME_PICK_PARAM}=${pick}`

/** Bornes de la bande du Mode Soirée, comme /soiree?joueurs= les relit (SoireeApp). */
export const SOIREE_PLAYERS = { min: 2, max: 12, initial: 4 } as const

export function parseHomePick(raw: unknown): HomePick | null {
  return raw === 'soiree' || raw === 'rafale' || raw === 'libre' ? raw : null
}

/** Les cartes de la main, dans l'ordre. */
export function homeCards(rafale: boolean): HomePick[] {
  return rafale ? ['soiree', 'rafale', 'libre'] : ['soiree', 'libre']
}

/** La carte devant tant que personne n'a choisi. */
export const DEFAULT_HOME_PICK: HomePick = 'rafale'

/**
 * Un compte dont la dernière partie était en ligne retrouve « Jeu libre » : le
 * Mode Soirée se joue autour d'un seul téléphone. Sinon, le dernier choix fait
 * sur cet appareil ; sinon La Rafale.
 */
export function initialHomePick({
  playMode,
  stored,
}: {
  playMode: 'local' | 'online' | null
  stored: HomePick | null
}): HomePick {
  return playMode === 'online' ? 'libre' : stored ?? DEFAULT_HOME_PICK
}
