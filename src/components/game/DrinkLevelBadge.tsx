import { useTranslations } from 'next-intl'
import type { GameDrinkLevel } from '@/lib/games'
import { cn } from '@/lib/utils'

/** Les trois crans pleins, de l'ambre au rouge ; les encres du support les gardent lisibles sur papier comme sur tapis. */
const STEP_COLORS = ['rgb(var(--t-amber-rgb))', '#c2410c', 'rgb(var(--t-red-rgb))'] as const

/** Une goutte puis trois crans : un, deux ou trois remplis. */
export function DrinkLevelGauge({ level, className }: { level: GameDrinkLevel; className?: string }) {
  return (
    <svg viewBox="0 0 42 12" aria-hidden className={cn('h-3 w-[42px] shrink-0', className)}>
      <path d="M4.5 0.8C4.5 0.8 1 5 1 7.6a3.5 3.5 0 0 0 7 0C8 5 4.5 0.8 4.5 0.8z" fill={STEP_COLORS[0]} />
      {[0, 1, 2].map((index) => (
        <rect key={index} x={12 + index * 10.5} y={4} width={9} height={5} rx={1.5} fill={index < level ? STEP_COLORS[index] : 'rgb(var(--ink-rgb) / 0.2)'} />
      ))}
    </svg>
  )
}

type DrinkLevelBadgeProps = {
  level: GameDrinkLevel
  /** `icons` : la jauge seule, là où la place manque (le niveau passe au lecteur d'écran et à l'infobulle). */
  variant?: 'label' | 'icons'
  className?: string
}

/**
 * Ce qu'un jeu fait boire (GameMeta.drinkLevel, réglable par l'équipe) : jauge
 * + mot. Sans état ni effet, comme DifficultyBadge : rendu aussi bien par une
 * page serveur que par un écran client. La classe `drink-level` le fait
 * disparaître en ambiance « Sans alcool » (règle dans globals.css).
 */
export function DrinkLevelBadge({ level, variant = 'label', className }: DrinkLevelBadgeProps) {
  const t = useTranslations('common.drinkLevel')
  const word = t(`levels.${level}`)
  const spoken = t('aria', { level: word })

  if (variant === 'icons') {
    return (
      <span role="img" aria-label={spoken} title={spoken} className={cn('drink-level inline-flex items-center', className)}>
        <DrinkLevelGauge level={level} />
      </span>
    )
  }

  return (
    <span
      title={spoken}
      className={cn('drink-level inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold leading-none text-ink', className)}
    >
      <DrinkLevelGauge level={level} />
      <span aria-hidden>{t(`short.${level}`)}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  )
}
