"use client"

import { useLocale } from 'next-intl'
import { useSearchParams } from 'next/navigation'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * « Réessayer » de la page hors ligne : recharge la page que le joueur
 * voulait (`?from=/compte`, chemin SANS langue posé par le service worker),
 * ou le hub à défaut. Un chargement COMPLET (window.location), pas une
 * navigation client : c'est le worker qui décide alors — réseau revenu, la
 * vraie page ; toujours en panne, retour ici.
 *
 * `from` est une valeur d'URL : seul un chemin absolu du site passe (pas de
 * `//hote` qui enverrait ailleurs, pas de chemin relatif qui s'additionnerait).
 */
export function OfflineRetryButton({ label }: { label: string }) {
  const locale = useLocale()
  const searchParams = useSearchParams()
  const from = searchParams.get('from') ?? ''
  const target = from.startsWith('/') && !from.startsWith('//') ? `/${locale}${from}` : `/${locale}/jeux`

  return (
    <Button type="button" variant="primary" size="page" onClick={() => window.location.assign(target)} className="w-full gap-3">
      <RotateCcw aria-hidden className="h-7 w-7" strokeWidth={2.6} />
      {label}
    </Button>
  )
}
