"use client"

import { useTranslations } from 'next-intl'
import { MessageSquareWarning } from 'lucide-react'

/**
 * Entrée « Signaler / Suggérer » du menu. Dans SON fichier, à
 * part du dialogue : la barre l'importe en dur (le menu est sur toutes les
 * pages) et, tant qu'il vivait dans FeedbackDialog.tsx, cet import statique
 * embarquait le dialogue entier — Radix Dialog, compression d'images — dans
 * le premier chargement de chaque visiteur, ce qui rendait le `dynamic()` du
 * dialogue sans effet sur le bundle.
 */
export function FeedbackMenuButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const t = useTranslations('feedback')

  return (
    <button type="button" onClick={onClick} className={className}>
      <MessageSquareWarning aria-hidden />
      {t('menuTitle')}
    </button>
  )
}
