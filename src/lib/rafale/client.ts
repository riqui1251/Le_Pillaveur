/** Les trois appels du téléphone au classement de La Rafale. Une panne de réseau n'est jamais une exception. */

import { RAFALE_ROUNDS } from './rounds'
import type { RafaleBoard, RafaleBoardPeriod, RafaleRun, RafaleScoreResponse } from './leaderboard'
import type { RafaleMeasure } from './solo'

/** `status` 0 : pas de réponse (hors ligne, délai dépassé). `error` : code à passer à apiErrorMessage. */
export type RafaleAnswer<T> = { ok: true; data: T } | { ok: false; status: number; error: string | null }

async function ask<T>(url: string, read: (json: Record<string, unknown>) => T | null, init: RequestInit = {}): Promise<RafaleAnswer<T>> {
  try {
    const res = await fetch(url, { credentials: 'include', cache: 'no-store', ...init })
    const json: unknown = await res.json().catch(() => null)
    const body = json && typeof json === 'object' ? (json as Record<string, unknown>) : {}
    const data = res.ok ? read(body) : null
    if (data) return { ok: true, data }
    return { ok: false, status: res.ok ? 0 : res.status, error: typeof body.error === 'string' ? body.error : null }
  } catch {
    return { ok: false, status: 0, error: null }
  }
}

function readRun(json: Record<string, unknown>): RafaleRun | null {
  const { week, endsAt, seed, token } = json
  if (typeof week !== 'string' || typeof endsAt !== 'number' || typeof seed !== 'string' || typeof token !== 'string') return null
  return { week, endsAt, seed, token }
}

function readBoard(json: unknown): RafaleBoard | null {
  if (!json || typeof json !== 'object') return null
  const board = json as RafaleBoard
  return Array.isArray(board.top) && typeof board.total === 'number' && typeof board.endsAt === 'number' ? board : null
}

/** Au-delà, la série part sans le serveur : le joueur a déjà touché son pion, il n'attend pas un réseau de cave. */
export const RAFALE_START_TIMEOUT_MS = 4_000

/** Demande une série classée ; null si le serveur ne répond pas à temps. */
export async function startRafaleRun(timeoutMs = RAFALE_START_TIMEOUT_MS): Promise<RafaleRun | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const answer = await ask('/api/rafale/start', readRun, { method: 'POST', signal: controller.signal })
  clearTimeout(timer)
  return answer.ok ? answer.data : null
}

export function sendRafaleScore(token: string, rounds: readonly RafaleMeasure[]): Promise<RafaleAnswer<RafaleScoreResponse>> {
  return ask(
    '/api/rafale/scores',
    (json) => {
      const board = readBoard(json.board)
      const { points, best, improved } = json
      return board && typeof points === 'number' && typeof best === 'number' ? { points, best, improved: improved === true, board } : null
    },
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, rounds: rounds.slice(0, RAFALE_ROUNDS) }),
    }
  )
}

export function fetchRafaleBoard(period: RafaleBoardPeriod, signal?: AbortSignal): Promise<RafaleAnswer<RafaleBoard>> {
  return ask(`/api/rafale/leaderboard?period=${period}`, readBoard, { signal })
}
