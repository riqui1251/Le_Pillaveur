/**
 * L'heure du serveur, vue d'un téléphone : toute la table part au même moment, même si une horloge
 * retarde de dix secondes. Chaque vue porte l'heure de son écriture ; l'écart le plus court avec
 * l'heure d'arrivée est le bon, à un aller de réseau près.
 */

import { RAFALE_LATE_BRIEF_MS, RAFALE_LEAD_MS, RAFALE_REVEAL_MS, RAFALE_REVEAL_RUN_MS, type RafaleClientView } from './online-view'
import { rafalePlayMs, type RafaleRoundId, type RafaleTablePlan } from './rounds'
import { rafaleBriefMs, rafaleSettleMs } from './timing'

/** `sure` : l'écart vient d'une vue reçue en direct. */
export type ServerClock = { at: number; offsetMs: number; sure: boolean }

/** La première vue peut dater (page rechargée en pleine manche) : l'horloge du téléphone reste alors crue à ceci près. */
const FIRST_VIEW_MS = 1_500
/** Le résultat vu, le temps d'envoyer sa mesure avant que le serveur ferme la manche. */
const SEND_MARGIN_MS = 500

export function readServerClock(clock: ServerClock | null, at: number, now: number): ServerClock {
  const gap = now - at
  if (!clock) return { at, offsetMs: Math.min(gap, FIRST_VIEW_MS), sure: false }
  if (at === clock.at) return clock
  return { at, offsetMs: clock.sure ? Math.min(clock.offsetMs, gap) : gap, sure: true }
}

type RoundTimes = Pick<RafaleClientView, 'index' | 'playAt' | 'phaseEndsAt'>

/** La manche qui s'ouvre se fait attendre au plus ça : une horloge folle ne bloque pas la table. */
const longestWait = (index: number, id: RafaleRoundId) => rafaleBriefMs(index, id) + RAFALE_LEAD_MS

/** Dans combien de temps la patate part : une seule pour tout le monde, un écran en retard la prend en route. */
export function rafaleRelayDelay(view: Pick<RafaleClientView, 'index' | 'playAt'>, serverNow: number): number {
  return Math.min(longestWait(view.index, 'patate'), Math.max(0, (view.playAt ?? 0) - serverNow))
}

/** Ce que dure la course des pions vers leurs points ; rien pour un écran rouvert en pleine révélation. */
export function rafaleRunMs(view: Pick<RafaleClientView, 'phaseEndsAt'>, serverNow: number): number {
  const since = serverNow - ((view.phaseEndsAt ?? 0) - RAFALE_REVEAL_MS)
  return since > RAFALE_REVEAL_RUN_MS ? 0 : RAFALE_REVEAL_RUN_MS
}

/**
 * Dans combien de temps ce téléphone lance l'épreuve : avec les autres, ou un peu après s'il arrive
 * en retard, une consigne raccourcie devant les yeux. Null : la manche est trop avancée pour lui.
 */
export function rafaleStartDelay(view: RoundTimes, plan: RafaleTablePlan, serverNow: number): number | null {
  if (view.playAt === null || view.phaseEndsAt === null) return null
  const delay = Math.min(longestWait(view.index, plan.id), Math.max(RAFALE_LATE_BRIEF_MS, view.playAt - serverNow))
  const answered = serverNow + delay + rafalePlayMs(plan) + rafaleSettleMs(plan.id)
  return answered + SEND_MARGIN_MS <= view.phaseEndsAt ? delay : null
}
