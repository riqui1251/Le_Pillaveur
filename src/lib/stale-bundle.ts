/**
 * Plantage typique d'une version PÉRIMÉE après un déploiement, qu'un
 * rechargement répare :
 * - un fichier JS ou CSS de l'ancienne version manque (ChunkLoadError…) ;
 * - un module ancien resté en mémoire n'a pas la fonction qu'un fichier neuf
 *   lui demande : `(0 , t.UU) is not a function`, la forme compilée d'un appel
 *   de fonction importée. Le 27/11/2026, l'écran « Mon pion » est tombé ainsi
 *   dans l'appli Android, restée ouverte en arrière-plan pendant le déploiement.
 */
const MISSING_CHUNK = /ChunkLoadError|Loading chunk|Loading CSS chunk|dynamically imported module|Importing a module script failed/i
const MISSING_IMPORT = /\(0\s*,\s*[\w$]+\.[\w$]+\) is not a function/

export function isStaleBundleError(error: { name?: string; message?: string } | null | undefined): boolean {
  const msg = `${error?.name ?? ''} ${error?.message ?? ''}`
  return MISSING_CHUNK.test(msg) || MISSING_IMPORT.test(msg)
}

const RELOAD_KEY = 'lp-chunk-reload-at'
const RELOAD_GUARD_MS = 30_000

/**
 * Recharge la page quand l'erreur vient d'une version périmée. Une seule fois
 * par 30 s (garde sessionStorage) : jamais de boucle si l'erreur persiste.
 * Sans réseau (jeux locaux servis par le service worker), recharger ne
 * ramènerait pas le fichier manquant : on laisse l'écran d'erreur.
 */
export function reloadOnStaleBundle(error: { name?: string; message?: string } | null | undefined): boolean {
  if (typeof window === 'undefined' || !isStaleBundleError(error)) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < RELOAD_GUARD_MS) return false
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}
