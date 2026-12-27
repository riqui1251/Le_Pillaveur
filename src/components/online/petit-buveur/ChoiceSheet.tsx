"use client"

import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { CaseHeading } from '@/components/petit-buveur/CaseHeading'

/**
 * Fenêtre de décision du Petit Buveur en ligne (cible, verdict, pile ou face,
 * Chance, téléport) : feuille du bas sur mobile, centrée sur desktop. La même
 * feuille que la fenêtre d'effet du jeu local : la case en bandeau, la
 * question, puis ce qu'on touche.
 * Non fermable : la partie attend ce choix.
 *
 * Elle tient dans l'écran (max 92dvh) : bandeau fixe, contenu qui défile,
 * pied collé (`footer`) pour les actions rapides — à huit joueurs, le haut de
 * la feuille ne part plus au-dessus du viewport.
 */
/**
 * Le focus entre dans la feuille à l'ouverture : au clavier, Tab partait
 * sinon du bouton resté derrière le voile. Fonction de module : référence
 * stable, appelée au montage seulement.
 */
export function focusOnMount(el: HTMLElement | null) {
  el?.focus({ preventScroll: true })
}

export function ChoiceSheet({
  ariaLabel,
  caseLabel,
  caseType,
  aside,
  title,
  hint,
  children,
  footer,
}: {
  ariaLabel: string
  caseLabel: string
  /** Type de la case : son jeton et sa couleur (les mêmes que sur la carte de case). */
  caseType: string
  /** Sous le nom de la case : à qui elle s'applique. */
  aside?: ReactNode
  /** Ce qu'on demande au joueur. */
  title: string
  hint?: ReactNode
  children?: ReactNode
  /** Actions collées en bas de la feuille (Au hasard, Moi, verdict…). */
  footer?: ReactNode
}) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-[105] flex items-end justify-center bg-coal/70 p-3 sm:items-center sm:p-4"
    >
      <motion.div
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
        tabIndex={-1}
        ref={focusOnMount}
        // on-paper : le voile sombre passe ses encres claires à ce qu'il porte ; la feuille reprend celles du papier.
        className="on-paper z-[100] flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-[22px] border-[3px] border-line bg-sheet text-ink outline-none"
      >
        <CaseHeading
          caseType={caseType}
          className="shrink-0 px-4 sm:px-5"
          title={<p className="min-w-0 break-words font-poster text-[28px] leading-[0.95]">{caseLabel}</p>}
        >
          {aside}
        </CaseHeading>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 [@media(max-height:520px)]:py-2.5">
          <h2 className="text-balance font-poster text-[34px] leading-[0.95] [@media(max-height:520px)]:text-[26px]">{title}</h2>
          {hint && <div className="mt-1.5 text-pretty text-base font-medium leading-snug">{hint}</div>}
          {children && <div className="mt-4 [@media(max-height:520px)]:mt-2.5">{children}</div>}
        </div>
        {footer && (
          <div className="shrink-0 border-t-2 border-dashed border-line/40 px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-3 sm:px-5 [@media(max-height:520px)]:pb-3">
            {footer}
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}

/** Taille et retour à la ligne des boutons d'une feuille : « A bu 3 gorgées » tient sur deux lignes au téléphone. */
export const CHOICE_BUTTON = 'h-auto min-h-[3.5rem] min-w-0 whitespace-normal px-3 py-2'
