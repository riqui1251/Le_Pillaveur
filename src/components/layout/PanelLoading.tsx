"use client"

import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Voile affiché le temps de télécharger un panneau, à sa PREMIÈRE ouverture :
 * sur mobile, le tiroir se referme avant que le morceau n'arrive et, sans ce
 * voile, rien ne répondait au tap tant que le réseau n'avait pas livré (sur
 * desktop, le bouton de la barre passe en style actif ; pas dans le tiroir).
 * Sans framer-motion, sur le même plan que les surcouches des panneaux.
 */
export function PanelLoading({ className }: { className?: string }) {
  const t = useTranslations('nav')
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t('loading')}
      className={cn('fixed inset-0 z-[60] flex items-center justify-center bg-coal/60', className)}
    >
      <Loader2 className="h-8 w-8 animate-spin text-cream" aria-hidden />
    </div>
  )
}
