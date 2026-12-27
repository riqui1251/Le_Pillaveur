"use client"

import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { X } from 'lucide-react'

export const panelIconButton =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink transition-colors hover:bg-gold/40'

export const panelTitle = 'min-w-0 truncate py-1 font-poster text-[30px] leading-none'

/** Panneau accroché sous la barre du site, du côté de ses boutons : les amis, la discussion. */
export function BarPanel({
  open,
  onClose,
  label,
  header,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  header: ReactNode
  children: ReactNode
}) {
  const t = useTranslations('nav')
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[60] bg-coal/60"
            aria-hidden
          />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ type: 'spring', damping: 26, stiffness: 340 }}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className="fixed left-3 right-3 top-[calc(env(safe-area-inset-top)+var(--bar-h)+var(--fringe-h)+0.5rem)] z-[61] mx-auto max-w-sm overflow-hidden rounded-[22px] border-[3px] border-line bg-sheet text-ink sm:left-auto sm:right-4 sm:mx-0 sm:w-96"
          >
            <div className="flex items-center border-b-2 border-dashed border-line/40 py-1 pl-4 pr-1">
              <div className="flex min-w-0 flex-1 items-center gap-1">{header}</div>
              <button type="button" onClick={onClose} aria-label={t('closeMenu')} className={panelIconButton}>
                <X className="h-5 w-5" strokeWidth={2.6} aria-hidden />
              </button>
            </div>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
