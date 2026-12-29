"use client"

import { useEffect, useState } from 'react'
import { abortAfter, ONLINE_REQUEST_TIMEOUT_MS } from '@/lib/abort-after'
import type { LiveGameItem, LobbyListItem } from '@/lib/online-room'
import type { RecentLaunchItem } from '@/lib/online/game-sessions'
import { useAuth } from '@/components/providers/AuthProvider'
import { openSignalStream, serialReader } from '@/hooks/signal-stream'
import { usePagePresence } from '@/hooks/usePagePresence'

/** Flux mort : le sondage est le seul canal, c'est l'écran où l'on choisit sa table. */
const POLL_MS = 4_000
/** Flux vivant : il ne reste au sondage que l'âge des parties et une annonce perdue. */
const POLL_STREAM_OK_MS = 20_000
/** Une annonce part à tous les écrans ouverts : leurs relectures s'étalent sur ce délai. */
const SIGNAL_SPREAD_MS = 300

type OpenLobbiesOptions = {
  /**
   * Cadence du sondage de /api/online/lobbies tant que le flux est mort. 15 s
   * au guichet d'un jeu et sur le hub d'un compte qui joue autour d'un seul
   * appareil : la liste n'y est qu'un à-côté.
   */
  pollMs?: number
  /** Faux : la liste n'est pas à l'écran (le joueur est assis), rien n'est lu. */
  enabled?: boolean
}

/** La même liste, lue deux fois, garde sa référence : rien à redessiner. */
const keepSame =
  <T,>(next: T) =>
  (prev: T): T =>
    JSON.stringify(prev) === JSON.stringify(next) ? prev : next

const listOf = <T,>(value: unknown): T[] => (Array.isArray(value) ? value : [])

/**
 * Tables ouvertes, parties en cours et derniers lancements, tenus à jour EN
 * DIRECT : le serveur annonce chaque changement (/api/online/lobbies/stream),
 * l'écran relit la liste. Une table qui s'ouvre apparaît donc chez les autres
 * dans la seconde ; le sondage n'est plus qu'un filet.
 */
export function useOpenLobbies({ pollMs = POLL_MS, enabled = true }: OpenLobbiesOptions = {}) {
  const { user } = useAuth()
  // La lecture ne dépend que de l'identité : l'objet `user` change de
  // référence à chaque rafraîchissement de session, pas elle.
  const userId = user?.id
  const visible = usePagePresence()
  const [lobbies, setLobbies] = useState<LobbyListItem[]>([])
  // Parties en cours : détail des tables PUBLIQUES, et total anonyme (toutes
  // visibilités) — une table privée ne se voit que dans ce compteur.
  const [liveGames, setLiveGames] = useState<LiveGameItem[]>([])
  const [liveGamesTotal, setLiveGamesTotal] = useState(0)
  // Dernières parties LANCÉES (journal, 10 max) : la table privée y est
  // anonyme — voir summarizeRecentLaunches.
  const [recentLaunches, setRecentLaunches] = useState<RecentLaunchItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!userId) {
      setLobbies([])
      setLiveGames([])
      setLiveGamesTotal(0)
      setRecentLaunches([])
      setLoading(false)
      return
    }

    // Onglet caché ou liste hors de l'écran : ni flux ni sondage. L'effet est
    // relancé au retour, donc avec une lecture immédiate (usePagePresence).
    if (!visible || !enabled) return

    let stopped = false
    let streamAlive = false
    let pollTimer: ReturnType<typeof setTimeout> | null = null
    let signalTimer: ReturnType<typeof setTimeout> | null = null

    const read = serialReader(async () => {
      try {
        const res = await fetch('/api/online/lobbies', {
          credentials: 'include',
          signal: abortAfter(ONLINE_REQUEST_TIMEOUT_MS),
        })
        const data = res.ok ? await res.json() : null
        if (stopped || !data) return
        setLobbies(keepSame(listOf<LobbyListItem>(data.lobbies)))
        setLiveGames(keepSame(listOf<LiveGameItem>(data.liveGames)))
        setLiveGamesTotal(typeof data.liveGamesTotal === 'number' ? data.liveGamesTotal : 0)
        setRecentLaunches(keepSame(listOf<RecentLaunchItem>(data.recentLaunches)))
      } catch {
        // Raté réseau : l'écran garde sa liste, le prochain sondage la relit.
      } finally {
        if (!stopped) setLoading(false)
      }
    })

    const schedulePoll = () => {
      if (pollTimer) clearTimeout(pollTimer)
      pollTimer = setTimeout(() => {
        void read().then(() => {
          if (!stopped) schedulePoll()
        })
      }, streamAlive ? POLL_STREAM_OK_MS : pollMs)
    }

    void read()
    schedulePoll()
    const closeStream = openSignalStream({
      url: '/api/online/lobbies/stream',
      onSignal: () => {
        if (signalTimer) return
        signalTimer = setTimeout(() => {
          signalTimer = null
          void read()
        }, Math.random() * SIGNAL_SPREAD_MS)
      },
      onAlive: (alive) => {
        streamAlive = alive
        schedulePoll()
      },
    })

    return () => {
      stopped = true
      if (pollTimer) clearTimeout(pollTimer)
      if (signalTimer) clearTimeout(signalTimer)
      closeStream()
    }
  }, [userId, visible, enabled, pollMs])

  return { lobbies, liveGames, liveGamesTotal, recentLaunches, loading }
}

export type OpenLobbies = ReturnType<typeof useOpenLobbies>
