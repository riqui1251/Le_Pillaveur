"use client"

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { PawnHead } from '@/components/corner/PawnFace'
import { ReactionRow } from '@/components/corner/ReactionRow'
import { useAuth, type AuthUser } from '@/components/providers/AuthProvider'
import { reactAtTable } from '@/hooks/table-reactions'
import type { Reaction } from '@/lib/corner/reactions'
import { accountLook } from '@/lib/corner/visit'

function useReactions(user: AuthUser, roomId: string) {
  const look = useMemo(() => accountLook(user), [user])
  return { look, onReact: (reaction: Reaction) => reactAtTable(roomId, user.id, reaction) }
}

function Strip({ user, roomId }: { user: AuthUser; roomId: string }) {
  return (
    <div className="lobby-table-react">
      <ReactionRow wrap {...useReactions(user, roomId)} className="justify-center" />
    </div>
  )
}

/** Sur un grand écran : les huit réactions, sous la table. */
export function TableReactions({ roomId }: { roomId: string }) {
  const { user } = useAuth()
  return user && <Strip user={user} roomId={roomId} />
}

/** On réagit en regardant la table : elle vient se placer au-dessus de la barre dépliée, si elle n'y est pas déjà. */
function showTable(bar: HTMLElement) {
  const scene = document.querySelector('.lobby-table-scene')
  if (!scene) return
  const free = (bar.closest('.lobby-bar') ?? bar).getBoundingClientRect().top
  const { top, bottom } = scene.getBoundingClientRect()
  const { scrollMarginTop } = getComputedStyle(scene)
  if (bottom <= free && top >= (Number.parseFloat(scrollMarginTop) || 0)) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  scene.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
}

function Bar({ user, roomId, children }: { user: AuthUser; roomId: string; children: ReactNode }) {
  const t = useTranslations('corner')
  const { look, onReact } = useReactions(user, roomId)
  const [open, setOpen] = useState(false)
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open && ref.current) showTable(ref.current)
  }, [open])
  return (
    <div ref={ref} className="lobby-bar-react" data-open={open || undefined}>
      {open && (
        <div id={id} className="lobby-bar-reactions">
          <ReactionRow look={look} onReact={onReact} />
        </div>
      )}
      <div className="lobby-bar-main">
        <button
          type="button"
          className="lobby-react"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
        >
          <PawnHead look={look} size={36} />
          {t('react')}
        </button>
        <div>{children}</div>
      </div>
    </div>
  )
}

/** Sur un téléphone : son propre pion à côté du grand bouton, et les huit réactions au-dessus une fois touché. */
export function BarReactions({ roomId, children }: { roomId: string; children: ReactNode }) {
  const { user } = useAuth()
  return user ? (
    <Bar user={user} roomId={roomId}>
      {children}
    </Bar>
  ) : (
    children
  )
}
