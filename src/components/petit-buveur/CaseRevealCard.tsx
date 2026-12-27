"use client"

import { useEffect, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { CaseHeading } from './CaseHeading'
import { CaseToken } from './CaseToken'
import { playGameSound } from '@/lib/sound/game-sounds'

/**
 * Révélation de case — partagée local + online.
 *
 * Carte qui « flippe » à l'apparition, sous le bandeau de la FAMILLE de la
 * case (bonus vert, malus rouge, déplacement bleu, interaction jaune) avec
 * son icône : l'effet se lit d'un coup d'œil. `revealKey` relance l'animation
 * (et le son) à chaque nouvelle case.
 */
export function CaseRevealCard({
  caseType,
  label,
  revealKey,
  headerExtra,
  children,
  className,
}: {
  caseType: string
  /** Libellé traduit du type de case. */
  label: string
  /** Change à chaque NOUVELLE case pour rejouer flip + son (pas à chaque rendu). */
  revealKey: string | number
  /** Éléments additionnels dans la rangée d'en-tête (n° de case, dé…). */
  headerExtra?: ReactNode
  /** Détail sous l'en-tête (texte d'effet, défi…). */
  children?: ReactNode
  className?: string
}) {
  const reduced = useReducedMotion()

  useEffect(() => {
    playGameSound('reveal')
  }, [revealKey])

  return (
    <motion.div
      key={revealKey}
      initial={reduced ? { opacity: 0 } : { opacity: 0, rotateX: -80, scale: 0.96 }}
      animate={{ opacity: 1, rotateX: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      style={{ transformPerspective: 700 }}
      className={cn('overflow-hidden rounded-[18px] border-[2.5px] border-line bg-sheet', className)}
    >
      <CaseHeading
        caseType={caseType}
        token={
          <motion.span
            initial={reduced ? {} : { scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 16, delay: reduced ? 0 : 0.08 }}
            className="inline-flex"
            aria-hidden
          >
            <CaseToken caseType={caseType} size={40} className="border-coal" />
          </motion.span>
        }
        title={<span className="font-poster text-[28px] leading-[0.95]">{label}</span>}
        className="last:border-b-0"
      >
        {headerExtra}
      </CaseHeading>
      <div className="px-4 pb-3.5 pt-1.5 empty:hidden">{children}</div>
    </motion.div>
  )
}
