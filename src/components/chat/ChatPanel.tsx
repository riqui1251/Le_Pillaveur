"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ArrowLeft, Flag, Send, UserX } from 'lucide-react'
import { BarPanel, panelIconButton, panelTitle } from '@/components/layout/BarPanel'
import { useAuth } from '@/components/providers/AuthProvider'
import { PawnHead } from '@/components/corner/PawnFace'
import { PlayerDoor } from '@/components/corner/PlayerDoor'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import type { Friend } from '@/hooks/useFriends'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { usePagePresence } from '@/hooks/usePagePresence'
import type { ChatUnread } from '@/hooks/useChatUnread'
import { ReportDialog, type ReportTarget } from '@/components/chat/ReportDialog'
import { chatCursorQuery, mergeMessages } from '@/lib/chat-delta'
import type { Passerby } from '@/lib/corner/visit'
import { cn } from '@/lib/utils'

/** Cadence conservée : une relève en delta ne coûte presque rien au repos. */
const POLL_MS = 3000

type ChatMessage = {
  id: string
  senderId: string
  senderName: string
  senderIcon: string | null
  body: string
  createdAt: string
  self: boolean
}

type ChatScope = { scope: 'room' } | { scope: 'friend'; friendUserId: string }

/**
 * Conversation (partie ou ami) : sondage léger tant qu'elle est affichée ET
 * que l'onglet est au premier plan. Chaque relève ne demande que le delta
 * derrière le dernier message connu, fondu dans la liste tenue en état.
 * À monter avec une `key` par cible : changer de conversation remonte le
 * composant, qui repart d'une liste vide et d'un chargement complet.
 */
function ChatConversation({
  target,
  senderOf,
  onRead,
  onReport,
}: {
  target: ChatScope
  /** Qui a écrit : son nom mène à son coin. */
  senderOf: (message: { senderId: string; senderName: string }) => Passerby
  onRead?: () => void
  onReport: (report: ReportTarget) => void
}) {
  const t = useTranslations('chat')
  const visible = usePagePresence()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [noRoom, setNoRoom] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  // Envoi refusé (quota, ban, erreur réseau) : sans retour visible, le message
  // reste dans la zone de saisie sans explication.
  const [sendError, setSendError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const inFlightRef = useRef(false)
  // Miroir de `messages` : le curseur se lit au moment de la requête sans
  // recréer `fetchMessages` (et relancer l'intervalle) à chaque message.
  const messagesRef = useRef<ChatMessage[]>([])

  const query =
    target.scope === 'room' ? 'scope=room' : `scope=friend&friend=${encodeURIComponent(target.friendUserId)}`

  const fetchMessages = useCallback(async () => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    try {
      const res = await fetch(`/api/chat/messages?${query}${chatCursorQuery(messagesRef.current)}`, {
        credentials: 'include',
      })
      if (res.status === 404) {
        setNoRoom(true)
        messagesRef.current = []
        setMessages([])
        return
      }
      if (!res.ok) return
      setNoRoom(false)
      const data = await res.json()
      const incoming: ChatMessage[] = Array.isArray(data?.messages) ? data.messages : []
      // Rien de neuf : ni rendu, ni badge — le cas courant d'une relève.
      if (incoming.length === 0) return
      const merged = mergeMessages(messagesRef.current, incoming)
      // Tout déjà connu (recouvrement du curseur, cf. la route) : idem.
      if (merged === messagesRef.current) return
      messagesRef.current = merged
      setMessages(merged)
      // Le serveur vient de marquer la conversation lue → rafraîchit le badge.
      onRead?.()
    } finally {
      inFlightRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  useEffect(() => {
    // Onglet caché : sondage suspendu, repris avec une relève immédiate au
    // retour au premier plan (voir usePagePresence) — le curseur fait que
    // cette relève ne coûte que le delta accumulé pendant l'absence.
    if (!visible) return
    void fetchMessages()
    const timer = setInterval(fetchMessages, POLL_MS)
    return () => clearInterval(timer)
  }, [fetchMessages, visible])

  // Colle la liste en bas à chaque nouveau message.
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length])

  const send = async () => {
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setSendError(null)
    try {
      const res = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(
          target.scope === 'room'
            ? { scope: 'room', body }
            : { scope: 'friend', friendUserId: target.friendUserId, body }
        ),
      })
      if (res.ok) {
        setDraft('')
        await fetchMessages()
        return
      }
      // 429 = anti-flood du serveur ; le reste (403 ban, 400, 5xx) partage un
      // message générique, le brouillon est conservé pour un nouvel essai.
      setSendError(res.status === 429 ? t('tooFast') : t('sendFailed'))
    } catch {
      setSendError(t('sendFailed'))
    } finally {
      setSending(false)
    }
  }

  if (noRoom) {
    return (
      <div className="flex h-64 items-center justify-center text-balance px-6 text-center text-base font-medium">
        {t('noRoom')}
      </div>
    )
  }

  return (
    <div className="flex h-[50vh] flex-col">
      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <p className="pt-10 text-center text-base font-medium">{t('empty')}</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn('flex', m.self ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[80%] rounded-2xl border-2 border-line px-3 py-1.5',
                  m.self ? 'rounded-br-[4px] bg-gold text-coal' : 'rounded-bl-[4px] bg-paper'
                )}
              >
                {!m.self && (
                  <p className="flex items-center gap-1 text-[15px] font-bold text-pop">
                    {m.senderIcon && (
                      <span aria-hidden>
                        <PlayerAvatarGlyph value={m.senderIcon} />
                      </span>
                    )}
                    <PlayerDoor player={senderOf(m)} className="touch-target min-w-0 truncate">
                      {m.senderName}
                    </PlayerDoor>
                    {/* Seule prise de la victime sur un abus : un signalement
                        par message, à portée de pouce. */}
                    <button
                      type="button"
                      onClick={() =>
                        onReport({
                          messageId: m.id,
                          reportedUserId: m.senderId,
                          displayName: m.senderName,
                          scope: target.scope,
                          friendUserId:
                            target.scope === 'friend' ? target.friendUserId : undefined,
                        })
                      }
                      aria-label={t('report')}
                      title={t('report')}
                      className="touch-target -mr-1.5 ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink transition-colors hover:text-red-300"
                    >
                      <Flag className="h-4 w-4" strokeWidth={2.4} />
                    </button>
                  </p>
                )}
                <p className="whitespace-pre-wrap break-words text-base font-medium leading-snug">{m.body}</p>
                <p className="mt-0.5 text-right text-sm tabular-nums text-ink/80">
                  {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
      {sendError && (
        <p role="status" className="border-t-2 border-dashed border-line/40 px-3 py-2 text-center text-[15px] font-bold text-red-300">
          {sendError}
        </p>
      )}
      <div className="flex items-center gap-2 border-t-2 border-dashed border-line/40 p-2.5">
        <input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            if (sendError) setSendError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send()
            }
          }}
          maxLength={500}
          placeholder={t('placeholder')}
          aria-label={t('placeholder')}
          className="h-12 min-w-0 flex-1 rounded-xl border-[2.5px] border-line bg-paper px-3 text-base font-medium text-ink placeholder:text-ink/75"
        />
        <Button
          variant="primary"
          onClick={() => { void send() }}
          disabled={!draft.trim() || sending}
          aria-label={t('send')}
          className="h-12 w-12 shrink-0 px-0"
        >
          <Send className="h-5 w-5" strokeWidth={2.4} aria-hidden />
        </Button>
      </div>
    </div>
  )
}

interface ChatPanelProps {
  open: boolean
  onClose: () => void
  unread?: ChatUnread
  onRead?: () => void
  /**
   * Liste d'amis et son rafraîchissement, fournis par la Navbar : elle tient
   * déjà `useFriends()` pour son badge, un second abonnement ici doublait les
   * requêtes /api/friends au montage de chaque page.
   */
  friends: Friend[]
  refreshFriends: () => Promise<void> | void
}

/** Panneau de chat (bouton header) : onglet Partie (salle en cours) + onglet Amis (conversations privées). */
export function ChatPanel({ open, onClose, unread, onRead, friends, refreshFriends }: ChatPanelProps) {
  const t = useTranslations('chat')
  const { user } = useAuth()
  const { room } = useOnlineRoom()
  const tCommon = useTranslations('common')
  const [tab, setTab] = useState<'game' | 'friends'>('game')
  const [friendId, setFriendId] = useState<string | null>(null)
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
  const [confirmBlockId, setConfirmBlockId] = useState<string | null>(null)
  const [blocking, setBlocking] = useState(false)

  useEffect(() => {
    if (!open) {
      setFriendId(null)
      setReportTarget(null)
      setConfirmBlockId(null)
    }
  }, [open])

  if (!user) return null

  const activeFriend = friends.find((f) => f.userId === friendId) ?? null
  const friendVisit = activeFriend && { userId: activeFriend.userId, name: activeFriend.displayName, look: activeFriend.look }

  /**
   * Blocage depuis la conversation : coupe l'amitié ET toute relance. On
   * revient à la liste, la conversation n'a plus lieu d'être.
   */
  const blockActiveFriend = async () => {
    if (!activeFriend || blocking) return
    setBlocking(true)
    try {
      const res = await fetch('/api/friends/blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId: activeFriend.userId }),
      })
      if (res.ok) {
        setConfirmBlockId(null)
        setFriendId(null)
        await refreshFriends()
      }
    } finally {
      setBlocking(false)
    }
  }

  const unreadDot = (count: number) => (
    <span className="flex h-6 min-w-[1.5rem] shrink-0 items-center justify-center rounded-full border-[1.5px] border-line bg-suit-red px-1.5 text-sm font-bold tabular-nums text-cream">
      {count > 9 ? '9+' : count}
    </span>
  )

  return (
    <BarPanel
      open={open}
      onClose={onClose}
      label={t('title')}
      header={
        activeFriend ? (
          <>
            <button type="button" onClick={() => setFriendId(null)} aria-label={t('back')} className={cn(panelIconButton, '-ml-3')}>
              <ArrowLeft className="h-5 w-5" strokeWidth={2.6} aria-hidden />
            </button>
            <h2 className="min-w-0 flex-1">
              <PlayerDoor player={friendVisit} className="flex min-h-[44px] max-w-full items-center gap-2">
                <PawnHead look={activeFriend.look} size={38} />
                <span className={panelTitle}>{activeFriend.displayName}</span>
              </PlayerDoor>
            </h2>
            <button
              type="button"
              onClick={() => setConfirmBlockId(activeFriend.userId)}
              aria-label={t('block')}
              title={t('block')}
              className={cn(panelIconButton, 'hover:text-red-300')}
            >
              <UserX className="h-5 w-5" strokeWidth={2.2} aria-hidden />
            </button>
          </>
        ) : (
          <h2 className={panelTitle}>{t('title')}</h2>
        )
      }
    >
      {confirmBlockId && activeFriend && (
        <Notice tone="error" className="m-3 mb-0">
          <p>{t('blockConfirm')}</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <Button variant="danger" size="game" onClick={() => void blockActiveFriend()} disabled={blocking}>
              {t('block')}
            </Button>
            <Button variant="quiet" size="game" onClick={() => setConfirmBlockId(null)}>
              {tCommon('cancel')}
            </Button>
          </div>
        </Notice>
      )}

      {!activeFriend && (
        <div className="grid grid-cols-2 gap-[2.5px] border-b-[2.5px] border-line bg-line">
          {(['game', 'friends'] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                'flex min-h-[48px] items-center justify-center gap-2 px-2 text-base font-bold transition-colors focus-visible:-outline-offset-4',
                tab === id ? 'bg-gold text-coal' : 'bg-sheet hover:bg-paper'
              )}
            >
              {t(id === 'game' ? 'tabGame' : 'tabFriends')}
              {id === 'game'
                ? (unread?.room ?? 0) > 0 && unreadDot(unread!.room)
                : Object.values(unread?.friends ?? {}).some((n) => n > 0) && (
                    <span className="h-3 w-3 rounded-full border-[1.5px] border-line bg-suit-red" />
                  )}
            </button>
          ))}
        </div>
      )}

      {/* `key` par cible : les deux conversations occupent le même
          emplacement, sans elle React réutiliserait l'instance (et sa
          liste) en passant d'un ami à la partie. */}
      {friendVisit ? (
        <ChatConversation
          key={`friend:${friendVisit.userId}`}
          target={{ scope: 'friend', friendUserId: friendVisit.userId }}
          senderOf={() => friendVisit}
          onRead={onRead}
          onReport={setReportTarget}
        />
      ) : tab === 'game' ? (
        <ChatConversation
          key="room"
          target={{ scope: 'room' }}
          senderOf={({ senderId, senderName }) => {
            const member = room?.members.find((m) => m.userId === senderId)
            return { userId: senderId, name: senderName, preferences: member?.preferences, level: member?.level }
          }}
          onRead={onRead}
          onReport={setReportTarget}
        />
      ) : friends.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-balance px-6 text-center text-base font-medium">
          {t('noFriends')}
        </div>
      ) : (
        <ul className="max-h-[50vh] overflow-y-auto px-4 py-1">
          {[...friends]
            .sort((a, b) => Number(b.isOnline) - Number(a.isOnline))
            .map((f) => (
              <li key={f.friendshipId} className="border-t-2 border-dashed border-line/40 first:border-t-0">
                <button
                  type="button"
                  onClick={() => setFriendId(f.userId)}
                  className="flex min-h-[52px] w-full items-center gap-2.5 py-2 text-left transition-colors hover:text-pop"
                >
                  <span
                    aria-hidden
                    className={cn('h-3 w-3 shrink-0 rounded-full border-2 border-line', f.isOnline ? 'bg-emerald-600' : 'bg-transparent')}
                  />
                  <span className="min-w-0 flex-1 truncate text-[17px] font-bold">{f.displayName}</span>
                  {(unread?.friends?.[f.userId] ?? 0) > 0 && unreadDot(unread!.friends[f.userId])}
                </button>
              </li>
            ))}
        </ul>
      )}

      {reportTarget && (
        <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />
      )}
    </BarPanel>
  )
}
