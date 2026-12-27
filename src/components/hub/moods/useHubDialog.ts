'use client'

import { useState } from 'react'
import { useTour } from '@/components/tour/TourProvider'

const ignore = (event: { preventDefault: () => void }) => event.preventDefault()

/**
 * Le comportement commun des deux écrans du hub (une envie, une affiche).
 * Pendant le tuto, sa bulle est par-dessus : une fenêtre modale la rendrait
 * intouchable, et Échap lui appartient. Le tuto fini, l'écran déjà ouvert reste
 * comme il est : redevenir modal le remonterait, animation comprise.
 */
export function useHubDialog(open: boolean) {
  const { active: tour } = useTour()
  const [modal, setModal] = useState(true)
  const wanted = !tour && (modal || !open)
  if (wanted !== modal) setModal(wanted)
  return {
    tour,
    modal: wanted,
    contentProps: { onInteractOutside: ignore, ...(tour && { onEscapeKeyDown: ignore }) },
  }
}
