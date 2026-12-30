"use client"

import { useEffect, useRef } from 'react'
import { reloadIfOutdated } from '@/lib/version-refresh'
import type { CornerStart } from './CornerScreen'

const KEY = 'lp-corner-reopen'
/** Au-delà, le joueur est passé à autre chose. */
const KEPT_MS = 60_000

/** Retient le coin ouvert, le temps d'un rechargement. Faux : le navigateur refuse de retenir quoi que ce soit. */
export function keepCorner(start: CornerStart): boolean {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), start }))
    return true
  } catch {
    return false
  }
}

/** Le coin retenu, rendu une seule fois. */
export function takeKeptCorner(): CornerStart | null {
  try {
    const kept = window.sessionStorage.getItem(KEY)
    window.sessionStorage.removeItem(KEY)
    const { at = 0, start = null } = JSON.parse(kept ?? '{}') as { at?: number; start?: CornerStart | null }
    return Date.now() - at < KEPT_MS ? start : null
  } catch {
    return null
  }
}

/**
 * Le coin s'ouvre toujours dans la version en ligne : un onglet en retard se
 * recharge, puis le rouvre tout seul.
 */
export function useFreshCorner(opened: CornerStart | null, open: (start: CornerStart) => void) {
  const reopened = useRef<CornerStart | null>(null)
  useEffect(() => {
    const kept = takeKeptCorner()
    if (!kept) return
    reopened.current = kept
    open(kept)
  }, [open])
  useEffect(() => {
    // Un coin rouvert ici ne vérifie plus rien : servie en retard une seconde fois
    // (réseau lent, page gardée hors ligne), la page se rechargerait sans fin.
    if (!opened || opened === reopened.current) return
    return reloadIfOutdated(() => keepCorner(opened))
  }, [opened])
}
