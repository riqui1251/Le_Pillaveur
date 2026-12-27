import { effectRarity, levelForXp, type CosmeticRarity, type UnlockContext } from '@/lib/online/cosmetics'
import { roleRank } from '@/lib/roles'

/**
 * Pions de joueur : catalogue des pièces et règles de déblocage.
 *
 * Module PARTAGÉ client/serveur, sans DOM, React ni Prisma. Un pion se
 * compose d'une pièce par emplacement ; chaque pièce est gratuite, liée au
 * niveau du compte, au Carré VIP ou à un grade.
 */

export const PAWN_SLOTS = ['style', 'shape', 'finish', 'hat', 'acc', 'base', 'trail', 'win'] as const
export type PawnSlot = (typeof PAWN_SLOTS)[number]

export type PawnRole = 'moderator' | 'admin' | 'superadmin' | 'fondateur'

export type PawnUnlock =
  | { t: 'free' }
  | { t: 'level'; lv: number }
  | { t: 'vip' }
  | { t: 'role'; role: PawnRole }

export type PawnPiece = { id: string; unlock: PawnUnlock }

export type PawnRarity = CosmeticRarity | 'vip' | 'staff' | 'maison'

/**
 * Le « Carré VIP des pions » : une seule ligne CosmeticGrant débloque toutes
 * les pièces VIP, sans octroi pièce par pièce.
 */
export const PAWN_VIP_GRANT_KEY = 'pion:vip'

const SUPERADMIN_RANK = 3

const ROLE_MIN_RANK: Record<PawnRole, number> = { moderator: 1, admin: 2, superadmin: 3, fondateur: 4 }

const F: PawnUnlock = { t: 'free' }
const LV = (lv: number): PawnUnlock => ({ t: 'level', lv })
const VIP: PawnUnlock = { t: 'vip' }
const ROLE = (role: PawnRole): PawnUnlock => ({ t: 'role', role })

const pieces = (list: readonly (readonly [string, PawnUnlock])[]): readonly PawnPiece[] =>
  list.map(([id, unlock]) => ({ id, unlock }))

export const PAWN_CATALOG: Readonly<Record<PawnSlot, readonly PawnPiece[]>> = {
  style: pieces([['dessin', F], ['email', F], ['bois', F]]),
  shape: pieces([
    ['pion', F], ['bouchon', F], ['de', F], ['jeton', F], ['shooter', F], ['boule', F],
    ['chope', LV(3)], ['bouteille', LV(5)], ['cavalier', LV(8)], ['loup', LV(9)], ['cocktail', LV(11)],
    ['quille', LV(12)], ['tonneau', LV(14)], ['valet', LV(16)], ['dame', LV(18)], ['roi', LV(20)],
    ['alien', LV(22)], ['joker', LV(30)],
    ['diamant', VIP], ['machine', VIP],
    ['dealer', ROLE('admin')], ['as', ROLE('fondateur')],
  ]),
  finish: pieces([
    ['ivoire', F], ['encre', F], ['rouge', F], ['bleu', F], ['vert', F], ['ambre', F], ['rose', F], ['violet', F],
    ['bois', LV(2)], ['argent', LV(6)], ['cuivre', LV(10)], ['nacre', LV(14)], ['neon', LV(16)],
    ['verre', LV(22)], ['marbre', LV(28)], ['or', LV(40)],
    ['velours', VIP], ['holo', VIP],
    ['feutre', ROLE('admin')], ['maison', ROLE('fondateur')],
  ]),
  hat: pieces([
    ['none', F], ['pointu', F], ['beret', LV(4)], ['galette', LV(7)], ['sombrero', LV(11)], ['cornes', LV(13)],
    ['aureole', LV(15)], ['couronne', LV(24)], ['plumes', VIP],
    ['visiere', ROLE('admin')], ['melon', ROLE('superadmin')], ['hautforme', ROLE('fondateur')],
  ]),
  acc: pieces([
    ['none', F], ['noeud', F], ['lunettes', LV(3)], ['moustache', LV(5)], ['soleil', LV(10)], ['lei', LV(12)],
    ['coeur', LV(18)], ['medaille', LV(30)], ['masque', VIP],
    ['videur', ROLE('moderator')], ['monocle', ROLE('fondateur')],
  ]),
  base: pieces([
    ['bois', F], ['sousbock', LV(2)], ['jeton', LV(6)], ['plateau', LV(11)], ['marbre', LV(20)], ['certifie', LV(26)],
    ['coussin', VIP], ['staff', ROLE('moderator')], ['numerote', ROLE('fondateur')],
  ]),
  trail: pieces([
    ['none', F], ['bulles', F], ['mousse', LV(4)], ['confettis', LV(8)], ['etincelles', LV(14)], ['cartes', LV(21)],
    ['paillettes', VIP], ['jetons', ROLE('fondateur')],
  ]),
  win: pieces([
    ['saut', F], ['toupie', LV(5)], ['culsec', LV(9)], ['feu', LV(16)], ['pluie', LV(25)],
    ['champagne', VIP], ['maison', ROLE('fondateur')],
  ]),
}

/** Les trois styles de pion, tous gratuits : là où le site choisit un pion lui-même, il pioche dans les trois. */
export const PAWN_STYLES: readonly string[] = PAWN_CATALOG.style.map((piece) => piece.id)

export function findPawnPiece(slot: PawnSlot, id: string): PawnPiece | null {
  return PAWN_CATALOG[slot].find((p) => p.id === id) ?? null
}

/** `ctx` null = joueur local sans compte : seules les pièces gratuites lui sont ouvertes. */
export function isPawnPieceUnlocked(ctx: UnlockContext | null, slot: PawnSlot, id: string): boolean {
  const piece = findPawnPiece(slot, id)
  if (!piece) return false
  const u = piece.unlock
  if (u.t === 'free') return true
  if (!ctx) return false
  const rank = roleRank(ctx.role)
  if (rank >= SUPERADMIN_RANK) return true
  switch (u.t) {
    case 'role':
      return rank >= ROLE_MIN_RANK[u.role]
    case 'vip':
      return ctx.grantedKeys.has(PAWN_VIP_GRANT_KEY)
    case 'level':
      return levelForXp(ctx.xp) >= u.lv
  }
}

export function pawnPieceRarity(piece: PawnPiece): PawnRarity {
  const u = piece.unlock
  switch (u.t) {
    case 'free':
      return 'commun'
    case 'level':
      return effectRarity(u.lv)
    case 'vip':
      return 'vip'
    case 'role':
      return u.role === 'fondateur' ? 'maison' : 'staff'
  }
}
