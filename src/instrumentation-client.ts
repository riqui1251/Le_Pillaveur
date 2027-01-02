import { installChunkLoadRetry, keepStylesInChunks, type ChunkRuntime } from '@/lib/chunk-load-retry'
import { installVersionGuard } from '@/lib/version-guard'

/**
 * Exécuté par Next dans le navigateur, une fois, avant l'hydratation de la
 * première page (fichier `instrumentation-client`, reconnu par son nom).
 *
 * `__webpack_require__` est le runtime webpack lui-même : une variable de
 * module que webpack remplace à la compilation, et que Next modifie de la
 * même façon pour ses propres besoins (`__webpack_require__.u` dans
 * next/dist/client/app-webpack.js). Ses chargements de morceaux ratés sont
 * retentés avant l'écran d'erreur : voir src/lib/chunk-load-retry.ts. Le
 * contenu d'une autre version du site est refusé : src/lib/version-guard.ts.
 */
declare const __webpack_require__: ChunkRuntime | undefined

keepStylesInChunks(globalThis)
installVersionGuard(window, process.env.NEXT_PUBLIC_BUILD_SHA)
installChunkLoadRetry(typeof __webpack_require__ === 'undefined' ? undefined : __webpack_require__)
