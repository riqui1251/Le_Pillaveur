import type { UnlockContext } from '@/lib/online/cosmetics'
import { PAWN_CATALOG, PAWN_SLOTS, PAWN_STYLES, findPawnPiece, isPawnPieceUnlocked, type PawnSlot } from './catalog'

/** Le « look » d'un pion : un id de pièce par emplacement. */
export type PawnLook = Record<PawnSlot, string>

/** Pièces gratuites portées par défaut ; aussi le dernier recours de gatePawnLook. */
export const DEFAULT_PAWN_LOOK: Readonly<PawnLook> = {
  style: 'dessin',
  shape: 'pion',
  finish: 'ivoire',
  hat: 'none',
  acc: 'none',
  base: 'bois',
  trail: 'none',
  win: 'saut',
}

/**
 * Valide la FORME d'un look reçu (préférences, requête) : un id inconnu ou
 * absent retombe sur la pièce par défaut de l'emplacement. Le déblocage n'est
 * pas vérifié ici, c'est le rôle de gatePawnLook.
 */
export function sanitizePawnLook(input: unknown): PawnLook | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return null
  const raw = input as Record<string, unknown>
  const look = { ...DEFAULT_PAWN_LOOK }
  for (const slot of PAWN_SLOTS) {
    const id = raw[slot]
    if (typeof id === 'string' && findPawnPiece(slot, id)) look[slot] = id
  }
  return look
}

/**
 * Retire d'un look les pièces que `ctx` n'a pas débloquées (null = joueur
 * local) : chacune est remplacée par celle de `fallback` si elle est
 * débloquée, sinon par la pièce gratuite par défaut.
 */
export function gatePawnLook(look: PawnLook, ctx: UnlockContext | null, fallback?: PawnLook): PawnLook {
  const out = { ...DEFAULT_PAWN_LOOK }
  for (const slot of PAWN_SLOTS) {
    if (isPawnPieceUnlocked(ctx, slot, look[slot])) out[slot] = look[slot]
    else if (fallback && isPawnPieceUnlocked(ctx, slot, fallback[slot])) out[slot] = fallback[slot]
  }
  return out
}

/** Les silhouettes que tout le monde peut porter. */
export const FREE_SHAPES = PAWN_CATALOG.shape.filter((p) => p.unlock.t === 'free').map((p) => p.id)
const FREE_FINISHES = PAWN_CATALOG.finish.filter((p) => p.unlock.t === 'free').map((p) => p.id)

/* FNV-1a puis le brassage final de murmur3 : les seeds proches (« Joueur 1 », « Joueur 2 ») doivent donner des pions éloignés. */
export function hashSeed(seed: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/** Look déterministe en pièces gratuites, pour un joueur qui n'a pas choisi son pion. */
export function defaultPawnLook(seed: string): PawnLook {
  const h = hashSeed(seed)
  return {
    ...DEFAULT_PAWN_LOOK,
    shape: FREE_SHAPES[h % FREE_SHAPES.length],
    finish: FREE_FINISHES[Math.floor(h / FREE_SHAPES.length) % FREE_FINISHES.length],
    style: PAWN_STYLES[Math.floor(h / (FREE_SHAPES.length * FREE_FINISHES.length)) % PAWN_STYLES.length],
  }
}

/** Vives : l'ivoire et l'encre se perdent dans une rangée posée sur le papier. */
const LINEUP_FINISHES = ['rouge', 'violet', 'vert', 'rose', 'bleu', 'ambre'].filter((id) => FREE_FINISHES.includes(id))

/** Une rangée de pions gratuits, tous différents, dans les trois styles : pour montrer une bande qui n'a pas encore de noms. */
export function lineupPawns(count: number): PawnLook[] {
  return Array.from({ length: count }, (_, i) => {
    const round = Math.floor(i / FREE_SHAPES.length)
    return {
      ...DEFAULT_PAWN_LOOK,
      shape: FREE_SHAPES[i % FREE_SHAPES.length],
      finish: LINEUP_FINISHES[(i + round) % LINEUP_FINISHES.length],
      style: PAWN_STYLES[(i + round) % PAWN_STYLES.length],
    }
  })
}

export function samePawnLook(a: PawnLook, b: PawnLook): boolean {
  return PAWN_SLOTS.every((slot) => a[slot] === b[slot])
}
