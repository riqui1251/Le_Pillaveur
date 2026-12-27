import type { ComponentProps, ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

/** Le retour à la page d'avant, en tête d'une page intérieure. */
export function BackLink({ className, children, ...props }: Omit<ComponentProps<typeof Link>, 'children'> & { children: ReactNode }) {
  return (
    <Link
      {...props}
      className={cn('-ml-1 inline-flex min-h-[44px] items-center gap-2 px-1 text-[15px] font-bold underline-offset-4 hover:underline', className)}
    >
      <ArrowLeft aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.6} />
      {children}
    </Link>
  )
}
