import type { ReactNode } from 'react'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'
import { GameBadge } from './GameBadge'

/** Un jeu dans une liste de liens : son personnage, son nom, son accroche, ses repères. */
export function GameRow({
  gameId,
  href,
  title,
  titleAs: Title = 'h3',
  mark,
  text,
  children,
  className,
}: {
  gameId: string
  href: string
  title: string
  titleAs?: 'h2' | 'h3'
  /** Petit mot en face du nom : « À la une ». */
  mark?: ReactNode
  text?: ReactNode
  /** Les repères, l'un après l'autre : effectif, niveau… */
  children?: ReactNode
  className?: string
}) {
  return (
    <Link
      href={href}
      // Des dizaines par page : chacun se préchargerait en entier.
      prefetch={false}
      className={cn(
        'group/row flex gap-3 rounded-xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-focus',
        className
      )}
    >
      <GameBadge gameId={gameId} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <Title className="text-balance font-poster text-[26px] leading-[0.95] underline-offset-4 group-hover/row:underline">{title}</Title>
          {mark && <span className="shrink-0 text-sm font-bold text-pop">{mark}</span>}
        </div>
        {text && <p className="mt-1 text-pretty text-[15px] font-medium leading-snug">{text}</p>}
        {children && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-ink/75">{children}</div>
        )}
      </div>
    </Link>
  )
}
