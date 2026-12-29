"use client"

import { useTranslations } from 'next-intl'
import { ChevronRight } from 'lucide-react'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { useAuth } from '@/hooks/useAuth'
import { accountLook } from '@/lib/corner/visit'
import { wallPalette } from '@/lib/corner/walls'
import { cn } from '@/lib/utils'

/** L'entrée du coin depuis le compte : son pion au comptoir, devant un mur de sa couleur. */
export function CornerEntry({ className }: { className?: string }) {
  const t = useTranslations('corner')
  const { user } = useAuth()
  const { openCorner } = useAccountSheets()
  if (!user) return null
  const look = accountLook(user)
  return (
    <button
      type="button"
      onClick={() => openCorner()}
      className={cn(
        'flex min-h-[118px] w-full items-stretch overflow-hidden rounded-[18px] border-[2.5px] border-line bg-sheet text-left text-ink transition-colors hover:bg-gold/40 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
        className
      )}
    >
      <span
        aria-hidden
        className="relative w-[104px] shrink-0 overflow-hidden border-r-[2.5px] border-line"
        style={{ background: wallPalette(look.specialEffect).base }}
      >
        <span className="absolute -inset-x-1 bottom-[-3px] h-[22px] border-[2.5px] border-coal bg-gold" />
        <PlayerPawn look={look.pawn} height={104} className="absolute bottom-[9px] left-1/2 max-w-none -translate-x-1/2" />
      </span>
      <span className="min-w-0 flex-1 self-center py-4 pl-4 pr-2">
        <span className="block font-poster text-[34px] leading-none text-pop">{t('title')}</span>
        <span className="mt-1.5 block text-balance text-[15px] font-medium leading-snug">{t('entry.hint')}</span>
      </span>
      <ChevronRight className="mr-3.5 h-6 w-6 shrink-0 self-center" strokeWidth={2.4} aria-hidden />
    </button>
  )
}
