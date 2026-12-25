/**
 * Ce que l'appareil garde de La Rafale en solo :
 * - le meilleur score de la semaine, pour celui qui joue sans compte ou sans réseau (localStorage) ;
 * - la série finie qui attend un pseudo (sessionStorage, propre à l'onglet) : se connecter recharge
 *   la page, et le score joué juste avant doit lui survivre.
 */

import { getSafeStorage } from '@/lib/storage'
import { RAFALE_MAX_POINTS, RAFALE_ROUNDS, RAFALE_ROUND_POINTS } from './rounds'
import type { RafaleMeasure } from './solo'

const BEST_KEY = 'lp-rafale-solo'
const PENDING_KEY = 'lp-rafale-pending'

/** Un jeton de série vit trente minutes sur le serveur ; en dessous, pour ne pas promettre un envoi refusé. */
export const PENDING_LIFE_MS = 28 * 60_000

/** `points` et le détail des huit manches, sur cent. */
export type RafaleBest = { week: string; points: number; rounds: number[] }

export type PendingRafale = RafaleBest & {
  token: string
  measures: RafaleMeasure[]
  /** Heure de départ de la série (Date.now()). */
  startedAt: number
}

function parse(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

const isPoints = (n: unknown, max: number): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max

function readBest(value: Record<string, unknown> | null): RafaleBest | null {
  if (!value || typeof value.week !== 'string' || !isPoints(value.points, RAFALE_MAX_POINTS)) return null
  const { rounds } = value
  if (!Array.isArray(rounds) || rounds.length !== RAFALE_ROUNDS || !rounds.every((n) => isPoints(n, RAFALE_ROUND_POINTS))) return null
  return { week: value.week, points: value.points, rounds: rounds as number[] }
}

export function readDeviceBest(week: string): RafaleBest | null {
  const best = readBest(parse(getSafeStorage()?.getItem(BEST_KEY)))
  return best?.week === week ? best : null
}

/** Garde ce score s'il est le meilleur de la semaine sur cet appareil. */
export function keepDeviceBest(run: RafaleBest): { best: number; improved: boolean } {
  const before = readDeviceBest(run.week)
  if (before && before.points >= run.points) return { best: before.points, improved: false }
  try {
    getSafeStorage()?.setItem(BEST_KEY, JSON.stringify({ week: run.week, points: run.points, rounds: run.rounds }))
  } catch {
    // stockage plein ou refusé : le score reste à l'écran
  }
  return { best: run.points, improved: true }
}

function sessionStore(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function readPendingRafale(now: number): PendingRafale | null {
  const value = parse(sessionStore()?.getItem(PENDING_KEY))
  const best = readBest(value)
  if (!value || !best || typeof value.token !== 'string' || typeof value.startedAt !== 'number') return null
  if (!Array.isArray(value.measures) || now - value.startedAt > PENDING_LIFE_MS || value.startedAt > now) return null
  return { ...best, token: value.token, measures: value.measures as RafaleMeasure[], startedAt: value.startedAt }
}

/** Met une série en attente, sauf si une meilleure de la même semaine attend déjà. Rend celle qui est gardée. */
export function holdPendingRafale(run: PendingRafale, now: number): PendingRafale {
  const before = readPendingRafale(now)
  if (before && before.week === run.week && before.points > run.points) return before
  try {
    sessionStore()?.setItem(PENDING_KEY, JSON.stringify(run))
  } catch {
    // stockage refusé : le score s'envoie quand même tant que la page reste ouverte
  }
  return run
}

export function dropPendingRafale(token: string): void {
  try {
    const store = sessionStore()
    if (parse(store?.getItem(PENDING_KEY))?.token === token) store?.removeItem(PENDING_KEY)
  } catch {
    // rien à retirer
  }
}
