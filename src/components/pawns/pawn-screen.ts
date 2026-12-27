import { XP_WIN, levelForXp, xpForLevel, type UnlockContext } from '@/lib/online/cosmetics'
import { roleRank } from '@/lib/roles'
import {
  PAWN_CATALOG,
  PAWN_SLOTS,
  PAWN_VIP_GRANT_KEY,
  findPawnPiece,
  isPawnPieceUnlocked,
  type PawnPiece,
  type PawnRarity,
  type PawnSlot,
} from '@/lib/pawns/catalog'
import { DEFAULT_PAWN_LOOK, defaultPawnLook, gatePawnLook, type PawnLook } from '@/lib/pawns/look'
import { accountPawn, localPlayerPawn, type LocalPawnUnlocks } from '@/lib/pawns/players'

/**
 * Logique pure de l'écran « Mon pion » : ce que la page affiche (condition
 * d'une pièce, comptes par onglet, pion de départ) sans React ni DOM. Les
 * textes sortent en clés + valeurs, traduites par la page sous `pawns`.
 */

/** Couleur de l'étiquette par rareté : claire, elle porte un texte à l'encre. */
export const PAWN_RARITY_COLORS: Readonly<Record<PawnRarity, string>> = {
  commun: '#D6CDB4',
  rare: '#8DB2F2',
  epique: '#C79CEF',
  legendaire: '#EBC665',
  vip: '#F28DB3',
  staff: '#67D0C2',
  maison: '#F7DC8E',
}

/** Message à traduire : clé relative au namespace `pawns`, et ses valeurs. */
export type PawnText = { key: string; values?: Record<string, string | number> }

/** Essai d'une pièce verrouillée : portée par l'aperçu, jamais enregistrée. */
export type PawnTryOn = { slot: PawnSlot; id: string }

/** Condition courte, sous le nom d'une pièce verrouillée (« Niv. 12 », « VIP »). */
export function pawnRequirementShort(piece: PawnPiece): PawnText {
  const u = piece.unlock
  switch (u.t) {
    case 'free':
      return { key: 'req.free' }
    case 'level':
      return { key: 'req.level', values: { level: u.lv } }
    case 'vip':
      return { key: 'req.vip' }
    case 'role':
      return { key: `req.${u.role}` }
  }
}

/** D'où vient la pièce, en tête du panneau de détail. */
export function pawnSourceText(piece: PawnPiece): PawnText {
  const u = piece.unlock
  switch (u.t) {
    case 'free':
      return { key: 'source.free' }
    case 'level':
      return { key: 'source.level', values: { level: u.lv, xp: xpForLevel(u.lv) } }
    case 'vip':
      return { key: 'source.vip' }
    case 'role':
      return u.role === 'fondateur' ? { key: 'source.maison' } : { key: 'source.staff', values: { role: u.role } }
  }
}

/**
 * Pourquoi la pièce n'est pas portable, et comment l'obtenir. `ctx` null =
 * joueur local : il lui faut un compte, quelle que soit la pièce. Rend null
 * pour une pièce débloquée.
 *
 * `values.role` est un rôle (moderator, admin…) : la page le traduit
 * (pawns.roles.<rôle>) avant de l'insérer.
 */
export function pawnLockText(ctx: UnlockContext | null, slot: PawnSlot, id: string): PawnText | null {
  const piece = findPawnPiece(slot, id)
  if (!piece || isPawnPieceUnlocked(ctx, slot, id)) return null
  if (!ctx) return { key: 'lock.local' }
  const u = piece.unlock
  switch (u.t) {
    case 'free':
      return null
    case 'level': {
      const xp = Math.max(0, xpForLevel(u.lv) - Math.max(0, ctx.xp))
      return { key: 'lock.level', values: { level: u.lv, xp, wins: Math.ceil(xp / XP_WIN) } }
    }
    case 'vip':
      return { key: 'lock.vip' }
    case 'role':
      return u.role === 'fondateur' ? { key: 'lock.fondateur' } : { key: 'lock.staff', values: { role: u.role } }
  }
}

export type PawnSlotCount = { unlocked: number; total: number }

/** Pièces débloquées / total, par onglet. */
export function pawnSlotCounts(ctx: UnlockContext | null): Record<PawnSlot, PawnSlotCount> {
  const out = {} as Record<PawnSlot, PawnSlotCount>
  for (const slot of PAWN_SLOTS) {
    const all = PAWN_CATALOG[slot]
    out[slot] = { unlocked: all.filter((p) => isPawnPieceUnlocked(ctx, slot, p.id)).length, total: all.length }
  }
  return out
}

/** Pièces débloquées / total, tous onglets confondus (sous-titre de l'écran). */
export function pawnTotalCount(ctx: UnlockContext | null): PawnSlotCount {
  const counts = pawnSlotCounts(ctx)
  return PAWN_SLOTS.reduce<PawnSlotCount>(
    (acc, slot) => ({ unlocked: acc.unlocked + counts[slot].unlocked, total: acc.total + counts[slot].total }),
    { unlocked: 0, total: 0 }
  )
}

/**
 * Pion de départ d'un compte : celui qu'il a enregistré, sinon le pion de base
 * tiré de son pseudo de table, la graine qu'emploie onlineTablePawns en partie
 * en ligne (la TV ne reçoit pas les ids de compte). Une pièce qui n'est plus à
 * lui (Carré VIP retiré, grade perdu) retombe sur la pièce gratuite : l'écran
 * ne doit pas la montrer équipée.
 */
export function accountStartLook(preferences: { pawn?: unknown } | null | undefined, tableName: string, ctx: UnlockContext): PawnLook {
  return gatePawnLook(accountPawn(preferences) ?? defaultPawnLook(tableName), ctx)
}

/** Pion de départ d'un joueur local : le sien (ramené aux pièces du compte de l'appareil), sinon le pion de base tiré de son id. */
export function localStartLook(preferences: { pawn?: unknown } | null | undefined, playerId: string, unlocks: LocalPawnUnlocks = 'free'): PawnLook {
  return localPlayerPawn(preferences, unlocks) ?? defaultPawnLook(playerId)
}

/** Le pion montré : le pion en cours d'édition, avec la pièce essayée par-dessus. */
export function shownPawnLook(look: PawnLook, tryOn: PawnTryOn | null): PawnLook {
  return tryOn ? { ...look, [tryOn.slot]: tryOn.id } : look
}

/**
 * Vignette d'une pièce : le pion en cours (style, forme, finition, socle) portant
 * cette seule pièce, sans les autres accessoires pour qu'on la voie bien.
 */
export function pawnThumbLook(look: PawnLook, slot: PawnSlot, id: string): PawnLook {
  return { ...DEFAULT_PAWN_LOOK, style: look.style, shape: look.shape, finish: look.finish, base: look.base, [slot]: id }
}

/**
 * Toucher une pièce : débloquée, elle rejoint le pion (et l'essai s'arrête) ;
 * verrouillée, elle s'essaie sans toucher au pion.
 */
export function pickPawnPiece(
  state: { look: PawnLook; tryOn: PawnTryOn | null },
  ctx: UnlockContext | null,
  slot: PawnSlot,
  id: string
): { look: PawnLook; tryOn: PawnTryOn | null } {
  if (!findPawnPiece(slot, id)) return state
  if (isPawnPieceUnlocked(ctx, slot, id)) return { look: { ...state.look, [slot]: id }, tryOn: null }
  return { look: state.look, tryOn: { slot, id } }
}

/** Contexte de déblocage d'un compte, depuis la session et GET /api/online/progression. */
export function pawnUnlockContext(role: string, progression: { xp: number; grantedKeys: readonly string[] } | null): UnlockContext {
  return { xp: progression?.xp ?? 0, role, grantedKeys: new Set(progression?.grantedKeys ?? []) }
}

/**
 * Pastille de l'en-tête : le grade de la Maison d'abord, puis le Carré VIP,
 * sinon le niveau. Rend une clé de `pawns.chip`.
 */
export function pawnHeaderChip(ctx: UnlockContext | null): PawnText {
  if (!ctx) return { key: 'chip.local' }
  if (roleRank(ctx.role) >= roleRank('fondateur')) return { key: 'chip.fondateur' }
  if (ctx.grantedKeys.has(PAWN_VIP_GRANT_KEY)) return { key: 'chip.vip' }
  return { key: 'chip.level', values: { level: levelForXp(ctx.xp) } }
}
