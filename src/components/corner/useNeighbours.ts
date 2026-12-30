"use client"

import { useCallback, useState } from 'react'
import type { Neighbours } from '@/lib/corner/visit'

export type NeighbourList = { people: Neighbours | null; failed: boolean; load: () => Promise<void> }

/** Chez qui passer. La liste d'avant reste affichée pendant qu'on la relit. */
export function useNeighbours(): NeighbourList {
  const [people, setPeople] = useState<Neighbours | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    setFailed(false)
    try {
      const res = await fetch('/api/online/corner/neighbours', { credentials: 'include', cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      setPeople(((await res.json()) as { neighbours: Neighbours }).neighbours)
    } catch {
      setFailed(true)
    }
  }, [])
  return { people, failed, load }
}
