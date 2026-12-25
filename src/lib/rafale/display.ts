/** Ce que l'écran de La Rafale lit dans l'état du moteur : l'apparence de chaque pion, le ballon. */

import type { RafaleLabel, RafaleState, RafaleTone } from './engine'
import { isMiniPlan } from './mini'

/**
 * Le bouton de chaque place. En série solo : le joueur, puis les trois bots. En ligne : dans l'ordre de
 * la table, les mêmes sur tous les téléphones et à la télé. Aucun vert : ils sont posés sur le feutre.
 */
export const RAFALE_SEAT_COLORS = [
  '#E5533D',
  '#5B86E5',
  '#F0C35F',
  '#9B6BE8',
  '#EE8FB4',
  '#52B9CF',
  '#D98A3D',
  '#F3EAD3',
  '#C2477F',
  '#8C95A6',
  '#A8703F',
  '#B9A4F2',
] as const

export type RafaleSeatView = {
  label: RafaleLabel | null
  tone: RafaleTone
  /** Pion couché. */
  down: boolean
  /** Il tient la patate. */
  glow: boolean
  /** Toucher bien reçu. */
  ok: boolean
}

const BLANK: RafaleSeatView = { label: null, tone: 'neutral', down: false, glow: false, ok: false }

/** `seat` : 0 pour le joueur, 1 à 3 pour les bots. */
export function rafaleSeatView(state: RafaleState, seat: number): RafaleSeatView {
  const me = seat === 0
  if (state.phase === 'gather') return { ...BLANK, ok: me && state.readyAt !== null }
  if ((state.phase === 'settle' || state.phase === 'verdict') && state.result) return { ...BLANK, ...state.result.seats[seat] }
  const { round } = state
  // Un mini-jeu montre tout dans sa scène.
  if (state.phase !== 'play' || !round || isMiniPlan(round)) return BLANK
  switch (round.id) {
    case 'degaine':
    case 'trois': {
      const tap = round.taps[seat]
      if (!tap) return BLANK
      return tap.rt === null
        ? { ...BLANK, label: { t: 'early' }, tone: 'bad', down: true }
        : { ...BLANK, label: { t: 'seconds', ms: tap.rt } }
    }
    case 'patate':
      return {
        ...BLANK,
        glow: round.flight === null && round.route[round.step] === seat,
        ...(me && round.hasty ? { label: { t: 'early' }, tone: 'bad' } : {}),
      }
    case 'ballon':
      return round.pumps[seat] ? { ...BLANK, label: { t: 'count', n: round.pumps[seat] } } : BLANK
    case 'hilo':
      return !me || round.vote === null ? BLANK : { ...BLANK, label: { t: round.vote ? 'higher' : 'lower' } }
    case 'compte':
      return { ...BLANK, ok: me && round.taps > 0 }
    // Pile Poil et le Doigt du Destin s'arrêtent au premier toucher ; la course se lit sur la piste.
    case 'pile':
    case 'rien':
    case 'coups':
      return BLANK
  }
}

/** Ballon : un quart de sa taille au départ, pleine taille juste avant d'éclater. */
export function balloonScale(fill: number): number {
  return 0.3 + 0.7 * Math.pow(Math.min(1, Math.max(0, fill)), 0.75)
}

/** Au-delà, le ballon tremble : le seul indice. */
export const BALLOON_SHAKES_AT = 0.72
