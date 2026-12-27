import { cn } from '@/lib/utils'

/** Pastille à toucher, filtre ou petit choix : cernée d'encre, pleine quand elle est retenue. */
export function chipClass(active = false, className?: string): string {
  return cn(
    'inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-line px-3.5 text-sm font-bold transition-colors',
    'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
    active ? 'bg-coal text-cream' : 'bg-sheet text-ink hover:bg-gold/40',
    className
  )
}

/** Case à choisir dans une grille (icône, effet, cadre) : jaune quand elle est retenue, en pointillé tant qu'elle est verrouillée. */
export function tileClass(active = false, className?: string): string {
  return cn(
    'rounded-xl border-2 border-line transition-colors disabled:border-dashed disabled:border-line/50 disabled:bg-transparent',
    'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
    active ? 'bg-gold text-coal' : 'bg-sheet hover:bg-gold/40',
    className
  )
}
