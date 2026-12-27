"use client"

import { useTranslations } from 'next-intl'
import { EyeOff } from 'lucide-react'
import { PageTitle } from '@/components/layout/PageTitle'
import { buttonVariants } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { Link } from '@/i18n/navigation'

/** À la place de la page d'un jeu que l'équipe a caché : la raison, et le chemin vers les autres jeux. */
export function GameUnavailableNotice() {
  const t = useTranslations('common.gameUnavailable')
  return (
    <div role="status" className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-1 flex-col justify-center gap-7 px-1 py-8">
      <PageTitle size="long" title={t('title')} lead={t('text')} />
      <Link href="/jeux" className={buttonVariants({ variant: 'primary', size: 'page' })}>
        {t('back')}
      </Link>
    </div>
  )
}

/** Bandeau de l'équipe au-dessus d'un jeu caché : elle le voit, les joueurs non. */
export function GameHiddenStaffBanner() {
  const t = useTranslations('common.gameUnavailable')
  return (
    <Notice role="note" icon={EyeOff} className="font-semibold">
      {t('staffBanner')}
    </Notice>
  )
}
