"use client"

import type { ReactNode } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'

/**
 * Feuille du bas commune à la connexion et à « Mon compte » ouvertes depuis la
 * barre : un seul gabarit, pour qu'une feuille du site se reconnaisse d'un
 * écran à l'autre. Au-delà de 640 px, elle se pose au centre.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  eyebrow,
  description,
  children,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  eyebrow?: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
}) {
  const tCommon = useTranslations('common')
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-coal/60 data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-[26px] border-x-[2.5px] border-t-[2.5px] border-line bg-paper px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 text-ink data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
            'sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[26px] sm:border-b-[2.5px] sm:px-6 sm:pt-5',
            className
          )}
        >
          <div aria-hidden className="mx-auto h-1.5 w-12 shrink-0 rounded-full bg-ink/25 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {eyebrow && <p className="mb-0.5 text-[15px] font-bold text-pop">{eyebrow}</p>}
              <DialogPrimitive.Title className="text-balance font-poster text-[clamp(2.375rem,11.5vw,3rem)] leading-[0.9] tracking-[-0.01em] text-ink">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1.5 text-base font-semibold leading-snug">{description}</DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label={tCommon('close')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[2.5px] border-line bg-sheet text-ink transition-colors hover:bg-gold/40 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <X className="h-5 w-5" strokeWidth={2.6} aria-hidden />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
