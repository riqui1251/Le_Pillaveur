"use client"

import { useLayoutEffect, useRef, type MutableRefObject } from 'react'
import { cn } from '@/lib/utils'
import { Mascot } from './Mascot'
import { boxOf, prefersReducedMotion, type Box } from './origin'

/**
 * Le personnage prend son élan depuis l'endroit où on l'a vu en dernier, au
 * lieu d'apparaître. `seen` passe d'un écran à l'autre : chacun y laisse la
 * place qu'occupait le sien en s'en allant.
 */
export function Hero({ id, seen, className }: { id: string; seen: MutableRefObject<Box | null>; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const hero = ref.current
    if (!hero) return
    const from = seen.current
    const to = boxOf(hero)
    if (from && to.width && hero.animate && !prefersReducedMotion()) {
      hero.animate(
        [
          { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` },
          { transform: 'none' },
        ],
        { duration: 520, easing: 'cubic-bezier(.25,1.15,.35,1)' }
      )
    }
    return () => {
      seen.current = boxOf(hero)
    }
  }, [seen])
  return (
    <div ref={ref} className={cn('mood-hero', className)}>
      <Mascot id={id} />
    </div>
  )
}
