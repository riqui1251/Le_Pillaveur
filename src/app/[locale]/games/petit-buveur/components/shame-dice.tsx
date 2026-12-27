'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import type { PetitBuveurT } from '../case-config'

const DICE_DOT_POSITIONS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
}

export function DiceFace({ value, label }: { value: number; label: string }) {
  const face = Math.min(6, Math.max(1, value))
  const dots = DICE_DOT_POSITIONS[face]

  return (
    <div
      className="grid h-28 w-28 grid-cols-3 grid-rows-3 gap-1.5 rounded-[20px] border-[3px] border-coal bg-carton p-3"
      aria-label={label}
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <div key={i} className="flex items-center justify-center">
          {dots.includes(i) ? (
            <span className="h-[18px] w-[18px] rounded-full bg-coal" />
          ) : null}
        </div>
      ))}
    </div>
  )
}

type ShameDiceProps = {
  displayValue: number
  isRolling: boolean
}

export function ShameDice({ displayValue, isRolling }: ShameDiceProps) {
  const t = useTranslations('games.petit-buveur.shameDice')
  const reduced = useReducedMotion()

  return (
    <motion.div
      className="relative flex items-center justify-center py-2"
      animate={
        isRolling && !reduced
          ? {
              rotate: [0, 18, -14, 22, -8, 12, 0],
              scale: [1, 1.08, 0.96, 1.1, 0.98, 1.04, 1],
              y: [0, -6, 2, -8, 0],
            }
          : { rotate: 0, scale: 1, y: 0 }
      }
      transition={
        isRolling && !reduced
          ? { duration: 0.85, ease: 'easeInOut', times: [0, 0.15, 0.3, 0.5, 0.7, 0.85, 1] }
          : { type: 'spring', stiffness: 320, damping: 22 }
      }
    >
      <DiceFace value={displayValue} label={t('diceLabel', { value: displayValue })} />
    </motion.div>
  )
}

export function getDeHonteOutcomeLabel(value: number, t: PetitBuveurT): string {
  if (value <= 2) return t('shameDice.safe')
  if (value <= 4) return t('shameDice.twoSips')
  if (value === 5) return t('shameDice.advance')
  return t('shameDice.back')
}

export function buildDeHonteDescription(
  roll: number,
  playerHtml: string,
  t: PetitBuveurT
): string {
  const placeholders = { player: '__HTML_player__' }
  let key: string
  const values: Record<string, string | number> = { roll, ...placeholders }

  if (roll <= 2) key = 'shameDice.outcomeSafe'
  else if (roll <= 4) key = 'shameDice.outcomeDrink'
  else if (roll === 5) key = 'shameDice.outcomeAdvance'
  else key = 'shameDice.outcomeBack'

  return t(key, values).replaceAll('__HTML_player__', playerHtml)
}
