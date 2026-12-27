import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Les pièces de « La carte », le menu du site écrit comme une carte de
 * bistrot. À part de la barre : le tuto en montre une réplique.
 */

const focus = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-focus'

/** Un plat : une page du site, en grand ; celle où l'on est passe au rouge. */
export const menuCourse = cn(
  'block rounded-lg pb-3 pt-3.5 text-center font-poster text-[clamp(2.75rem,14vw,3.5rem)] leading-[0.95] tracking-[-0.02em] text-ink transition-colors hover:text-pop aria-[current=page]:text-pop',
  focus
)

/** Un à-côté : le tuto, l'application, les amis… Icône de 20 px puis libellé. */
export const menuExtra = cn(
  'flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg px-2 text-[17px] font-bold text-ink transition-colors hover:text-pop aria-[current=page]:text-pop [&>svg]:h-5 [&>svg]:w-5 [&>svg]:shrink-0',
  focus
)

function Heart() {
  return (
    <svg aria-hidden viewBox="-12 -12 24 26" className="h-[18px] w-[18px]" fill="currentColor">
      <path d="M0 12C-5.5 6.5-11.5 2-11.5-4A6 6 0 0 1 0-6.5 6 6 0 0 1 11.5-4C11.5 2 5.5 6.5 0 12Z" />
    </svg>
  )
}

export function MenuTitle({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-3.5 font-poster text-[36px] leading-none text-pop">
      <Heart />
      {children}
      <Heart />
    </p>
  )
}

export function MenuCount({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        'flex h-6 min-w-[1.5rem] items-center justify-center rounded-full border-[1.5px] border-line bg-gold px-1.5 text-sm font-bold text-coal',
        className
      )}
    >
      {children}
    </span>
  )
}
