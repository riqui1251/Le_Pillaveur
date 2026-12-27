import { useId } from 'react'
import { cn } from '@/lib/utils'

function Scallops({ width, height, className }: { width: number; height: number; className: string }) {
  const id = useId()
  const drop = height * 0.62
  const scallop = (x: number) =>
    `M${x} -2V${height * 0.315}a${width / 2} ${drop} 0 0 0 ${width} 0V-2Z`
  return (
    // `x="50%"` : le motif part du milieu, la frange tombe pareil des deux côtés.
    <svg aria-hidden className={cn('w-full', className)} height={height}>
      <pattern id={id} width={width * 2} height={height} patternUnits="userSpaceOnUse">
        <path d={scallop(0)} fill="var(--action)" />
        <path d={scallop(width)} fill="var(--carton)" />
        <path
          d={`${scallop(0)}${scallop(width)}`}
          fill="none"
          stroke="var(--coal)"
          strokeWidth={width > 30 ? 2.5 : 2}
        />
      </pattern>
      <svg x="50%" overflow="visible">
        <rect x={-width * 120} width={width * 240} height={height} fill={`url(#${id})`} />
      </svg>
    </svg>
  )
}

/** La frange du store : elle pend sous la barre du site, haute de `--fringe-h` (globals.css). */
export function AwningFringe({ compact = false, className }: { /** Festons de téléphone à toutes les largeurs (la démonstration du tuto). */ compact?: boolean; className?: string }) {
  return (
    <div aria-hidden className={cn('pointer-events-none', className)}>
      <Scallops width={26} height={19} className={cn('block', !compact && 'sm:hidden')} />
      {!compact && <Scallops width={40} height={28} className="hidden sm:block" />}
    </div>
  )
}
