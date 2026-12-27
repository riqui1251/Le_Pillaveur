import type { ReactNode } from 'react'
import { PageTitle } from '@/components/layout/PageTitle'
import { cn } from '@/lib/utils'

interface HubShellProps {
  title: string
  subtitle: string
  children: ReactNode
  headerExtra?: ReactNode
  /** Sans titre ni accroche : l'écran posé dedans porte les siens. */
  compact?: boolean
}

/** Une page du site posée sur le papier : son titre d'affiche, sa phrase, puis son contenu. */
export function HubShell({ title, subtitle, children, headerExtra, compact = false }: HubShellProps) {
  return (
    // overflow-x-clip (pas hidden) : hidden créerait un scroll-container
    // qui casserait le position:sticky des enfants.
    <main className="relative min-h-screen overflow-x-clip text-ink">
      <div className={cn('container relative mx-auto max-w-6xl px-4 pb-16 sm:px-6', compact ? 'pt-3 sm:pt-4' : 'pt-6 sm:pt-10')}>
        {!compact && (
          <PageTitle title={title} lead={subtitle} className="mb-6 sm:mb-8">
            {headerExtra}
          </PageTitle>
        )}
        {compact && headerExtra && <div className="mb-3">{headerExtra}</div>}
        {children}
      </div>
    </main>
  )
}
