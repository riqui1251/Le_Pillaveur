import { isMoodId, type MoodId } from './index'
import { isTableWay, type TableWay } from './ways'

/**
 * Ce qui est ouvert sur le hub, écrit dans l'adresse : `?envie=oser` (les jeux
 * d'une envie), `?envie=oser&jeu=dilemmes` (l'affiche d'un de ses jeux),
 * `?jeu=quiz` (une affiche venue du dé ou de la liste complète),
 * `?jeu=purple&table=ici` (l'affiche demande qui joue), `?code=1` (« J'ai un
 * code »). Le bouton retour du téléphone referme donc l'écran du dessus au
 * lieu de quitter le hub.
 */
export type HubView = {
  mood: MoodId | null
  game: string | null
  /** Façon de jouer choisie sur l'affiche, dont on réunit la table. */
  way: TableWay | null
  code: boolean
}

export const HUB_CLOSED: HubView = { mood: null, game: null, way: null, code: false }

const MOOD_PARAM = 'envie'
const GAME_PARAM = 'jeu'
const WAY_PARAM = 'table'
const CODE_PARAM = 'code'

export function readHubView(params: { get: (name: string) => string | null }): HubView {
  const mood = params.get(MOOD_PARAM)
  const game = params.get(GAME_PARAM) || null
  const way = params.get(WAY_PARAM)
  return {
    mood: isMoodId(mood) ? mood : null,
    game,
    way: game && isTableWay(way) ? way : null,
    code: params.get(CODE_PARAM) === '1',
  }
}

/** `search` avec cette vue ouverte ; les autres paramètres (?solo=1, ?join=…) ne bougent pas. */
export function hubViewSearch(search: string, view: HubView): string {
  const params = new URLSearchParams(search)
  const write = (name: string, value: string | null) => (value ? params.set(name, value) : params.delete(name))
  write(MOOD_PARAM, view.mood)
  write(GAME_PARAM, view.game)
  write(WAY_PARAM, view.way)
  write(CODE_PARAM, view.code ? '1' : null)
  const query = params.toString()
  return query ? `?${query}` : ''
}

/** L'affiche d'un jeu, ouverte sur la question « qui joue » : là où renvoie une page de jeu sans joueurs. */
export function gameTableHref(gameId: string, way: TableWay = 'ici'): string {
  return `/jeux${hubViewSearch('', { ...HUB_CLOSED, game: gameId, way })}`
}

/**
 * L'écran juste derrière : le code et la table se referment sur ce qu'ils
 * couvrent, une affiche sur l'envie d'où elle vient, une envie sur le hub.
 */
export function parentHubView(view: HubView): HubView {
  if (view.code) return { ...view, code: false }
  if (view.way) return { ...view, way: null }
  return view.game ? { ...HUB_CLOSED, mood: view.mood } : HUB_CLOSED
}

export function sameHubView(a: HubView, b: HubView): boolean {
  return a.mood === b.mood && a.game === b.game && a.way === b.way && a.code === b.code
}
