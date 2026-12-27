"use client"

import { useTranslations } from 'next-intl'
import { PageTitle } from '@/components/layout/PageTitle'
import { Button } from '@/components/ui/button'

interface ResumeGamePromptProps {
  onResume: () => void
  onDiscard: () => void
}

/**
 * « Reprendre la partie en cours ? » commun aux jeux locaux : posé sur le
 * papier du site, sans fond ni hauteur d'écran.
 */
export function ResumeGamePrompt({ onResume, onDiscard }: ResumeGamePromptProps) {
  const tCommon = useTranslations('common')

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-1 flex-col justify-center gap-7 px-1 py-8">
      <PageTitle size="long" title={tCommon('resumeGame.title')} lead={tCommon('resumeGame.body')} />
      <div className="flex flex-col gap-2.5">
        <Button variant="primary" size="page" onClick={onResume}>
          {tCommon('resumeGame.resume')}
        </Button>
        <Button variant="quiet" size="gameLg" onClick={onDiscard}>
          {tCommon('resumeGame.newGame')}
        </Button>
      </div>
    </div>
  )
}
