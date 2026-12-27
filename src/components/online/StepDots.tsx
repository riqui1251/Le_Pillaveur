import { cn } from '@/lib/utils'

/** Où l'on en est dans le tuto d'un jeu : un point par étape. */
export function StepDots({ count, current, className }: { count: number; current: number; className?: string }) {
  return (
    <div aria-hidden className={cn('flex gap-1.5', className)}>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cn('h-2.5 w-2.5 rounded-full border-2 border-line', i === current && 'bg-action')} />
      ))}
    </div>
  )
}
