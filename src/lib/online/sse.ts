/**
 * Plomberie commune des flux SSE (salle, écran TV, tables ouvertes) : écrire
 * dans une connexion qui peut mourir à tout instant, et relâcher une seule fois
 * tout ce qu'elle tenait.
 */

const encoder = new TextEncoder()

const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  // Empêche tout buffering intermédiaire (proxies/CDN) du flux SSE.
  'X-Accel-Buffering': 'no',
} as const

export type SseStream = {
  /** Envoie une trame ; sans effet une fois le flux fermé. */
  write: (frame: string) => void
  /**
   * À relâcher à la fermeture, dans l'ordre d'acquisition. Flux déjà fermé
   * (une écriture a échoué pendant le branchement) : relâché tout de suite.
   */
  onClose: (release: () => void) => void
}

/** Trame d'un événement nommé, lue par `addEventListener(event, …)`. */
export function sseEvent(event: string, data: unknown = {}): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}

/**
 * Ouvre le flux, puis `connect` y branche ce qu'il pousse. Le nettoyage part de
 * l'abandon de la requête, d'une écriture qui échoue ou du `cancel` du flux :
 * il est idempotent, sans quoi une connexion morte garderait son ping et ses
 * abonnements jusqu'au redémarrage du conteneur.
 */
export function sseResponse(request: Request, connect: (stream: SseStream) => void): Response {
  // Assigné par `start`, appelé dès la construction du flux.
  let dispose = () => {}

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false
      const releases: (() => void)[] = []

      const releaseQuietly = (release: () => void) => {
        try {
          release()
        } catch {
          /* un désabonnement raté ne doit pas empêcher les suivants */
        }
      }

      const cleanup = () => {
        if (closed) return
        closed = true
        request.signal.removeEventListener('abort', cleanup)
        for (const release of releases.splice(0)) releaseQuietly(release)
        try {
          controller.close()
        } catch {
          /* déjà fermé */
        }
      }
      dispose = cleanup

      const write = (frame: string) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(frame))
        } catch {
          // Le client est parti sans qu'aucun `abort` ne nous parvienne : le
          // ping régulier est ce qui finit par s'en apercevoir.
          cleanup()
        }
      }

      try {
        connect({
          write,
          onClose: (release) => (closed ? releaseQuietly(release) : void releases.push(release)),
        })
      } catch (error) {
        cleanup()
        throw error
      }

      request.signal.addEventListener('abort', cleanup)
      // Requête déjà annulée pendant les lectures de la route : l'écouteur ne
      // se déclencherait plus jamais.
      if (request.signal.aborted) cleanup()
    },
    cancel() {
      dispose()
    },
  })

  return new Response(body, { headers: SSE_HEADERS })
}
