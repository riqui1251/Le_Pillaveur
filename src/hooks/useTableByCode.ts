'use client'

import { useEffect, useState } from 'react'
import type { TvRoomDto } from '@/lib/online-room'
import { ROOM_CODE_LENGTH } from '@/lib/pending-join'

export type TableByCode = { state: 'searching' | 'unknown' | 'unreachable' } | { state: 'found'; room: TvRoomDto }

/**
 * La table qui porte ce code, lue avant d'y entrer et sans compte : la même
 * lecture publique que l'écran TV. Null tant que le code n'est pas entier.
 */
export function useTableByCode(code: string): TableByCode | null {
  const [answer, setAnswer] = useState<{ code: string; table: TableByCode } | null>(null)

  useEffect(() => {
    if (code.length !== ROOM_CODE_LENGTH) return
    const request = new AbortController()
    const settle = (table: TableByCode) => {
      if (!request.signal.aborted) setAnswer({ code, table })
    }
    void (async () => {
      try {
        const res = await fetch(`/api/tv/${code}/state`, { signal: request.signal })
        if (res.status === 404) return settle({ state: 'unknown' })
        const data = res.ok ? ((await res.json()) as { room?: TvRoomDto }) : null
        settle(data?.room ? { state: 'found', room: data.room } : { state: 'unreachable' })
      } catch {
        settle({ state: 'unreachable' })
      }
    })()
    return () => request.abort()
  }, [code])

  if (code.length !== ROOM_CODE_LENGTH) return null
  return answer?.code === code ? answer.table : { state: 'searching' }
}
