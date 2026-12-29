/**
 * Pause en cours, par table (mono-instance). Une Map sur globalThis, comme le
 * bus temps réel (room-bus.ts) : un redémarrage l'efface, la partie reprend.
 * L'orchestration vit dans reconnect-pause.ts ; ce module ne connaît que la
 * mémoire, pour que tout le monde puisse le lire sans boucle d'import.
 */

/** Joueur que la table attend. */
export type AwaitedPlayer = { id: string; name: string }

/** Coup mis de côté : celui qui allait ouvrir la manche. */
export type HeldAction = { actorUserId: string | null; body: Record<string, unknown> }

export type TablePause = {
  id: number
  /** Encore attendus ; un revenant en sort. */
  players: AwaitedPlayer[]
  startedAt: number
  /** Les échéances de la partie sont décalées pour une reprise à cette heure. */
  endsAt: number
  /** Tout le monde est revenu : dernier décompte. */
  resuming: boolean
  /** Plus personne à table : `endsAt` est passé, la partie attend le premier revenu. */
  untilReturn: boolean
  held: HeldAction | null
}

/** Ce que les écrans en savent : des prénoms et des durées, aucun compte. */
export type TablePauseView = {
  id: number
  names: string[]
  /**
   * Un délai et non une heure : l'horloge d'un téléphone n'est pas celle du
   * serveur. Zéro : table vide, jusqu'au premier retour.
   */
  leftMs: number
  totalMs: number
  resuming: boolean
}

const holder = globalThis as unknown as { __lpTablePauses?: Map<string, TablePause> }
const pauses = (holder.__lpTablePauses ??= new Map<string, TablePause>())

export function tablePause(roomId: string): TablePause | null {
  return pauses.get(roomId) ?? null
}

export function setTablePause(roomId: string, pause: TablePause): void {
  pauses.set(roomId, pause)
}

export function clearTablePause(roomId: string): void {
  pauses.delete(roomId)
}

export function tablePauseView(roomId: string, now: number = Date.now()): TablePauseView | null {
  const pause = pauses.get(roomId)
  if (!pause) return null
  return {
    id: pause.id,
    names: pause.players.map((p) => p.name),
    leftMs: Math.max(0, pause.endsAt - now),
    totalMs: pause.endsAt - pause.startedAt,
    resuming: pause.resuming,
  }
}

/**
 * Heure DE LA PARTIE : celle de la reprise tant que la table est en pause. Un
 * départ écrit pendant ce temps ouvre une phase qui commence à la reprise.
 */
export function gameNow(roomId: string, now: number = Date.now()): number {
  return pauses.get(roomId)?.endsAt ?? now
}
