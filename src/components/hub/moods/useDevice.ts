'use client'

import { useSyncExternalStore } from 'react'

const WIDE = '(min-width: 640px)'

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(WIDE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Ce qu'on pose au milieu de la table : un téléphone, ou l'écran d'une tablette ou d'un ordinateur. */
export function useDevice(): 'phone' | 'screen' {
  return useSyncExternalStore(subscribe, () => (window.matchMedia(WIDE).matches ? 'screen' : 'phone'), () => 'phone')
}
