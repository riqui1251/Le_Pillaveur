import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const TITLE = {
  /** Un ou deux mots : « L’ambiance », « Mon pion ». */
  short: 'text-[clamp(3rem,17vw,4.125rem)] sm:text-[84px]',
  /** Quelques mots, ou un nom qu’on ne connaît pas d’avance. */
  long: 'text-[clamp(2.5rem,12vw,3.25rem)] sm:text-[64px]',
} as const

/** Le titre d’une page en lettres d’affiche, avec au besoin un repère au-dessus et une phrase dessous. */
export function PageTitle({
  eyebrow,
  title,
  lead,
  size = 'short',
  className,
  children,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  lead?: ReactNode
  size?: keyof typeof TITLE
  className?: string
  children?: ReactNode
}) {
  return (
    <header className={cn('min-w-0', className)}>
      {eyebrow && <p className="mb-1 text-[15px] font-bold text-pop">{eyebrow}</p>}
      <h1 className={cn('text-balance font-poster tracking-[-0.02em]', TITLE[size], 'leading-[0.86]')}>{title}</h1>
      {lead && <p className="mt-2.5 max-w-2xl text-pretty text-[16.5px] font-semibold leading-[1.3]">{lead}</p>}
      {children && <div className="mt-4">{children}</div>}
    </header>
  )
}

/** Titre d’une partie de page. */
export function SectionTitle({ id, as: Tag = 'h2', className, children }: { id?: string; as?: 'h2' | 'h3'; className?: string; children: ReactNode }) {
  return (
    <Tag id={id} className={cn('text-balance font-poster text-[34px] leading-[0.95] text-pop sm:text-[42px]', className)}>
      {children}
    </Tag>
  )
}
