'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { Crown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PetitBuveurT } from '../case-config'

export type CoinSide = 'pile' | 'face'

/** Une face de la pièce, en aplat cerné d'encre : son chiffre ou sa couronne. */
export function CoinFace({ side, className }: { side: CoinSide; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex items-center justify-center rounded-full border-[3px] border-coal text-coal',
        side === 'pile' ? 'bg-gold' : 'bg-gold-strong',
        className
      )}
    >
      <span className="absolute inset-[7%] rounded-full border-2 border-dashed border-coal/60" />
      {side === 'pile' ? (
        <span className="font-poster text-[52px] leading-none">1</span>
      ) : (
        <Crown className="h-1/2 w-1/2" strokeWidth={2.25} />
      )}
    </span>
  )
}

type CoinFlipProps = {
  result: CoinSide
  isFlipping: boolean
}

export function CoinFlip({ result, isFlipping }: CoinFlipProps) {
  const reduced = useReducedMotion()
  const landRotation = result === 'face' ? 180 : 0
  const spinRotations = 5 * 360 + landRotation
  // Moins d'animations : pas de 5 tours en 3D ni de ressort (framer-motion anime
  // en JS, la règle CSS prefers-reduced-motion ne le touche pas). Le suspense
  // reste : pièce neutre, résultat caché jusqu'à la fin du lancer.
  const spinning = isFlipping && !reduced
  const hideResult = isFlipping && Boolean(reduced)

  return (
    <div className="flex items-center justify-center py-3 [perspective:900px]">
      <motion.div
        className="relative h-32 w-32 [transform-style:preserve-3d]"
        initial={{ rotateY: 0 }}
        animate={
          spinning
            ? { rotateY: [0, spinRotations * 0.35, spinRotations * 0.72, spinRotations] }
            : { rotateY: hideResult ? 0 : landRotation }
        }
        transition={
          reduced
            ? { duration: 0 }
            : isFlipping
              ? {
                  duration: 2.1,
                  ease: [0.22, 0.68, 0.12, 1],
                  times: [0, 0.45, 0.78, 1],
                }
              : { type: 'spring', stiffness: 280, damping: 24 }
        }
      >
        {hideResult ? (
          <div
            aria-hidden
            className="absolute inset-0 flex items-center justify-center rounded-full border-[3px] border-coal bg-gold font-poster text-[64px] leading-none text-coal"
          >
            ?
          </div>
        ) : (
          <>
            <div
              className="absolute inset-0 [backface-visibility:hidden]"
              style={{ transform: 'rotateY(0deg) translateZ(2px)' }}
            >
              <CoinFace side="pile" className="h-full w-full" />
            </div>

            <div
              className="absolute inset-0 [backface-visibility:hidden]"
              style={{ transform: 'rotateY(180deg) translateZ(2px)' }}
            >
              <CoinFace side="face" className="h-full w-full" />
            </div>
          </>
        )}
      </motion.div>
    </div>
  )
}

export function getPileFaceOutcomeLabel(
  _choice: CoinSide,
  result: CoinSide,
  t: PetitBuveurT
): { won: boolean; label: string } {
  const resultLabel = t(`coinFlip.${result}`)
  const won = _choice === result
  return {
    won,
    label: won
      ? t('coinFlip.won', { result: resultLabel })
      : t('coinFlip.lost', { result: resultLabel }),
  }
}
