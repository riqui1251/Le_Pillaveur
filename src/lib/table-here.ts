import { getSafeStorage } from '@/lib/storage'

/**
 * La table réunie autour de cet appareil. Les joueurs cochés survivent des
 * semaines dans le stockage : proposer « Jouer à 4 » le lendemain, à quelqu'un
 * qui est seul, serait faux. On note donc QUAND la table a été réunie : tant
 * qu'elle est fraîche, le jeu suivant démarre sans redemander qui joue.
 */
export const TABLE_HERE_KEY = 'lp-table-here'
export const TABLE_HERE_MS = 12 * 60 * 60_000

export function isTableHereFresh(raw: string | null, now: number): boolean {
  const at = Number(raw)
  return raw !== null && Number.isFinite(at) && at <= now && now - at < TABLE_HERE_MS
}

export function readTableHere(): boolean {
  try {
    return isTableHereFresh(getSafeStorage()?.getItem(TABLE_HERE_KEY) ?? null, Date.now())
  } catch {
    return false
  }
}

export function noteTableHere(): void {
  try {
    getSafeStorage()?.setItem(TABLE_HERE_KEY, String(Date.now()))
  } catch {
    // Stockage indisponible : l'affiche redemandera qui joue.
  }
}
