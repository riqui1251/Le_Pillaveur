import type { HTMLAttributes } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const TONE = {
  /** À lire avant de continuer. */
  info: 'border-line bg-gold text-coal',
  plain: 'border-line bg-sheet text-ink',
  error: 'border-red-700 bg-red-500/10 font-bold text-red-300',
  success: 'border-emerald-700 bg-emerald-500/10 font-bold text-emerald-300',
} as const

/** Un mot de la maison dans la page : un conseil, un refus, ou « c’est fait ». */
export function Notice({
  tone = 'info',
  icon: Icon,
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: keyof typeof TONE; icon?: LucideIcon }) {
  return (
    <div
      className={cn('flex gap-2.5 rounded-2xl border-[2.5px] px-3.5 py-3 text-left text-[15px] leading-snug', TONE[tone], className)}
      {...props}
    >
      {Icon && <Icon aria-hidden className="mt-px h-5 w-5 shrink-0" strokeWidth={2.4} />}
      <div className="min-w-0 flex-1 text-pretty">{children}</div>
    </div>
  )
}
