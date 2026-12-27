import type { TableWay } from './ways'

/** Une place autour de la table, en pourcentages du dessin (src/styles/table-scene.css). */
export type SeatSpot = {
  /** Centre de la place. */
  left: number
  /** Le pied du pion : c'est lui qui est posé, sa tête dépasse vers le haut. */
  foot: number
  /** Largeur du pion. */
  width: number
  /** Ceux de devant passent devant. */
  depth: number
}

/**
 * Mesures des deux tables, prises sur la maquette (dessin de 372 × 262) : un
 * grand écran qu'on partage (`ici`), ou un petit devant chacun (`chacun`).
 * `front` et `back` : le pied des rangées de devant et du fond.
 */
const TABLES: Record<TableWay, { spread: number; front: number; back: number; width: number }> = {
  ici: { spread: 35.5, front: 80.5, back: 52.3, width: 26.9 },
  chacun: { spread: 37, front: 80.5, back: 47.7, width: 22 },
}

/** De gauche (-1) à droite (1), et du bord (0) au fond (1). */
function layout(count: number): { x: number; depth: number }[] {
  if (count <= 1) return [{ x: 0, depth: 0.5 }]
  if (count === 2) return [-0.52, 0.52].map((x) => ({ x, depth: 0.5 }))
  if (count === 4) return [-1, -0.37, 0.37, 1].map((x, i) => ({ x, depth: i % 3 === 0 ? 0 : 1 }))
  return Array.from({ length: count }, (_, i) => ({ x: -1 + (2 * i) / (count - 1), depth: i % 2 }))
}

/** Les places d'une table de `count` : elles se serrent à mesure qu'elle se remplit. */
export function seatSpots(count: number, way: TableWay): SeatSpot[] {
  const { spread, front, back, width } = TABLES[way]
  const each = Math.min(width, (width * 5.4) / Math.max(4, count))
  return layout(count).map(({ x, depth }) => ({
    left: 50 + x * spread * (count > 6 ? 1.04 : 1),
    foot: front - depth * (front - back),
    width: each,
    depth: Math.round((1 - depth) * 2),
  }))
}
