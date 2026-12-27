import type { GameMeta } from '@/lib/games'

/**
 * Les deux façons de jouer : tout le monde autour de l'appareil qu'on a en
 * main (`ici`), ou chacun le sien avec une table en ligne (`chacun`). Personne
 * ne choisit un « mode » : la question ne se pose que devant un jeu qui existe
 * des deux façons, et l'affiche répond à la place du joueur pour les autres.
 */
export const TABLE_WAYS = ['ici', 'chacun'] as const
export type TableWay = (typeof TABLE_WAYS)[number]

export function isTableWay(value: unknown): value is TableWay {
  return (TABLE_WAYS as readonly unknown[]).includes(value)
}

/** Comment ce jeu se joue. Une table en ligne Sans alcool demande une version du jeu prête pour elle. */
export function waysToPlay(game: Pick<GameMeta, 'onlineReady' | 'onlineOnly' | 'softModeReady'>, soft: boolean): TableWay[] {
  const ways: TableWay[] = []
  if (!game.onlineOnly) ways.push('ici')
  if (game.onlineReady && (!soft || game.softModeReady)) ways.push('chacun')
  return ways
}

/**
 * Faut-il réunir une table avant d'entrer ? Pas autour d'un seul appareil pour
 * La Rafale, qui s'y joue seul, ni pour Le Doigt du Destin, qui compte les doigts.
 */
export function asksWho(game: Pick<GameMeta, 'soloRanked' | 'nameless'>, way: TableWay): boolean {
  return way === 'chacun' || (!game.soloRanked && !game.nameless)
}

/** Effectif d'une table ; `max` absent : pas de vrai plafond. */
export type Seats = { min: number; max?: number }

/** Au-delà, un maximum n'est plus une information : « Dès 3 joueurs ». */
const NO_REAL_MAX = 20

type SeatMeta = Pick<GameMeta, 'minPlayers' | 'maxPlayers' | 'localMinPlayers' | 'localMaxPlayers' | 'soloRanked'>

/** À combien on y joue de cette façon-là. */
export function seatsFor(game: SeatMeta, way: TableWay): Seats {
  if (way === 'ici' && game.soloRanked) return { min: 1, max: 1 }
  const [min, max] =
    way === 'ici' ? [game.localMinPlayers ?? game.minPlayers, game.localMaxPlayers] : [game.minPlayers, game.maxPlayers]
  return { min: min ?? 2, max: max !== undefined && max < NO_REAL_MAX ? max : undefined }
}

/**
 * À combien on y joue, toutes façons confondues : ce que dit l'affiche. Un jeu
 * en ligne donne ses vraies bornes ; autour d'un seul appareil, il n'y a pas de
 * plafond à annoncer, seulement un minimum.
 */
export function seatsOf(game: SeatMeta, ways: readonly TableWay[]): Seats {
  const online = ways.includes('chacun') ? seatsFor(game, 'chacun') : null
  if (!ways.includes('ici')) return online ?? seatsFor(game, 'chacun')
  const here = seatsFor(game, 'ici')
  return online ? { min: Math.min(here.min, online.min), max: online.max } : here
}
