"use client"

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { useAuth } from '@/hooks/useAuth'
import { visitOf, type Passerby } from '@/lib/corner/visit'
import { cn } from '@/lib/utils'
import type { CornerStart } from './CornerScreen'

/**
 * Le nom d'un joueur, où qu'il s'affiche : le toucher mène à son coin, ou au
 * sien quand c'est soi. Sans compte, juste le nom : un coin ne s'ouvre qu'aux
 * joueurs connectés.
 */
export function PlayerDoor({
  player,
  row = false,
  from,
  className,
  children,
}: {
  /** null : personne derrière ce nom (pseudo masqué). */
  player: Passerby | null
  /** Toute la ligne se touche : son conteneur `relative` le plus proche. */
  row?: boolean
  /** D'où l'on vient, quand ce n'est pas du site lui-même. */
  from?: CornerStart['from']
  className?: string
  children: ReactNode
}) {
  const t = useTranslations('corner')
  const { user } = useAuth()
  const { openCorner } = useAccountSheets()
  if (!user || !player) return <span className={className}>{children}</span>
  const mine = player.userId === user.id
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={mine ? `${player.name}. ${t('title')}` : t('note.visit', { name: player.name })}
      onClick={() => openCorner({ from, visit: mine ? undefined : visitOf(player) })}
      className={cn(
        'text-left underline-offset-4 transition-colors hover:text-pop hover:underline',
        row
          ? "after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-[3px] focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus"
          : 'rounded-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-1 focus-visible:outline-focus',
        className
      )}
    >
      {children}
    </button>
  )
}
