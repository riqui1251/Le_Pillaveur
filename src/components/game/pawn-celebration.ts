import { PAWN_WIN_BANNERS, hasPawnTrail } from '@/components/pawns/pawn-fx'

export type TrailPawn = { id: string; position: number; trail: string }

/**
 * Pions qui ont bougé depuis le rendu précédent et dont la traînée émet
 * quelque chose (« none » : rien). Premier rendu, joueur qui arrive : pas de
 * traînée. Toute la table revenue à la case 1 (nouvelle partie, « Rejouer ») :
 * personne n'avance, aucune traînée.
 */
export function pawnTrailMoves(
  before: ReadonlyMap<string, number> | null,
  now: readonly TrailPawn[]
): { id: string; trail: string }[] {
  if (!before || now.every((p) => p.position === 0)) return []
  return now
    .filter((p) => before.has(p.id) && before.get(p.id) !== p.position && hasPawnTrail(p.trail))
    .map(({ id, trail }) => ({ id, trail }))
}

/**
 * Clé du texte de la bannière (namespace `pawns`) d'une victoire, null pour
 * une victoire sans bannière. En Sans alcool, le champagne fait des bulles,
 * comme dans « Mon pion ».
 */
export function pawnWinBannerKey(win: string, soft: boolean): string | null {
  if (!PAWN_WIN_BANNERS.includes(win)) return null
  return win === 'champagne' && soft ? 'banner.champagneSoft' : `banner.${win}`
}
