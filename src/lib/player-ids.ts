import { getSafeStorage } from '@/lib/storage'
import type { Player } from '@/lib/players'
import { getSelectedPlayerIds, setSelectedPlayerIds } from '@/lib/selectedPlayers'
import { SOIREE_BANDES_KEY, SOIREE_EVENT, SOIREE_HISTORY_KEY, SOIREE_STORAGE_KEY } from '@/lib/soiree/storage'

const keyOf = (player: Player) => player.name.trim().toLowerCase()

/** Joueurs d'ici qui ont pris l'id de leur homonyme du nuage : ancien id → nouvel id. */
export function changedPlayerIds(before: readonly Player[], after: readonly Player[]): Map<string, string> {
  const kept = new Set(after.map((p) => p.id))
  const byName = new Map(after.map((p) => [keyOf(p), p.id]))
  const changed = new Map<string, string>()
  for (const player of before) {
    const id = byName.get(keyOf(player))
    if (id && id !== player.id && !kept.has(player.id)) changed.set(player.id, id)
  }
  return changed
}

function remapped(value: unknown, ids: ReadonlyMap<string, string>): unknown {
  if (typeof value === 'string') return ids.get(value) ?? value
  // Deux homonymes d'ici fondus en un seul : pas de doublon dans la bande.
  if (Array.isArray(value)) {
    const next = value.map((item) => remapped(item, ids))
    return next.every((item) => typeof item === 'string') ? Array.from(new Set(next)) : next
  }
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [ids.get(key) ?? key, remapped(item, ids)]))
}

/**
 * La fusion avec le compte garde l'id du nuage pour un même prénom. Sans ce
 * suivi, la table, la soirée en cours, les bandes et l'historique désignaient
 * des joueurs disparus : le jeu suivant s'ouvrait sans personne.
 */
export function followPlayerIds(ids: ReadonlyMap<string, string>): void {
  const storage = getSafeStorage()
  if (!storage || ids.size === 0) return
  for (const key of [SOIREE_STORAGE_KEY, SOIREE_BANDES_KEY, SOIREE_HISTORY_KEY]) {
    try {
      const raw = storage.getItem(key)
      if (raw) storage.setItem(key, JSON.stringify(remapped(JSON.parse(raw), ids)))
    } catch {
      // Contenu illisible ou quota : cette mémoire-là reste telle quelle.
    }
  }
  setSelectedPlayerIds(getSelectedPlayerIds().map((id) => ids.get(id) ?? id))
  try {
    window.dispatchEvent(new Event(SOIREE_EVENT))
  } catch {
    // Event indisponible : la page relira au montage.
  }
}
