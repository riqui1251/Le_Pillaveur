"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { onDemandPanel } from '@/components/layout/on-demand'
import { isTourRunning, setTourRunning } from '@/lib/tour/storage'

/**
 * Tuto des nouveaux joueurs — point d'entrée, monté une fois pour tout le site.
 *
 * Volontairement minuscule : il ne porte qu'un booléen et la fonction qui
 * lance le tuto (page des jeux à la première visite, entrée « Revoir le
 * tuto » du menu). Tout le reste — bulle, moteur, écrans de démonstration,
 * textes — vit dans TourLayer, un morceau téléchargé SEULEMENT quand le tuto
 * s'ouvre : un joueur qui ne le voit jamais n'en reçoit pas un octet.
 */

type TourContextValue = {
  /** Un tuto est à l'écran. */
  active: boolean
  /** `offered` : proposé d'office, le joueur n'a rien demandé. */
  startTour: (options?: { offered?: boolean }) => void
}

const TourContext = createContext<TourContextValue>({ active: false, startTour: () => {} })

export function useTour(): TourContextValue {
  return useContext(TourContext)
}

const TourLayer = onDemandPanel(
  () => dynamic(() => import('./TourLayer').then((m) => m.TourLayer), { ssr: false }),
  ({ onClose }) => onClose()
)

export function TourProvider({ children }: { children: ReactNode }) {
  const [run, setRun] = useState<{ resume: boolean; offered?: boolean } | null>(null)

  // Un tuto était en cours dans cet onglet (rechargement de page) : on le
  // reprend, à l'étape de l'écran où se trouve le joueur.
  useEffect(() => {
    if (isTourRunning()) setRun({ resume: true })
  }, [])

  const startTour = useCallback(
    ({ offered = false }: { offered?: boolean } = {}) => setRun((current) => current ?? { resume: false, offered }),
    []
  )
  const close = useCallback(() => {
    setTourRunning(false)
    setRun(null)
  }, [])

  const value = useMemo(() => ({ active: run !== null, startTour }), [run, startTour])

  return (
    <TourContext.Provider value={value}>
      {children}
      {run && <TourLayer resume={run.resume} quiet={run.offered} onClose={close} />}
    </TourContext.Provider>
  )
}
