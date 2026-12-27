"use client"

import { useEffect, useState } from 'react'

const COPIED_MS = 2000
/** Un échec reste plus longtemps : il faut le temps de le lire, puis de noter le code. */
const FAILED_MS = 4000

export type CopyFeedback = 'copied' | 'failed' | null

/** Le résultat d'une copie, affiché un instant puis oublié. */
export function useCopyFeedback() {
  const [feedback, setFeedback] = useState<CopyFeedback>(null)
  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(null), feedback === 'failed' ? FAILED_MS : COPIED_MS)
    return () => clearTimeout(timer)
  }, [feedback])
  return [feedback, setFeedback] as const
}
