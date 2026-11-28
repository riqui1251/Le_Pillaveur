/**
 * Passage à la version déployée d'une page restée ouverte.
 *
 * Après un déploiement, le service worker neuf prend la main sur les pages
 * ouvertes (skipWaiting + clients.claim, voir src/lib/offline/sw-script.ts),
 * mais une page déjà chargée garde l'ancien code en mémoire : dans l'appli
 * Android, restée des heures en arrière-plan, les plateaux n'avaient pas les
 * pions et l'écran « Mon pion » plantait sur un module ancien (27/11/2026).
 *
 * On recharge donc au premier moment sans risque :
 * - à la navigation suivante : la page demandée arrive dans la bonne version ;
 * - quand la page passe en arrière-plan, sauf pendant une partie : une partie
 *   locale ou une télé ne doivent jamais repartir de zéro dans le dos des joueurs.
 */
export type RefreshMoment = 'navigation' | 'hidden'

const IN_PLAY = /^\/(?:[a-z]{2}\/)?(?:games|tv)(?:\/|$)/

export function shouldReloadForUpdate(moment: RefreshMoment, pathname: string): boolean {
  if (moment === 'navigation') return true
  return !IN_PLAY.test(pathname)
}
