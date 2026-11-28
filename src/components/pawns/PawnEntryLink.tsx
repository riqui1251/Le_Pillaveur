"use client"

import { useTranslations } from 'next-intl'
import { ChevronRight } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useLocalPawnUnlocks } from '@/hooks/useLocalPawnUnlocks'
import { defaultPawnLook } from '@/lib/pawns/look'
import { accountPawn } from '@/lib/pawns/players'
import { cn } from '@/lib/utils'
import { localStartLook } from './pawn-screen'
import { PlayerPawn } from './PlayerPawn'

const ROW_CLASS =
  'flex w-full min-h-[48px] items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2 text-sm font-semibold text-white/80 transition-colors hover:bg-white/[0.06]'

/** Ligne « Mon pion » du compte connecté, avec la miniature de son pion. */
export function AccountPawnLink({ onNavigate, className }: { onNavigate?: () => void; className?: string }) {
  const t = useTranslations('pawns.entry')
  const { user } = useAuth()
  if (!user) return null
  // Même graine qu'en partie en ligne (onlineTablePawns) : le pseudo de table.
  const look = accountPawn(user.onlinePreferences) ?? defaultPawnLook(user.displayName)
  return (
    <Link href="/pion" onClick={onNavigate} className={cn(ROW_CLASS, className)}>
      <PlayerPawn look={look} height={36} />
      <span className="min-w-0 flex-1">
        <span className="block">{t('account')}</span>
        <span className="block truncate text-xs font-normal text-white/50">{t('accountHint')}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-white/40" aria-hidden />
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
      className={cn(ROW_CLASS, className)}
    >
      <PlayerPawn look={localStartLook(player.preferences, player.id, unlocks)} height={36} />
      <span className="min-w-0 flex-1">
        <span className="block">{t('player')}</span>
        <span className="block text-xs font-normal text-white/50">{t('playerHint')}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-white/40" aria-hidden />
    </Link>
  )
}
