"use client"

import { useCallback, useRef } from 'react'
import { readServerClock, type ServerClock } from '@/lib/rafale/online-clock'

/** L'heure du serveur, recalée à chaque vue reçue. `at` : celle que porte la vue, null tant qu'il n'y en a pas. */
export function useServerNow(at: number | null): { serverNow: () => number; offsetMs: number } {
  const clock = useRef<ServerClock | null>(null)
  if (at !== null) clock.current = readServerClock(clock.current, at, Date.now())
  const serverNow = useCallback(() => Date.now() - (clock.current?.offsetMs ?? 0), [])
  return { serverNow, offsetMs: clock.current?.offsetMs ?? 0 }
}
