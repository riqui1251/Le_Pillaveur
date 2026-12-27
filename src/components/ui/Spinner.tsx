import { cn } from '@/lib/utils'

/** Roue d'attente au milieu de la place laissée ; `label` la dit au lecteur d'écran. */
export function Spinner({ label, className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex justify-center py-12', className)}>
      <div aria-hidden className="h-8 w-8 animate-spin rounded-full border-[3px] border-ink/20 border-t-pop" />
      {label && <span className="sr-only">{label}</span>}
    </div>
  )
}
