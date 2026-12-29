import { STREAM_WATCHDOG_MS, streamReopenDelayMs } from '@/hooks/online-room-polling'

/**
 * Un flux SSE qui ne dit qu'une chose : « ça a changé, relis ». Même contrat
 * que le flux d'une salle (`ready` à l'ouverture, `ping` régulier) et mêmes
 * filets : flux abandonné par le navigateur ou muet, il est rouvert ici. Ni
 * React ni lecture : l'appelant décide quoi relire, et à quelle cadence sonder
 * tant que le flux est mort.
 */
export function openSignalStream({
  url,
  onSignal,
  onAlive,
}: {
  url: string
  /** Quelque chose a changé, ou a pu changer pendant une coupure. */
  onSignal: () => void
  /** Le flux répond, ou vient de tomber. */
  onAlive: (alive: boolean) => void
}): () => void {
  if (typeof EventSource === 'undefined') return () => {}

  let source: EventSource | null = null
  let reopenTimer: ReturnType<typeof setTimeout> | null = null
  let watchdog: ReturnType<typeof setTimeout> | null = null
  let alive = false
  // Le serveur ne rejoue rien à la reconnexion : ce qui a bougé entre-temps se relit.
  let lost = false
  let refusals = 0
  let closed = false

  const setAlive = (next: boolean) => {
    if (alive === next) return
    alive = next
    onAlive(next)
  }
  const stopWatchdog = () => {
    if (watchdog) clearTimeout(watchdog)
    watchdog = null
  }
  const reopen = (delayMs: number) => {
    source?.close()
    source = null
    if (reopenTimer) clearTimeout(reopenTimer)
    reopenTimer = setTimeout(open, delayMs)
  }
  const heard = () => {
    refusals = 0
    stopWatchdog()
    watchdog = setTimeout(() => {
      lost = true
      setAlive(false)
      reopen(0)
    }, STREAM_WATCHDOG_MS)
    setAlive(true)
  }
  const onReady = () => {
    heard()
    if (!lost) return
    lost = false
    onSignal()
  }
  const onError = () => {
    lost = true
    stopWatchdog()
    setAlive(false)
    // CLOSED : statut non-200 ou mauvais type de contenu, le navigateur n'y
    // reviendra jamais. Sinon, il se reconnecte tout seul.
    if (source?.readyState !== EventSource.CLOSED) return
    refusals += 1
    reopen(streamReopenDelayMs(refusals))
  }

  function open() {
    reopenTimer = null
    if (closed) return
    source = new EventSource(url)
    source.addEventListener('ready', onReady)
    source.addEventListener('ping', heard)
    source.addEventListener('changed', () => {
      heard()
      onSignal()
    })
    source.addEventListener('error', onError)
  }
  open()

  return () => {
    closed = true
    stopWatchdog()
    if (reopenTimer) clearTimeout(reopenTimer)
    source?.close()
  }
}

/**
 * Une lecture à la fois. Demandée pendant une lecture, elle en relance une
 * derrière : celle qui est en vol a pu lire la base d'avant le changement.
 * `read` ne rejette pas.
 */
export function serialReader(read: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null
  let again = false
  return () => {
    if (running) {
      again = true
      return running
    }
    running = (async () => {
      do {
        again = false
        await read()
      } while (again)
      running = null
    })()
    return running
  }
}
