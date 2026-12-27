'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { HUB_CLOSED, hubViewSearch, parentHubView, readHubView, sameHubView, type HubView } from '@/lib/moods/view'

/** Marque posée sur les entrées d'historique ouvertes d'ici : les refermer, c'est revenir en arrière. */
const OPENED_HERE = 'lpHubView'

const addressOf = (view: HubView) => `${window.location.pathname}${hubViewSearch(window.location.search, view)}`

/**
 * L'écran ouvert sur le hub (envie, affiche), gardé dans l'adresse. L'état
 * local passe devant : l'écran s'ouvre au toucher, l'adresse suit.
 */
export function useHubView() {
  const [view, setView] = useState<HubView>(HUB_CLOSED)

  const sync = useCallback((next: HubView) => {
    setView((current) => (sameHubView(current, next) ? current : next))
  }, [])

  const open = useCallback((next: HubView) => {
    setView(next)
    window.history.pushState({ [OPENED_HERE]: true }, '', addressOf(next))
  }, [])

  /** Change l'affiche montrée sans empiler un écran de plus (le dé relancé). */
  const swap = useCallback((next: HubView) => {
    setView(next)
    window.history.replaceState({ [OPENED_HERE]: window.history.state?.[OPENED_HERE] }, '', addressOf(next))
  }, [])

  const close = useCallback(() => {
    const next = parentHubView(view)
    setView(next)
    // Ouvert d'ici : l'entrée du dessous est l'écran d'avant. Arrivé par un
    // lien direct : rien derrière dans l'historique du site, on réécrit l'adresse.
    if (window.history.state?.[OPENED_HERE]) window.history.back()
    else window.history.replaceState(null, '', addressOf(next))
  }, [view])

  return { view, sync, open, swap, close }
}

/**
 * Remonte la vue de l'adresse (lien direct, bouton retour). Ne rend rien : lu
 * par useSearchParams, il vit sous sa propre frontière Suspense pour que la
 * page parte entière dans le HTML du build.
 */
export function HubViewFromUrl({ onChange }: { onChange: (view: HubView) => void }) {
  const params = useSearchParams()
  const key = params.toString()
  useEffect(() => {
    // L'adresse du moment, pas `params` : pendant une transition, il a un temps de retard sur elle.
    onChange(readHubView(new URLSearchParams(window.location.search)))
  }, [key, onChange])
  return null
}
