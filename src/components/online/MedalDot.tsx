import { cn } from '@/lib/utils'

/** Plaques du podium : or, argent, bronze — aplats cernés, l'aria-label dit le rang. */
const MEDAL_STYLES = ['bg-gold', 'bg-[#cfd5da]', 'bg-[#d99a63]']

export function MedalDot({ position, className }: { position: number; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-coal pt-px font-poster text-[18px] leading-none text-coal',
        MEDAL_STYLES[position - 1],
        className
      )}
      aria-label={`#${position}`}
    >
      {position}
    </span>
  )
}
