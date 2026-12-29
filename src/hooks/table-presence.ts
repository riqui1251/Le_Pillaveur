/**
 * LOGIQUE PURE du battement de présence d'une partie en ligne (cf.
 * useSeatBeats) : la page dit au serveur qu'elle est toujours là, et découvre
 * du même coup que son propre réseau est tombé. Le flux SSE ne dit ni l'un ni
 * l'autre : un téléphone qui perd le réseau en silence garde sa connexion
 * « ouverte » plusieurs minutes, des deux côtés.
 */

/** Cadence des battements d'une page sous les yeux du joueur. */
export const PRESENCE_BEAT_MS = 5_000

/** Cadence pendant une coupure : la table n'attend que 15 s, le retour doit se voir aussitôt. */
export const PRESENCE_RETRY_MS = 2_000

/** Un battement sans réponse au bout de ce délai est perdu. */
export const PRESENCE_BEAT_TIMEOUT_MS = 4_000

/** Battements perdus d'affilée qui font une coupure ; un seul n'est qu'un hoquet. */
const MISSED_BEATS = 2

export type SeatFarewell = 'away' | 'closing'

export type SeatBeats = {
  /** Page sous les yeux : bat tout de suite, puis à la cadence. */
  show: () => void
  /** Page cachée, ou autre page du site : prévient et se tait. */
  hide: () => void
  /** Page qui s'en va. */
  close: () => void
  stop: () => void
}

/**
 * La page est-elle celle du jeu de la salle ? Même réponse qu'isRoomGamePath
 * (components/online/room-page.ts), sans le catalogue : ce module part avec
 * toutes les pages du site.
 */
export function isAtTable(pathname: string, gameId: string | null | undefined): boolean {
  return Boolean(gameId) && `${pathname}/`.startsWith(`/games/${gameId}/`)
}

/** Jeton du siège, porté par l'événement `ready` du flux de la salle. */
export function seatToken(data: unknown): string | null {
  if (typeof data !== 'string') return null
  try {
    const seat = (JSON.parse(data) as { seat?: unknown } | null)?.seat
    return typeof seat === 'string' ? seat : null
  } catch {
    return null
  }
}

export function seatBeats({
  heard = false,
  beat,
  farewell,
  onSilence,
  onBack,
  onUnknown,
}: {
  /** La route a déjà répondu à cette page : le premier silence compte. */
  heard?: boolean
  /** Envoie un battement. Vrai si le serveur connaît ce siège ; lève s'il est injoignable. */
  beat: () => Promise<boolean>
  farewell: (signal: SeatFarewell) => void
  /** Le réseau vient de tomber. */
  onSilence: () => void
  /** Il est revenu. */
  onBack: () => void
  /** Siège inconnu (serveur redémarré) : il faut le jeton d'un nouveau flux. */
  onUnknown: () => void
}): SeatBeats {
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Change à chaque arrêt : une réponse encore en vol ne compte plus. */
  let run = 0
  let missed = 0
  let closed = false

  const stop = () => {
    run += 1
    clearTimeout(timer)
  }

  // Jamais entendu : la route est bloquée (filtre du navigateur), le réseau va bien.
  const silent = () => heard && missed >= MISSED_BEATS

  const tick = async () => {
    const mine = run
    timer = setTimeout(() => void tick(), silent() ? PRESENCE_RETRY_MS : PRESENCE_BEAT_MS)
    const known = await beat().catch(() => null)
    if (mine !== run) return
    if (known === null) {
      const wasSilent = silent()
      missed += 1
      if (silent() && !wasSilent) onSilence()
      return
    }
    if (!known) {
      stop()
      onUnknown()
      return
    }
    const back = silent()
    heard = true
    missed = 0
    if (!back) return
    // Les battements partis pendant la coupure pendent encore : leur échec ne dit plus rien.
    run += 1
    onBack()
  }

  return {
    show: () => {
      closed = false
      stop()
      void tick()
    },
    hide: () => {
      stop()
      // Une page qui s'en va est aussi cachée, juste après : ce n'est pas une pause cigarette.
      if (!closed) farewell('away')
    },
    close: () => {
      closed = true
      stop()
      farewell('closing')
    },
    stop,
  }
}
