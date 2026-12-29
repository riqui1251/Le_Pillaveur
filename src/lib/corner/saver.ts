/**
 * File d'enregistrement : qui essaie dix choses en cinq secondes n'envoie
 * qu'un ou deux messages, toujours le dernier état, jamais deux à la fois. Un
 * envoi raté reste en attente : il repart au geste suivant, ou à `flush`.
 */
export function createSaver<T>({
  send,
  onSaved,
  onFailed,
  wait = 450,
}: {
  /** Rend ce que le serveur a gardé, ou null s'il n'a rien pris. */
  send: (draft: T) => Promise<T | null>
  /** Appelé quand plus rien n'attend. */
  onSaved: (saved: T) => void
  onFailed: () => void
  wait?: number
}) {
  let next: { draft: T } | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let sending = false

  const run = async (): Promise<void> => {
    if (timer) clearTimeout(timer)
    timer = null
    if (sending || !next) return
    const { draft } = next
    next = null
    sending = true
    const saved = await send(draft).catch(() => null)
    sending = false
    if (saved === null) {
      next ??= { draft }
      onFailed()
      return
    }
    if (next) return run()
    onSaved(saved)
  }

  return {
    push(draft: T) {
      next = { draft }
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => void run(), wait)
    },
    /** Envoie tout de suite ce qui attend : à la fermeture, ou pour réessayer. */
    flush: run,
  }
}
