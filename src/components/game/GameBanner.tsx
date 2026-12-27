"use client"

import type { CSSProperties } from 'react'
import { Mascot } from '@/components/hub/moods/Mascot'
import { gamePoster, posterBackground } from '@/lib/moods'
import { fitTitle } from '@/lib/moods/lettering'
import { cn } from '@/lib/utils'
import '@/styles/game-banner.css'

/** Plus grand corps permis selon le nombre de lignes, en part de la largeur du bandeau. */
const TITLE_CAP = [0.27, 0.23, 0.182] as const

/** L'affiche d'un jeu en bandeau, en tête d'une page qui parle de lui. `wide` : dans une page large ; `tall` : debout, comme au mur. */
export function GameBanner({
  gameId,
  title,
  as: Tag = 'h1',
  wide = false,
  tall = false,
  className,
}: {
  gameId: string
  title: string
  as?: 'h1' | 'h2' | 'p'
  wide?: boolean
  tall?: boolean
  className?: string
}) {
  const poster = gamePoster(gameId)
  const fitted = fitTitle(title, { width: tall ? 0.86 : 0.43, cap: (lines) => TITLE_CAP[lines - 1], tracking: -0.02 })
  return (
    <div
      data-wide={wide || undefined}
      data-tall={tall || undefined}
      className={cn('game-banner', className)}
      style={{ background: posterBackground(poster), color: poster.ink }}
    >
      <Mascot id={gameId} />
      <Tag
        className="game-banner-title"
        data-roofed={fitted.roofed || undefined}
        style={{ '--title-em': fitted.em.toFixed(3), '--title-cap': TITLE_CAP[fitted.lines.length - 1] } as CSSProperties}
      >
        {fitted.lines.map((line) => (
          <span key={line}>{line} </span>
        ))}
      </Tag>
    </div>
  )
}
