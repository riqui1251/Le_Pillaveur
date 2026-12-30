"use client"

import { useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import { usePanelWait } from '@/components/layout/on-demand'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Voile affiché le temps de télécharger un panneau, à sa PREMIÈRE ouverture :
 * sur mobile, le tiroir se referme avant que le morceau n'arrive et, sans ce
 * voile, rien ne répondait au tap tant que le réseau n'avait pas livré (sur
 * desktop, le bouton de la barre passe en style actif ; pas dans le tiroir).
 * Sans framer-motion, sur le même plan que les surcouches des panneaux.
 *
 * Un réseau qui ne répond plus peut le laisser là deux minutes, par-dessus la
 * partie : au bout de deux secondes, un bouton permet d'y renoncer.
 */
export function PanelLoading({ className }: { className?: string }) {
  const t = useTranslations('nav')
  const tCommon = useTranslations('common')
  const { open, cancel } = usePanelWait()

  useEffect(() => {
    if (!open || !cancel) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, cancel])

  if (!open) return null
  return (
    <div className={cn('fixed inset-0 z-[60] flex flex-col items-center justify-center gap-6 bg-coal/60', className)}>
      <div role="status" aria-live="polite" aria-label={t('loading')}>
        <Loader2 className="h-8 w-8 animate-spin text-cream" aria-hidden />
      </div>
      {cancel && (
        <Button
          type="button"
          variant="quiet"
          size="game"
          onClick={cancel}
          // Opaque au survol aussi : sur le voile, la partie se lirait au travers.
          className="animate-[soiree-backdrop-in_.3s_ease-out_2s_backwards] hover:bg-gold"
        >
          {tCommon('cancel')}
        </Button>
      )}
    </div>
  )
}
