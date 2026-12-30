"use client"

import { useCallback, useEffect, useId, useState } from 'react'
import { useAuth } from '@/components/providers/AuthProvider'
import type { CornerLook } from '@/lib/corner/characters'

export type Friend = {
  friendshipId: string
  userId: string
  displayName: string
  accountCode: string | null
  isOnline: boolean
  look: CornerLook
}

export type FriendRequest = {
  id: string
  userId: string
  displayName: string
  accountCode: string | null
  createdAt: string
  look: CornerLook
}

/** Deux écrans peuvent tenir la liste à la fois (le panneau d'amis, et un coin ouvert par-dessus) : ce que l'un change, l'autre le relit. */
const CHANGED = 'lp:friends-changed'

/** Rappelle quand un écran a changé les amis ou les blocages ; `self` : sauf celui-là. */
export function onFriendsChanged(listener: () => void, self?: string): () => void {
  const heard = (event: Event) => {
    if (self === undefined || (event as CustomEvent<string>).detail !== self) listener()
  }
  window.addEventListener(CHANGED, heard)
  return () => window.removeEventListener(CHANGED, heard)
}

/**
 * Amis + demandes en attente pour la page Compte. Pas de polling — page de
 * gestion, pas d'écran temps-réel — on rafraîchit manuellement après chaque
 * mutation, comme `saveOnlineName` dans AccountInfo.tsx.
 */
export function useFriends() {
  const { user } = useAuth()
  const self = useId()
  const [friends, setFriends] = useState<Friend[]>([])
  const [incoming, setIncoming] = useState<FriendRequest[]>([])
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!user) {
      setFriends([])
      setIncoming([])
      setOutgoing([])
      setLoading(false)
      return
    }
    const [friendsRes, requestsRes] = await Promise.all([
      fetch('/api/friends', { credentials: 'include' }),
      fetch('/api/friends/requests', { credentials: 'include' }),
    ])
    if (friendsRes.ok) {
      const data = await friendsRes.json()
      setFriends(Array.isArray(data?.friends) ? data.friends : [])
    }
    if (requestsRes.ok) {
      const data = await requestsRes.json()
      setIncoming(Array.isArray(data?.incoming) ? data.incoming : [])
      setOutgoing(Array.isArray(data?.outgoing) ? data.outgoing : [])
    }
    setLoading(false)
  }, [user])

  useEffect(() => {
    void refresh()
  }, [refresh])
  useEffect(() => onFriendsChanged(() => void refresh(), self), [refresh, self])
  const refreshAll = useCallback(async () => {
    await refresh()
    window.dispatchEvent(new CustomEvent(CHANGED, { detail: self }))
  }, [refresh, self])

  const postFriendRequest = useCallback(
    async (body: { accountCode: string } | { userId: string }) => {
      setError(null)
      const res = await fetch('/api/friends/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error ?? 'Erreur')
        return null
      }
      await refreshAll()
      return data.status as 'sent' | 'auto-accepted' | 'already-friends' | 'already-pending'
    },
    [refreshAll]
  )

  const sendRequest = useCallback(
    (accountCode: string) => postFriendRequest({ accountCode }),
    [postFriendRequest]
  )

  /** Envoie une demande d'ami directement par userId (ex. depuis la liste des joueurs d'un lobby). */
  const sendRequestToUser = useCallback(
    (userId: string) => postFriendRequest({ userId }),
    [postFriendRequest]
  )

  const acceptRequest = useCallback(
    async (requestId: string) => {
      setError(null)
      const res = await fetch(`/api/friends/requests/${requestId}/accept`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Erreur')
        return false
      }
      await refreshAll()
      return true
    },
    [refreshAll]
  )

  const declineRequest = useCallback(
    async (requestId: string) => {
      setError(null)
      const res = await fetch(`/api/friends/requests/${requestId}/decline`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Erreur')
        return false
      }
      await refreshAll()
      return true
    },
    [refreshAll]
  )

  const removeFriend = useCallback(
    async (friendshipId: string) => {
      setError(null)
      const res = await fetch(`/api/friends/${friendshipId}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      if (!res.ok) return false
      await refreshAll()
      return true
    },
    [refreshAll]
  )

  /** Bloque un joueur : l'amitié et les demandes tombent avec. */
  const blockPlayer = useCallback(
    async (userId: string) => {
      const res = await fetch('/api/friends/blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId }),
      }).catch(() => null)
      if (!res?.ok) return false
      await refreshAll()
      return true
    },
    [refreshAll]
  )

  return { friends, incoming, outgoing, loading, error, sendRequest, sendRequestToUser, acceptRequest, declineRequest, removeFriend, blockPlayer, refresh }
}
