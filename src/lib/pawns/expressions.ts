/**
 * Les têtes et les gestes d'un pion qui parle. Des codes seulement, partagés
 * par le serveur et le navigateur ; leur dessin est dans render/faces.ts et
 * render/gestures.ts.
 */

export const PAWN_FACES = ['rire', 'fier', 'choc', 'fache', 'triste', 'vapes', 'clin', 'coeur', 'dort'] as const
export type PawnFace = (typeof PAWN_FACES)[number]

export const PAWN_GESTURES = ['sante', 'pouce', 'doigt', 'salut', 'hourra'] as const
export type PawnGesture = (typeof PAWN_GESTURES)[number]

export function isPawnFace(value: unknown): value is PawnFace {
  return typeof value === 'string' && (PAWN_FACES as readonly string[]).includes(value)
}
