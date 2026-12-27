"use client"

import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'

const STEPS = [
  { key: 'a', label: 'rule' },
  { key: 'b', label: 'drinks' },
  { key: 'c', label: 'end' },
] as const

/** Le jeu a-t-il un tuto de soirée ? Un jeu ajouté par l'équipe depuis la Supervision n'en a pas : les écrans cachent alors le titre « comment on joue ». */
export function useHasTutorial(gameId: string): boolean {
  const t = useTranslations('soiree')
  return t.has(`tutorials.${gameId}.a`)
}

/**
 * Le tuto d'un jeu en trois temps (le principe, les gorgées, la fin), écrit
 * pour une table qui joue sur un seul téléphone — soiree.tutorials.<jeu>.
 */
export function TutorialSteps({ gameId, soft, className }: { gameId: string; soft: boolean; className?: string }) {
  const t = useTranslations('soiree')
  const hasTutorial = useHasTutorial(gameId)
  if (!hasTutorial) return null
  return (
    <div className={cn('space-y-3', className)}>
      <ol className="space-y-3">
        {STEPS.map(({ key, label }, i) => (
          <li key={key} className="soiree-deal flex gap-3" style={{ animationDelay: `${120 + i * 110}ms` }}>
            <span aria-hidden className="w-6 shrink-0 pt-0.5 text-center font-poster text-[40px] leading-[0.8] text-pop">
              {i + 1}
            </span>
            <div className="min-w-0">
              <p className="font-poster text-[25px] leading-none">{t(`intro.steps.${label === 'drinks' && soft ? 'points' : label}`)}</p>
              <p className="mt-1 text-pretty text-[17px] font-medium leading-[1.34]">{t(`tutorials.${gameId}.${key}`)}</p>
            </div>
          </li>
        ))}
      </ol>
      {soft && <p className="text-[15px] font-medium text-ink/75">{t('intro.softNote')}</p>}
    </div>
  )
}
