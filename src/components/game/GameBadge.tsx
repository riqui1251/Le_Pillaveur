"use client"

import { Mascot } from '@/components/hub/moods/Mascot'
import { gamePoster } from '@/lib/moods'
import { cn } from '@/lib/utils'

const SIZES = { sm: 'h-11 w-11 rounded-xl', md: 'h-14 w-14 rounded-2xl', lg: 'h-24 w-24 rounded-[20px]' } as const

/** Vignette d'un jeu : son personnage sur la couleur de son affiche. */
export function GameBadge({ gameId, size = 'md', className }: { gameId: string; size?: keyof typeof SIZES; className?: string }) {
  const { color, ink } = gamePoster(gameId)
  return (
    <span
      aria-hidden
      className={cn('grid shrink-0 place-items-center overflow-hidden border-2 border-coal', SIZES[size], className)}
      style={{ background: color, color: ink }}
    >
      <Mascot id={gameId} lazy className="h-[94%] w-[94%]" />
    </span>
  )
}
