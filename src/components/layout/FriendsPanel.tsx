"use client"

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Loader2 } from 'lucide-react'
import { BarPanel, panelTitle } from '@/components/layout/BarPanel'
import { Button } from '@/components/ui/button'
import { FriendsManager, type FriendsManagerState } from '@/components/friends/FriendsManager'
import { useAuth } from '@/components/providers/AuthProvider'
import { onFriendsChanged, type Friend } from '@/hooks/useFriends'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { cn } from '@/lib/utils'

interface FriendsPanelProps {
  open: boolean
  onClose: () => void
  /**
   * État d'amis chargé par la barre à la première ouverture et partagé avec
   * le chat — le panneau n'a plus le sien, le gestionnaire non plus : ses
   * mutations passent par ce même état, donc le chat et « Inviter à ma
   * table » les voient sans relecture (deux requêtes de moins par ouverture).
   */
  friendsState: FriendsManagerState
}

type BlockedUser = {
  userId: string
  displayName: string
  accountCode: string | null
  createdAt: string
}

/** Panneau amis (ajout, demandes, liste + statut en ligne) ouvert depuis le bouton du header, à côté du menu. */
export function FriendsPanel({ open, onClose, friendsState }: FriendsPanelProps) {
  const tFriends = useTranslations('account.friends')

  return (
    <BarPanel
      open={open}
      onClose={onClose}
      label={tFriends('title')}
      header={<h2 className={panelTitle}>{tFriends('title')}</h2>}
    >
      <div className="max-h-[70vh] space-y-4 overflow-y-auto p-4">
        <InviteToTable friends={friendsState.friends} />
        <FriendsManager compact state={friendsState} />
        <BlockedList open={open} />
      </div>
    </BarPanel>
  )
}

/**
 * « Inviter à ma table » — la liste d'amis n'ouvrait sur aucune action : on
 * voyait qui était en ligne sans pouvoir rien en faire. La section n'apparaît
 * que quand l'invitation a un sens : on est l'hôte d'une table encore en
 * attente et fermée (une table publique se rejoint par son code, sans invite).
 */
function InviteToTable({ friends }: { friends: Friend[] }) {
  const tFriends = useTranslations('account.friends')
  const { user } = useAuth()
  const { room, inviteFriend } = useOnlineRoom()
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set())

  const canInvite =
    Boolean(room) &&
    room?.status === 'waiting' &&
    room?.visibility !== 'public' &&
    room?.hostUserId === user?.id

  if (!canInvite || !room) return null

  const memberIds = new Set(room.members.map((m) => m.userId))
  const invitable = friends.filter((f) => !memberIds.has(f.userId))
  if (invitable.length === 0) return null

  const invite = async (friendUserId: string) => {
    setPendingId(friendUserId)
    const ok = await inviteFriend(friendUserId)
    setPendingId(null)
    if (ok) setInvitedIds((prev) => new Set(prev).add(friendUserId))
  }

  return (
    <section className="rounded-2xl border-[2.5px] border-line bg-gold p-3 text-coal">
      <h3 className="font-poster text-[26px] leading-none">{tFriends('inviteSection')}</h3>
      <ul className="mt-1">
        {[...invitable]
          .sort((a, b) => Number(b.isOnline) - Number(a.isOnline))
          .map((f) => {
            const invited = invitedIds.has(f.userId)
            return (
              <li key={f.friendshipId} className="flex items-center gap-2.5 border-t-2 border-dashed border-line/40 py-2 first:border-t-0">
                <span
                  aria-hidden
                  className={cn('h-3 w-3 shrink-0 rounded-full border-2 border-line', f.isOnline ? 'bg-emerald-600' : 'bg-transparent')}
                />
                <span className="min-w-0 flex-1 truncate text-[17px] font-bold">{f.displayName}</span>
                {invited ? (
                  <span className="flex min-h-[44px] shrink-0 items-center gap-1 text-[15px] font-bold">
                    <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
                    {tFriends('invited')}
                  </span>
                ) : (
                  <Button variant="quiet" size="game" onClick={() => void invite(f.userId)} disabled={pendingId === f.userId}>
                    {pendingId === f.userId && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />}
                    {tFriends('inviteToTable')}
                  </Button>
                )}
              </li>
            )
          })}
      </ul>
    </section>
  )
}

/** Joueurs bloqués — sans cette liste, un blocage serait irréversible. */
function BlockedList({ open }: { open: boolean }) {
  const tFriends = useTranslations('account.friends')
  const [blocked, setBlocked] = useState<BlockedUser[]>([])
  const [pendingId, setPendingId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const res = await fetch('/api/friends/blocks', { credentials: 'include' })
    if (!res.ok) return
    const data = await res.json().catch(() => null)
    setBlocked(Array.isArray(data?.blocked) ? data.blocked : [])
  }, [])

  useEffect(() => {
    if (!open) return
    void refresh()
    return onFriendsChanged(() => void refresh())
  }, [open, refresh])

  if (blocked.length === 0) return null

  const unblock = async (userId: string) => {
    setPendingId(userId)
    const res = await fetch(`/api/friends/blocks/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      credentials: 'include',
    })
    setPendingId(null)
    if (res.ok) setBlocked((prev) => prev.filter((b) => b.userId !== userId))
  }

  return (
    <section className="border-t-2 border-dashed border-line/40 pt-4">
      <h3 className="font-poster text-[26px] leading-none">{tFriends('blockedTitle')}</h3>
      <ul>
        {blocked.map((b) => (
          <li key={b.userId} className="flex items-center gap-2.5 border-t-2 border-dashed border-line/40 py-2 first:border-t-0">
            <span className="min-w-0 flex-1 truncate text-[17px] font-medium">{b.displayName}</span>
            <Button variant="outline" className="touch-target" onClick={() => void unblock(b.userId)} disabled={pendingId === b.userId}>
              {pendingId === b.userId && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />}
              {tFriends('unblock')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
