import { forwardRef, type HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

/** Une carte de bistrot : carton crème, cerné d'encre, avec son filet intérieur. */
export const BistroCard = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function BistroCard(
  { className, children, ...props },
  ref
) {
  return (
    <div ref={ref} className={cn('relative rounded-[20px] border-[2.5px] border-line bg-sheet text-ink', className)} {...props}>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-1.5 rounded-[13px] border-[1.5px] border-line"
      />
      {children}
    </div>
  )
})
