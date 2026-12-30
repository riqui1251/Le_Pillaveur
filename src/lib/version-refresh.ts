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
 *   locale ou une télé ne doivent jamais repartir de zéro dans le dos des joueurs ;
 * - quand le joueur ouvre son coin, sur les mêmes pages. Une surcouche n'est pas
 *   une navigation, et un onglet resté à l'écran n'a pas encore reçu le worker
 *   neuf : deux minutes après la mise en ligne d'un correctif, un joueur voyait
 *   toujours le bug (29/12/2026). La page demande donc sa version au serveur.
 */
export type RefreshMoment = 'navigation' | 'hidden' | 'overlay'

const IN_PLAY = /^\/(?:[a-z]{2}\/)?(?:games|tv)(?:\/|$)/

export function shouldReloadForUpdate(moment: RefreshMoment, pathname: string): boolean {
  if (moment === 'navigation') return true
  return !IN_PLAY.test(pathname)
}

/** La page est-elle en retard sur le site ? `null` : on n'en sait rien (sans réseau, serveur qui redémarre, build sans sha). */
export async function isPageOutdated(): Promise<boolean | null> {
  const mine = process.env.NEXT_PUBLIC_BUILD_SHA
  if (!mine) return null
  try {
    const res = await fetch('/api/version', { cache: 'no-store' })
    const { build } = (await res.json()) as { build?: unknown }
    return typeof build === 'string' ? build !== mine : null
  } catch {
    return null
  }
}

/**
 * Une surcouche s'ouvre : si la page est en retard, elle se recharge, `keep`
 * ayant retenu ce qu'il faudra rouvrir (faux : on reste là). Dès que le joueur
 * touche à quelque chose, on ne lui reprend plus la page ; la fonction rendue
 * fait de même quand il referme.
 */
export function reloadIfOutdated(keep: () => boolean): () => void {
  if (!shouldReloadForUpdate('overlay', window.location.pathname)) return () => undefined
  let waiting = true
  const stop = () => {
    waiting = false
    window.removeEventListener('pointerdown', stop, true)
    window.removeEventListener('keydown', stop, true)
  }
  window.addEventListener('pointerdown', stop, true)
  window.addEventListener('keydown', stop, true)
  void isPageOutdated().then((outdated) => {
    const switching = waiting && outdated === true
    stop()
    if (switching && keep()) window.location.reload()
  })
  return stop
}
