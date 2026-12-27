import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { getCaseMeta, type CaseFamily } from '@/lib/petit-buveur/case-families'
import { CaseToken } from './CaseToken'

/** La famille de la case en aplat : cadeau vert, punition rouge, déplacement bleu, défi et choix jaunes. */
export const CASE_BAND: Record<CaseFamily, string> = {
  bonus: 'bg-emerald-700 text-cream',
  malus: 'bg-suit-red text-cream',
  move: 'bg-chip-blue text-cream',
  interactive: 'bg-gold text-coal',
  neutral: 'bg-paper text-ink',
}

/** Bandeau d'une case : son jeton, son nom, et ce qui l'accompagne. La même tête pour la carte et la fenêtre d'effet. */
export function CaseHeading({
  caseType,
  title,
  tokenSize = 44,
  token = <CaseToken caseType={caseType} size={tokenSize} className="border-coal" />,
  children,
  className,
}: {
  caseType: string
  title: ReactNode
  tokenSize?: number
  /** Le jeton, quand il est animé par l'appelant. */
  token?: ReactNode
  /** À droite du nom, ou dessous s'il manque de place. */
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-3 border-b-[2.5px] border-coal px-3 py-2', CASE_BAND[getCaseMeta(caseType).family], className)}>
      {token}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
        {title}
        {children}
      </div>
    </div>
  )
}
