/**
 * NOUVELLE TENTATIVE quand un morceau de code (chunk JS ou CSS) rate son
 * téléchargement, avant d'en faire un écran d'erreur.
 *
 * Le 28/11/2026, sur /fr/games/telephone-dessine (version b91055a, en ligne
 * depuis une heure), « Loading chunk 5429 failed » : le fichier existait, le
 * runtime de la version en ligne le référençait et le serveur le servait. En
 * passant en ligne, la page réclame d'un coup les 16 morceaux du jeu en
 * ligne : un seul raté (Wi-Fi qui décroche, réseau qui change, ordinateur qui
 * sort de veille) faisait tomber le jeu sur l'écran d'erreur, qui rechargeait
 * la page.
 *
 * Tout morceau demandé après le chargement passe par la fonction de
 * chargement de webpack (`__webpack_require__.e`) : imports dynamiques
 * (next/dynamic), composants clients d'une page atteinte par navigation,
 * bibliothèques chargées à la demande. src/instrumentation-client.ts
 * l'enveloppe avant le premier rendu. Webpack oublie un morceau raté (balise
 * retirée, état remis à zéro) : la tentative suivante repart d'une requête
 * neuve, même adresse, donc toujours servie par le cache quand il l'a. Les
 * feuilles de style en font partie grâce à `keepStylesInChunks`, plus bas.
 *
 * Pas de nouvelle tentative :
 * - hors ligne : le service worker a servi ce qu'il avait en cache, le reste
 *   ne viendra pas (jeux locaux sans réseau) ;
 * - après un délai dépassé : webpack a déjà attendu 120 s.
 * Un fichier vraiment disparu (page restée ouverte pendant un déploiement)
 * échoue aux trois essais : l'écran d'erreur prend le relais et recharge
 * (src/app/[locale]/error.tsx, src/lib/stale-bundle.ts). Un panneau, lui, se
 * referme sans toucher à la page (src/components/layout/on-demand.tsx).
 */

/** Attente avant chaque nouvelle tentative : deux de plus, 4 s au plus en tout. */
export const CHUNK_RETRY_DELAYS_MS: readonly number[] = [1000, 3000]

/** La fonction de chargement de webpack : un identifiant de morceau, une promesse. */
export type EnsureChunk = (chunkId: string | number) => Promise<unknown>

export type ChunkRetryOptions = {
  delaysMs?: readonly number[]
  sleep?: (ms: number) => Promise<void>
  isOffline?: () => boolean
}

/** Marque posée sur la fonction enveloppée : jamais deux enveloppes l'une sur l'autre. */
const WRAPPED_MARK = '__lpChunkRetry'

/** Ce qu'on touche du runtime webpack : sa fonction de chargement, rien d'autre. */
export type ChunkRuntime = { e?: EnsureChunk & { [WRAPPED_MARK]?: true } }

function browserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Webpack marque `type: 'timeout'` un morceau attendu 120 s : on ne rallonge pas l'attente. */
export function isRetryableChunkError(error: unknown): boolean {
  return (error as { type?: unknown } | null | undefined)?.type !== 'timeout'
}

export function withChunkLoadRetry(ensure: EnsureChunk, options: ChunkRetryOptions = {}): EnsureChunk {
  const { delaysMs = CHUNK_RETRY_DELAYS_MS, sleep = wait, isOffline = browserOffline } = options
  return async (chunkId) => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await ensure(chunkId)
      } catch (error) {
        if (attempt >= delaysMs.length || isOffline() || !isRetryableChunkError(error)) throw error
        await sleep(delaysMs[attempt])
      }
    }
  }
}

/**
 * Laisse à webpack la feuille de style d'un morceau, au lieu du détour de Next.
 *
 * Next la confie à React (`_N_E_STYLE_LOAD`, next/dist/client/components/
 * app-router.js), qui retient alors tout affichage né d'un clic jusqu'à son
 * arrivée, 60 s au plus : sur un réseau qui ne répond plus, toucher son pion
 * figeait la page, partie comprise (29/12/2026). Et si elle n'arrivait pas, le
 * morceau s'affichait sans style. Sans cette fonction, la feuille compte dans
 * le téléchargement du morceau : la page reste libre, un raté est retenté.
 *
 * À appeler avant que Next ne pose sa fonction : la propriété l'ignore.
 */
export function keepStylesInChunks(scope: object): void {
  Object.defineProperty(scope, '_N_E_STYLE_LOAD', { configurable: true, get: () => undefined, set: () => undefined })
}

/** Enveloppe la fonction de chargement du runtime ; `false` quand il n'y a rien à faire. */
export function installChunkLoadRetry(runtime: ChunkRuntime | undefined, options?: ChunkRetryOptions): boolean {
  const ensure = runtime?.e
  if (!runtime || typeof ensure !== 'function' || ensure[WRAPPED_MARK]) return false
  runtime.e = Object.assign(withChunkLoadRetry(ensure, options), { [WRAPPED_MARK]: true as const })
  return true
}
