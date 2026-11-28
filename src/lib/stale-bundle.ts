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
