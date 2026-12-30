"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Trash2, X } from 'lucide-react'
import { PawnHead } from '@/components/corner/PawnFace'
import { PlayerDoor } from '@/components/corner/PlayerDoor'
import { Button } from '@/components/ui/button'
import { Input, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { useFriends, type Friend } from '@/hooks/useFriends'
import { apiErrorMessage } from '@/lib/api-response'
import { cn } from '@/lib/utils'

/**
 * Ce que le gestionnaire consomme de useFriends — pour qu'un parent qui
 * possède déjà cet état (le panneau de la barre le partage avec le chat et
 * « Inviter à ma table ») le lui passe au lieu d'en charger un second.
 */
export type FriendsManagerState = Pick<
  ReturnType<typeof useFriends>,
  'friends' | 'incoming' | 'outgoing' | 'error' | 'sendRequest' | 'acceptRequest' | 'declineRequest' | 'removeFriend'
>

interface FriendsManagerProps {
  /** Espacements resserrés pour un usage dans une fenêtre/popover plutôt que la page Compte. */
  compact?: boolean
  /**
   * État d'amis fourni par le parent. Absent, le gestionnaire charge le sien
   * (page Compte). Présent, plus de doublon : ouvrir le panneau amis lançait
   * /api/friends et /api/friends/requests deux fois, une par hook.
   */
  state?: FriendsManagerState
}

/**
 * Gestion complète des amis (ajout par code, demandes, liste, retrait) —
 * composant partagé entre la page Compte et le panneau Amis du header,
 * pour éviter de dupliquer la même logique à deux endroits.
 */
export function FriendsManager({ compact = false, state }: FriendsManagerProps) {
  // Un hook ne s'appelle pas sous condition : la variante autonome vit dans
  // son propre composant.
  return state ? (
    <FriendsManagerView compact={compact} {...state} />
  ) : (
    <OwnedFriendsManager compact={compact} />
  )
}

/** Variante autonome : son état vient de son propre useFriends. */
function OwnedFriendsManager({ compact }: { compact: boolean }) {
  const { friends, incoming, outgoing, error, sendRequest, acceptRequest, declineRequest, removeFriend } = useFriends()
  return (
    <FriendsManagerView
      compact={compact}
      friends={friends}
      incoming={incoming}
      outgoing={outgoing}
      error={error}
      sendRequest={sendRequest}
      acceptRequest={acceptRequest}
      declineRequest={declineRequest}
      removeFriend={removeFriend}
    />
  )
}

/** La tête et le nom de quelqu'un : les toucher mène à son coin. `online` : la pastille des amis. */
function Person({ person: { userId, displayName, look }, online }: { person: Pick<Friend, 'userId' | 'displayName' | 'look'>; online?: boolean }) {
  return (
    <PlayerDoor player={{ userId, name: displayName, look }} className="flex min-h-[44px] min-w-0 items-center gap-2.5 text-[17px] font-bold">
      <span className="relative shrink-0">
        <PawnHead look={look} size={42} />
        {online !== undefined && (
          <span
            aria-hidden
            className={cn('absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-line', online ? 'bg-emerald-600' : 'bg-sheet')}
          />
        )}
      </span>
      <span className="min-w-0 truncate">{displayName}</span>
    </PlayerDoor>
  )
}

function FriendsManagerView({
  compact,
  friends,
  incoming,
  outgoing,
  error,
  sendRequest,
  acceptRequest,
  declineRequest,
  removeFriend,
}: FriendsManagerState & { compact: boolean }) {
  const tFriends = useTranslations('account.friends')
  const tCommon = useTranslations('common')
  // Les routes /api/friends renvoient un CODE stable (« user_not_found »,
  // « self_request »…) : sans cette traduction, un joueur EN/ES/IT lirait le
  // code brut — et avant elles, une phrase française qu'il ne lisait pas mieux.
  const tApiErrors = useTranslations('onlineLobby.errors')
  const [codeInput, setCodeInput] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)

  const handleRemoveFriend = (friendshipId: string) => {
    if (confirmRemoveId !== friendshipId) {
      setConfirmRemoveId(friendshipId)
      return
    }
    setConfirmRemoveId(null)
    void removeFriend(friendshipId)
  }

  const handleAdd = async () => {
    const code = codeInput.trim()
    if (!code) return
    setFeedback(null)
    const status = await sendRequest(code)
    if (status === 'sent') setFeedback(tFriends('addSuccessSent'))
    else if (status === 'auto-accepted') setFeedback(tFriends('addSuccessAutoAccepted'))
    if (status) {
      setCodeInput('')
      window.setTimeout(() => setFeedback(null), 3000)
    }
  }

  const sortedFriends = [...friends].sort((a, b) => Number(b.isOnline) - Number(a.isOnline))

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      <div className="flex gap-2">
        <Input
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleAdd()
          }}
          maxLength={12}
          placeholder={tFriends('addPlaceholder')}
          aria-label={tFriends('title')}
          className={cn(pageField, 'min-w-0 flex-1 font-mono text-base uppercase sm:text-base')}
        />
        <Button
          type="button"
          variant="primary"
          size="game"
          onClick={() => { void handleAdd() }}
          disabled={!codeInput.trim()}
          className="h-[58px] shrink-0"
        >
          {tFriends('add')}
        </Button>
      </div>
      {error && (
        <Notice tone="error" role="alert">{apiErrorMessage(error, tApiErrors, tCommon('error'))}</Notice>
      )}
      {feedback && <Notice tone="success" role="status">{feedback}</Notice>}

      {incoming.length > 0 && (
        <div>
          <p className="font-poster text-[26px] leading-none text-pop">{tFriends('incomingRequests')}</p>
          <ul>
            {incoming.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t-2 border-dashed border-line/40 py-2 first:border-t-0"
              >
                <Person person={r} />
                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                  <Button className="touch-target" onClick={() => acceptRequest(r.id)}>
                    {tFriends('accept')}
                  </Button>
                  <Button variant="outline" className="touch-target" onClick={() => declineRequest(r.id)}>
                    {tFriends('decline')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {outgoing.length > 0 && (
        <div>
          <p className="font-poster text-[26px] leading-none">{tFriends('outgoingRequests')}</p>
          <ul>
            {outgoing.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 border-t-2 border-dashed border-line/40 py-2 first:border-t-0">
                <Person person={r} />
                <Button
                  variant="ghost"
                  size="icon"
                  className="touch-target"
                  onClick={() => removeFriend(r.id)}
                  aria-label={tCommon('cancel')}
                >
                  <X className="h-5 w-5" strokeWidth={2.4} />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        {sortedFriends.length === 0 ? (
          <p className="text-[15px] font-medium text-ink/80">{tFriends('empty')}</p>
        ) : (
          <ul>
            {sortedFriends.map((f) => {
              const isConfirming = confirmRemoveId === f.friendshipId
              return (
                <li
                  key={f.friendshipId}
                  className="flex items-center justify-between gap-3 border-t-2 border-dashed border-line/40 py-2 first:border-t-0"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Person person={f} online={f.isOnline} />
                    {f.isOnline && (
                      <span className="shrink-0 text-[15px] font-bold text-emerald-300">
                        {tFriends('online')}
                      </span>
                    )}
                  </div>
                  {isConfirming ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="destructive"
                        className="touch-target"
                        onClick={() => handleRemoveFriend(f.friendshipId)}
                      >
                        {tCommon('confirm')}
                      </Button>
                      <Button variant="outline" className="touch-target" onClick={() => setConfirmRemoveId(null)}>
                        {tCommon('cancel')}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="touch-target shrink-0"
                      onClick={() => handleRemoveFriend(f.friendshipId)}
                      title={tFriends('remove')}
                    >
                      <Trash2 className="h-5 w-5" strokeWidth={2.2} />
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
