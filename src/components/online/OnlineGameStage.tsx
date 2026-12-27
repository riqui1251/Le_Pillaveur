"use client"

import { useEffect, useRef, type ReactNode } from 'react'
import { ConnectionBanner } from '@/components/online/ConnectionBanner'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { cn } from '@/lib/utils'

interface OnlineGameStageProps {
  children: ReactNode
  /** Variante de la scène, ex. `overflow-hidden` pour un plateau qui gère son propre défilement. */
  className?: string
  /**
   * Bandeau « coupure réseau » en tête de scène (défaut : oui). `false` pour
   * un plateau LOCAL posé sur la scène (Petit Buveur) : la coupure d'une salle
   * en ligne n'y a rien à dire.
   */
  connectionBanner?: boolean
}

/**
 * Scène plein écran d'une partie, posée SOUS la barre du site et sa frange
 * (--bar-h, --fringe-h) et par-dessus la coquille de games/layout.tsx : même
 * papier que les pages, le joueur ne change pas de site au moment de jouer.
 *
 * Le bandeau de connexion est son PREMIER enfant (`sticky top-0` dans le flux
 * qui défile) : le jeu glisse de sa hauteur au lieu d'être recouvert, et celui
 * de la coquille, qui flottait par-dessus les premiers pixels, se tait.
 *
 * z-20, et pas plus : les barres fixes (z-30), la Navbar (z-40) et les
 * dialogues en portail (z-50) passent devant. La scène est un contexte
 * d'empilement : une surcouche rendue DEDANS sans portail reste sous la Navbar,
 * quel que soit son z-index.
 */
export function OnlineGameStage({ children, className, connectionBanner = true }: OnlineGameStageProps) {
  const { room } = useOnlineRoom()
  const stageRef = useRef<HTMLDivElement>(null)

  // Salle, règles puis partie se suivent dans le même conteneur : chaque écran
  // s'ouvrait à la hauteur où l'on avait laissé le précédent.
  const status = room?.status
  useEffect(() => {
    stageRef.current?.scrollTo({ top: 0 })
  }, [status])

  return (
    <div
      ref={stageRef}
      className={cn(
        // scroll-pb : un élément atteint au clavier ne s'arrête pas sous la barre d'action fixe.
        // !mt-0 : l'espacement vertical de la coquille (space-y) descendait la scène de 12 à 24 px sous la Navbar.
        // --stage-x : la marge qu'un écran d'attente posé ici se donne (OnlineGameSkeleton), que la page, elle, a déjà.
        'fixed inset-x-0 bottom-0 top-[calc(var(--bar-h)+var(--fringe-h))] z-20 !mt-0 flex [--stage-x:1rem] flex-col overflow-y-auto scroll-pb-36 bg-paper text-ink',
        className
      )}
    >
      {connectionBanner && <ConnectionBanner placement="stage" />}
      {children}
    </div>
  )
}
