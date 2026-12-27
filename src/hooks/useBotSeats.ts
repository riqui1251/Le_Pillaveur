"use client"

import { useMemo, useState } from 'react'
import { fitBotSeats } from '@/components/online/lobby-launch'

/**
 * La salle ne connaît qu'un NOMBRE de bots. À l'écran chacun a son siège et son
 * pion : celui qu'on touche est celui qui s'en va, sans attendre la réponse.
 */
export function useBotSeats(count: number, setCount: (count: number) => Promise<unknown>) {
  const [seated, setSeated] = useState<readonly number[]>([])
  const [leaving, setLeaving] = useState(false)
  const bots = useMemo(() => fitBotSeats(seated, leaving ? count - 1 : count), [seated, count, leaving])
  const remove = async (bot: number) => {
    if (leaving) return
    setSeated(bots.filter((other) => other !== bot))
    setLeaving(true)
    try {
      await setCount(count - 1)
    } finally {
      setLeaving(false)
    }
  }
  return { bots, remove }
}
