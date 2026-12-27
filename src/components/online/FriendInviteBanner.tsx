"use client"

import { useTranslations } from 'next-intl'
import { GameBadge } from '@/components/game/GameBadge'
import { X } from 'lucide-react'
import { useFriendInvites } from '@/hooks/useFriendInvites'
import { GAMES } from '@/lib/games'
import { Button } from '@/components/ui/button'

interface FriendInviteBannerProps {
  onJoin: (roomId: string) => void
  joining?: boolean
}

/** Bannière compacte listant les invitations de lobby reçues d'amis (lobby + hub /jeux). */
export function FriendInviteBanner({ onJoin, joining }: FriendInviteBannerProps) {
  const t = useTranslations('onlineLobby.invites')
  const { invites, declineInvite } = useFriendInvites()

  if (invites.length === 0) return null

  return (
    <div className="mb-4 space-y-2">
      {invites.map((invite) => {
        const game = GAMES.find((g) => g.id === invite.gameId)
        return (
          <div
            key={invite.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border-[2.5px] border-line bg-gold p-3.5 text-coal"
          >
            <div className="flex min-w-0 items-center gap-3">
              <GameBadge gameId={invite.gameId ?? ''} size="sm" />
              <p className="min-w-0 text-pretty text-base font-semibold leading-snug">
                {t('invitedYou', { name: invite.hostDisplayName, game: game?.title ?? invite.gameId ?? '' })}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="primary"
                size="game"
                disabled={joining}
                onClick={() => onJoin(invite.roomId)}
              >
                {t('join')}
              </Button>
              <button
                type="button"
                onClick={() => declineInvite(invite.id)}
                className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-gold-strong"
                aria-label={t('decline')}
              >
                <X className="h-5 w-5" strokeWidth={2.6} />
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
