"use client"

import { useCallback, useMemo, type ReactNode } from 'react'
import { RowNameDoor } from '@/components/ranking/row-name'
import type { CornerVisit } from '@/lib/corner/visit'
import { PlayerDoor } from './PlayerDoor'

/** Le bilan d'une partie en ligne : chaque ligne y mène au coin de son joueur. */
export function EndDoors({ people, children }: { people: readonly { name: string; visit?: CornerVisit }[]; children: ReactNode }) {
  // Par le nom, car la fiche d'un joueur s'en va avec lui. Porté deux fois (un bot, un joueur), il ne mène nulle part.
  const visits = useMemo(() => {
    const names = people.map(({ name }) => name)
    return new Map(people.map(({ name, visit }) => [name, names.indexOf(name) === names.lastIndexOf(name) ? visit : undefined]))
  }, [people])
  const door = useCallback(
    (name: string, pseudo: ReactNode) => {
      const visit = visits.get(name)
      if (!visit) return pseudo
      return (
        <PlayerDoor
          row
          from="end"
          player={visit}
          className="inline-block max-w-full overflow-hidden text-ellipsis align-bottom underline decoration-2 underline-offset-[3px]"
        >
          {pseudo}
        </PlayerDoor>
      )
    },
    [visits]
  )
  return <RowNameDoor.Provider value={door}>{children}</RowNameDoor.Provider>
}
