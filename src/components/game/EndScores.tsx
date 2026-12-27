import { forwardRef, type ReactNode } from 'react'
import { BistroCard } from '@/components/ui/BistroCard'
import { cn } from '@/lib/utils'

/** Le mot de la fin d'une partie, en lettres d'affiche. La référence sert à y poser le focus. */
export const EndHeading = forwardRef<HTMLHeadingElement, { title: ReactNode; className?: string; children?: ReactNode }>(
  function EndHeading({ title, className, children }, ref) {
    return (
      <header className={cn('mx-auto w-full max-w-md text-center', className)}>
        <h2
          ref={ref}
          tabIndex={-1}
          className="text-balance font-poster text-[clamp(2.75rem,14vw,4rem)] tracking-[-0.02em] focus:outline-none sm:text-[76px] leading-[0.88]"
        >
          {title}
        </h2>
        {children && <div className="mt-2.5 space-y-1 text-pretty text-[16.5px] font-semibold leading-[1.3]">{children}</div>}
      </header>
    )
  }
)

/** Le bilan d'une partie, écrit comme une carte de bistrot : une `RankingRow` par joueur. */
export function EndScores({ title, className, children }: { title: ReactNode; className?: string; children: ReactNode }) {
  return (
    <BistroCard className={cn('mx-auto w-full max-w-md px-5 pb-4 pt-5', className)}>
      <h3 className="text-center font-poster text-[32px] leading-none text-pop">{title}</h3>
      <ol className="mt-2">{children}</ol>
    </BistroCard>
  )
}
