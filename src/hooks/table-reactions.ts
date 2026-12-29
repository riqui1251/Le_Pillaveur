import { isReaction, type Reaction } from '@/lib/corner/reactions'

/**
 * Les réactions de la table, du flux de la salle (useOnlineRoom) à ceux qui les
 * montrent. On se voit réagir tout de suite, sans attendre le serveur ; un
 * envoi raté reste muet : ce n'est qu'un mot en l'air.
 */
export type TableReaction = { roomId: string; from: string; code: Reaction }

/** Un doigt qui tapote n'en envoie pas dix : la dernière part, le temps que la précédente se lise. */
export const REACTION_PAUSE_MS = 700

const listeners = new Set<(reaction: TableReaction) => void>()
const tell = (reaction: TableReaction) => listeners.forEach((listen) => listen(reaction))

export function onTableReaction(listener: (reaction: TableReaction) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Un message du flux. Les siennes sont déjà à l'écran. */
export function hearReaction(roomId: string, data: unknown, selfId: string | undefined): void {
  let heard: { from?: unknown; code?: unknown } | null
  try {
    heard = JSON.parse(String(data))
  } catch {
    return
  }
  const from = heard?.from
  const code = heard?.code
  if (typeof from === 'string' && from !== selfId && isReaction(code)) tell({ roomId, from, code })
}

let sentAt = 0
let sending: ReturnType<typeof setTimeout> | undefined

export function reactAtTable(roomId: string, selfId: string, code: Reaction): void {
  tell({ roomId, from: selfId, code })
  // Borné des deux côtés : une horloge remise à l'heure ne retient rien.
  const wait = Math.min(REACTION_PAUSE_MS, Math.max(0, sentAt + REACTION_PAUSE_MS - Date.now()))
  clearTimeout(sending)
  sending = setTimeout(() => {
    sentAt = Date.now()
    void fetch(`/api/online/rooms/${roomId}/reaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ code }),
    }).catch(() => undefined)
  }, wait)
}
