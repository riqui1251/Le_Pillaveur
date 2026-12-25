import { MINI_REVEAL_MS, isMiniId } from './mini'
import { rafaleSpeed, type RafaleRoundId } from './rounds'

/** Rythme de La Rafale, hors épreuves : ce qui se lit entre deux manches. En ms. */

/** Le pion est touché : un temps pour voir que c'est parti. */
export const RAFALE_GATHER_HOLD_MS = 350
export const RAFALE_BEATS = 3
export const RAFALE_BEAT_MS = 560
/** Les points, et la ligne qui les explique. */
export const RAFALE_VERDICT_MS = 1_400

/**
 * La consigne se lit en deux secondes au début, un peu moins quand on a pris le rythme. Un mini-jeu a
 * son propre geste : la main qui le montre demande un peu plus.
 */
export function rafaleBriefMs(index: number, id: RafaleRoundId): number {
  const [least, spare] = isMiniId(id) ? [1_650, 700] : [1_500, 500]
  return Math.round(least + spare * rafaleSpeed(index))
}

/** Le résultat se voit d'abord sur les pions ; la bonne réponse de Hi-Lo et de Vue de Nez se lit plus longtemps, un mini-jeu finit sa scène. */
export function rafaleSettleMs(id: RafaleRoundId): number {
  if (isMiniId(id)) return MINI_REVEAL_MS[id]
  return id === 'hilo' || id === 'compte' ? 700 : 300
}
