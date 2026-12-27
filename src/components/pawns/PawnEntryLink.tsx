"use client"

import { useTranslations } from 'next-intl'
import { ChevronRight } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useLocalPawnUnlocks } from '@/hooks/useLocalPawnUnlocks'
import { defaultPawnLook } from '@/lib/pawns/look'
import { accountPawn } from '@/lib/pawns/players'
import { cn } from '@/lib/utils'
import { ACCOUNT_ROW_CLASS } from '@/components/account/account-row'
import { localStartLook } from './pawn-screen'
import { PlayerPawn } from './PlayerPawn'

/** Ligne « Mon pion » du compte connecté, avec la miniature de son pion. */
export function AccountPawnLink({ onNavigate, className }: { onNavigate?: () => void; className?: string }) {
  const t = useTranslations('pawns.entry')
  const { user } = useAuth()
  if (!user) return null
  // Même graine qu'en partie en ligne (onlineTablePawns) : le pseudo de table.
  const look = accountPawn(user.onlinePreferences) ?? defaultPawnLook(user.displayName)
  return (
    <Link href="/pion" onClick={onNavigate} className={cn(ACCOUNT_ROW_CLASS, className)}>
      <PlayerPawn look={look} height={36} />
      <span className="min-w-0 flex-1">
        <span className="block">{t('account')}</span>
        <span className="block text-sm font-medium text-ink/80">{t('accountHint')}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
    </Link>
  )
}

/** Accès au pion d'un joueur local (feuille de personnalisation du joueur). */
export function LocalPlayerPawnLink({
  player,
  onNavigate,
  className,
}: {
  player: { id: string; preferences?: { pawn?: unknown } | null }
  onNavigate?: () => void
  className?: string
}) {
  const t = useTranslations('pawns.entry')
  const unlocks = useLocalPawnUnlocks()
  return (
    <Link
      href={{ pathname: '/pion', query: { joueur: player.id } }}
      onClick={onNavigate}
      className={cn(ACCOUNT_ROW_CLASS, className)}
    >
      <PlayerPawn look={localStartLook(player.preferences, player.id, unlocks)} height={36} />
      <span className="min-w-0 flex-1">
        <span className="block">{t('player')}</span>
        <span className="block text-sm font-medium text-ink/80">{t('playerHint')}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
    </Link>
  )
}
