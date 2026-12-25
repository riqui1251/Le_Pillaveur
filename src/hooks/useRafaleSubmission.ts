"use client"

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { sendRafaleScore } from '@/lib/rafale/client'
import { dropPendingRafale, type PendingRafale } from '@/lib/rafale/device'
import type { RafaleScoreResponse } from '@/lib/rafale/leaderboard'

export type RafaleSubmission =
  /** Aucune série à classer. */
  | { status: 'idle' }
  /** Session en cours de lecture. */
  | { status: 'checking' }
  /** Visiteur : il lui faut un pseudo pour entrer au classement. */
  | { status: 'guest' }
  | { status: 'sending' }
  | { status: 'sent'; response: RafaleScoreResponse }
  /** `error` : code du serveur, null si le réseau n'a pas répondu ; `retry` null quand ce score ne passera jamais. */
  | { status: 'failed'; error: string | null; retry: (() => void) | null }

type Outcome = { key: string; submission: RafaleSubmission }

/**
 * Envoie une série finie au classement dès qu'il y a un compte pour la porter : tout de suite pour
 * un joueur connecté, juste après la création du pseudo (ou le retour de la connexion) sinon.
 */
export function useRafaleSubmission(run: PendingRafale | null): RafaleSubmission {
  const { user, loading, refresh } = useAuth()
  const [attempt, setAttempt] = useState(0)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const userId = user?.id ?? null
  const key = run && userId ? `${run.token}:${userId}:${attempt}` : null

  useEffect(() => {
    if (!run || !key) return
    let alive = true
    void sendRafaleScore(run.token, run.measures).then((answer) => {
      if (answer.ok) {
        dropPendingRafale(run.token)
        if (alive) setOutcome({ key, submission: { status: 'sent', response: answer.data } })
        return
      }
      // Session perdue entre-temps : relue, elle ramène l'écran au choix d'un pseudo.
      if (answer.status === 401) void refresh()
      const final = answer.status === 400 || answer.status === 409
      if (final) dropPendingRafale(run.token)
      if (alive) setOutcome({ key, submission: { status: 'failed', error: answer.error, retry: final ? null : retry } })
    })
    return () => {
      alive = false
    }
  }, [run, key, refresh, retry])

  if (!run) return { status: 'idle' }
  if (!key) return { status: loading ? 'checking' : 'guest' }
  return outcome?.key === key ? outcome.submission : { status: 'sending' }
}
