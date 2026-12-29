"use client"

import { useEffect, useRef } from 'react'
import { serverReached } from '@/hooks/connection-status'
import { PRESENCE_BEAT_TIMEOUT_MS, seatBeats, type SeatFarewell } from '@/hooks/table-presence'
import { abortAfter } from '@/lib/abort-after'

/**
 * Tient la place du joueur à sa table tant que la partie est sous ses yeux
 * (règles dans ./table-presence.ts). Les écouteurs sont posés ici et non sur
 * un état React : au moment où une page se cache, le navigateur peut la geler
 * avant le rendu suivant, et l'adieu ne partirait jamais.
 */
export function useSeatBeats({
  roomId,
  seat,
  atTable,
  onSilence,
  onBack,
  onUnknown,
}: {
  /** Salle dont la partie tourne, sinon null : au salon, personne ne bat. */
  roomId: string | null
  /** Objet neuf à chaque ouverture du flux : le battement repart tout de suite. */
  seat: { token: string } | null
  /** Sur la page du jeu, et non ailleurs sur le site. */
  atTable: boolean
  onSilence: () => void
  onBack: () => void
  onUnknown: () => void
}) {
  // Tient d'un siège à l'autre : le flux, donc le siège, se rouvre à chaque retour au premier plan.
  const heardRef = useRef(false)

  useEffect(() => {
    if (!roomId || !seat) return
    const url = `/api/online/rooms/${roomId}/presence`
    const bodyOf = (signal: 'here' | SeatFarewell) => JSON.stringify({ seat: seat.token, signal })

    const beats = seatBeats({
      heard: heardRef.current,
      beat: async () => {
        const res = await fetch(url, {
          method: 'POST',
          body: bodyOf('here'),
          signal: abortAfter(PRESENCE_BEAT_TIMEOUT_MS),
        })
        if (!serverReached(res.status)) throw new Error('unreachable')
        heardRef.current = true
        return !res.ok || ((await res.json()) as { ok?: boolean }).ok !== false
      },
      farewell: (signal) => {
        if (navigator.sendBeacon?.(url, bodyOf(signal))) return
        void fetch(url, { method: 'POST', body: bodyOf(signal), keepalive: true }).catch(() => {})
      },
      onSilence,
      onBack,
      onUnknown,
    })

    const sync = () => {
      if (atTable && document.visibilityState !== 'hidden') beats.show()
      else beats.hide()
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pageshow', sync)
    window.addEventListener('online', sync)
    window.addEventListener('pagehide', beats.close)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('online', sync)
      window.removeEventListener('pagehide', beats.close)
      beats.stop()
    }
  }, [roomId, seat, atTable, onSilence, onBack, onUnknown])
}
