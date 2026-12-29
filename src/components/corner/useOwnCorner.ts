"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import { patchOnlineDisplayName, type OnlineDisplayNameResult } from '@/components/account/online-display-name'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import type { CornerLook } from '@/lib/corner/characters'
import type { CornerState } from '@/lib/corner/corner'
import { createSaver } from '@/lib/corner/saver'
import type { OwnCornerView } from '@/lib/corner/view'

export type CornerDraft = { look: CornerLook; corner: CornerState }

export async function fetchOwnCorner(): Promise<OwnCornerView> {
  const res = await fetch('/api/online/corner', { credentials: 'include', cache: 'no-store' })
  if (!res.ok) throw new Error(String(res.status))
  return ((await res.json()) as { corner: OwnCornerView }).corner
}

export async function sendCorner(draft: CornerDraft): Promise<CornerDraft | null> {
  const res = await fetch('/api/online/corner', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    // Le dernier geste part encore quand le joueur ferme l'onglet dans la foulée.
    keepalive: true,
    body: JSON.stringify(draft),
  })
  return res.ok ? ((await res.json()) as CornerDraft) : null
}

/**
 * Son propre coin : lu à l'ouverture, changé sur place, enregistré tout seul.
 * `onFailed` : un enregistrement n'est pas passé (il repartira au geste
 * suivant, ou à `retry`).
 */
export function useOwnCorner(onFailed: () => void) {
  const { refresh } = useAuth()
  const { room, refreshRoom } = useOnlineRoom()
  const [view, setView] = useState<OwnCornerView | null>(null)
  const [failed, setFailed] = useState(false)
  const now = useRef<OwnCornerView | null>(null)
  const roomId = useRef<string | undefined>(undefined)
  const onFailedRef = useRef(onFailed)
  useEffect(() => {
    roomId.current = room?.id
    onFailedRef.current = onFailed
  })

  const show = useCallback((next: OwnCornerView) => {
    now.current = next
    setView(next)
  }, [])

  const load = useCallback(async () => {
    setFailed(false)
    try {
      show(await fetchOwnCorner())
    } catch {
      setFailed(true)
    }
  }, [show])

  useEffect(() => {
    void load()
  }, [load])

  const [saver] = useState(() =>
    createSaver<CornerDraft>({
      send: sendCorner,
      onSaved: (saved) => {
        const current = now.current
        // Ce que le serveur a gardé fait foi. Le dernier niveau vu, lui, attend la
        // prochaine visite : le relire maintenant déplacerait les nouveaux venus sous le doigt.
        if (current) show({ ...current, look: saved.look, corner: { ...saved.corner, seenLevel: current.corner.seenLevel } })
        void refresh()
        if (roomId.current) void refreshRoom(roomId.current)
      },
      onFailed: () => onFailedRef.current(),
    })
  )
  useEffect(() => () => void saver.flush(), [saver])

  const change = useCallback(
    (update: (draft: CornerDraft) => Partial<CornerDraft>) => {
      const current = now.current
      if (!current) return
      const next = { ...current, ...update(current) }
      show(next)
      saver.push({ look: next.look, corner: next.corner })
    },
    [saver, show]
  )

  /** Les mots rangés, que l'enregistrement du coin ne porte pas. */
  const patch = useCallback(
    (part: Partial<Pick<OwnCornerView, 'name' | 'notes'>>) => {
      if (now.current) show({ ...now.current, ...part })
    },
    [show]
  )

  /** Change le nom que tout le monde voit. */
  const rename = useCallback(
    async (name: string): Promise<OnlineDisplayNameResult> => {
      const result = await patchOnlineDisplayName(name).catch((): OnlineDisplayNameResult => ({ ok: false, error: undefined }))
      if (result.ok) {
        patch({ name })
        void refresh()
        if (roomId.current) void refreshRoom(roomId.current)
      }
      return result
    },
    [patch, refresh, refreshRoom]
  )

  return { view, failed, reload: load, change, patch, rename, retry: saver.flush }
}
