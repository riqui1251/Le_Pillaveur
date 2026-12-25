import { describe, expect, it } from 'vitest'
import { xpForLevel, type UnlockContext } from '@/lib/online/cosmetics'
import {
  PAWN_CATALOG, PAWN_SLOTS, PAWN_VIP_GRANT_KEY, findPawnPiece, isPawnPieceUnlocked, pawnPieceRarity,
  type PawnSlot,
} from './catalog'

const account = (level: number, role = 'user', grants: string[] = []): UnlockContext => ({
  xp: xpForLevel(level),
  role,
  grantedKeys: new Set(grants),
})

const unlockedIds = (ctx: UnlockContext | null, slot: PawnSlot): string[] =>
  PAWN_CATALOG[slot].filter((p) => isPawnPieceUnlocked(ctx, slot, p.id)).map((p) => p.id)

const allPieces = PAWN_SLOTS.flatMap((slot) => PAWN_CATALOG[slot].map((p) => ({ slot, piece: p })))

describe('PAWN_CATALOG', () => {
  it('emplacements dans l’ordre de la maquette', () => {
    expect(PAWN_SLOTS).toEqual(['style', 'shape', 'finish', 'hat', 'acc', 'base', 'trail', 'win'])
  })

  it('3 styles, 22 formes, 20 finitions, 12 coiffes, 11 accessoires, 9 socles, 8 traînées, 7 victoires', () => {
    const counts = PAWN_SLOTS.map((slot) => PAWN_CATALOG[slot].length)
    expect(counts).toEqual([3, 22, 20, 12, 11, 9, 8, 7])
    expect(allPieces).toHaveLength(92)
  })

  it('ids uniques par emplacement', () => {
    for (const slot of PAWN_SLOTS) {
      const ids = PAWN_CATALOG[slot].map((p) => p.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('« none » est gratuit là où il existe', () => {
    for (const slot of ['hat', 'acc', 'trail'] as const) {
      expect(findPawnPiece(slot, 'none')?.unlock).toEqual({ t: 'free' })
    }
  })

  it('findPawnPiece : id inconnu → null', () => {
    expect(findPawnPiece('shape', 'pion')?.id).toBe('pion')
    expect(findPawnPiece('shape', 'pizza')).toBeNull()
    expect(findPawnPiece('hat', 'constructor')).toBeNull()
  })
})

describe('isPawnPieceUnlocked', () => {
  it('joueur local (null) : uniquement les pièces gratuites', () => {
    expect(unlockedIds(null, 'style')).toEqual(['dessin', 'email', 'bois'])
    expect(unlockedIds(null, 'shape')).toEqual(['pion', 'bouchon', 'de', 'jeton', 'shooter', 'boule'])
    expect(unlockedIds(null, 'finish')).toEqual(['ivoire', 'encre', 'rouge', 'bleu', 'vert', 'ambre', 'rose', 'violet'])
    expect(unlockedIds(null, 'hat')).toEqual(['none', 'pointu'])
    expect(unlockedIds(null, 'acc')).toEqual(['none', 'noeud'])
    expect(unlockedIds(null, 'base')).toEqual(['bois'])
    expect(unlockedIds(null, 'trail')).toEqual(['none', 'bulles'])
    expect(unlockedIds(null, 'win')).toEqual(['saut'])
  })

  it('compte niveau 1 : pareil qu’un joueur local', () => {
    for (const slot of PAWN_SLOTS) expect(unlockedIds(account(1), slot)).toEqual(unlockedIds(null, slot))
  })

  it('compte niveau 8 : pièces de niveau ≤ 8', () => {
    const ctx = account(8)
    expect(unlockedIds(ctx, 'shape')).toEqual(['pion', 'bouchon', 'de', 'jeton', 'shooter', 'boule', 'chope', 'bouteille', 'cavalier'])
    expect(isPawnPieceUnlocked(ctx, 'shape', 'loup')).toBe(false)
    expect(isPawnPieceUnlocked(ctx, 'finish', 'argent')).toBe(true)
    expect(isPawnPieceUnlocked(ctx, 'finish', 'cuivre')).toBe(false)
    expect(isPawnPieceUnlocked(ctx, 'hat', 'galette')).toBe(true)
    expect(isPawnPieceUnlocked(ctx, 'trail', 'confettis')).toBe(true)
  })

  it('un point d’XP sous le palier ne suffit pas', () => {
    const ctx: UnlockContext = { xp: xpForLevel(8) - 1, role: 'user', grantedKeys: new Set() }
    expect(isPawnPieceUnlocked(ctx, 'shape', 'cavalier')).toBe(false)
  })

  it('compte niveau 30 : tout le niveau ≤ 30, ni VIP, ni grade, ni or massif (40)', () => {
    const ctx = account(30)
    for (const { slot, piece } of allPieces) {
      const u = piece.unlock
      const expected = u.t === 'free' || (u.t === 'level' && u.lv <= 30)
      expect(isPawnPieceUnlocked(ctx, slot, piece.id), `${slot}:${piece.id}`).toBe(expected)
    }
    expect(isPawnPieceUnlocked(ctx, 'finish', 'or')).toBe(false)
  })

  it('grant pion:vip : toutes les pièces VIP, rien de plus', () => {
    const ctx = account(1, 'user', [PAWN_VIP_GRANT_KEY])
    for (const { slot, piece } of allPieces) {
      const expected = piece.unlock.t === 'free' || piece.unlock.t === 'vip'
      expect(isPawnPieceUnlocked(ctx, slot, piece.id), `${slot}:${piece.id}`).toBe(expected)
    }
  })

  it('un grant d’un autre cosmétique n’ouvre pas le Carré VIP', () => {
    expect(isPawnPieceUnlocked(account(1, 'user', ['frame:diamant']), 'shape', 'diamant')).toBe(false)
  })

  it('modérateur : pièces modérateur seulement', () => {
    const ctx = account(1, 'moderator')
    expect(isPawnPieceUnlocked(ctx, 'acc', 'videur')).toBe(true)
    expect(isPawnPieceUnlocked(ctx, 'base', 'staff')).toBe(true)
    expect(isPawnPieceUnlocked(ctx, 'shape', 'dealer')).toBe(false)
    expect(isPawnPieceUnlocked(ctx, 'finish', 'feutre')).toBe(false)
    expect(isPawnPieceUnlocked(ctx, 'shape', 'diamant')).toBe(false)
    expect(isPawnPieceUnlocked(ctx, 'shape', 'chope')).toBe(false)
  })

  it('admin : pièces modérateur et admin, pas super admin ni fondateur', () => {
    const ctx = account(1, 'admin')
    expect(isPawnPieceUnlocked(ctx, 'acc', 'videur')).toBe(true)
    expect(isPawnPieceUnlocked(ctx, 'shape', 'dealer')).toBe(true)
    expect(isPawnPieceUnlocked(ctx, 'finish', 'feutre')).toBe(true)
    expect(isPawnPieceUnlocked(ctx, 'hat', 'visiere')).toBe(true)
    expect(isPawnPieceUnlocked(ctx, 'hat', 'melon')).toBe(false)
    expect(isPawnPieceUnlocked(ctx, 'shape', 'as')).toBe(false)
    expect(isPawnPieceUnlocked(ctx, 'shape', 'diamant')).toBe(false)
  })

  it('super admin : tout est débloqué, pièces fondateur comprises', () => {
    const ctx = account(1, 'superadmin')
    for (const { slot, piece } of allPieces) expect(isPawnPieceUnlocked(ctx, slot, piece.id), `${slot}:${piece.id}`).toBe(true)
  })

  it('fondateur : tout est débloqué', () => {
    const ctx = account(1, 'fondateur')
    for (const { slot, piece } of allPieces) expect(isPawnPieceUnlocked(ctx, slot, piece.id), `${slot}:${piece.id}`).toBe(true)
  })

  it('id inconnu → false, même pour un fondateur', () => {
    expect(isPawnPieceUnlocked(account(1, 'fondateur'), 'shape', 'pizza')).toBe(false)
    expect(isPawnPieceUnlocked(null, 'hat', 'toString')).toBe(false)
  })
})

describe('pawnPieceRarity', () => {
  const rarity = (slot: PawnSlot, id: string) => {
    const piece = findPawnPiece(slot, id)
    if (!piece) throw new Error(`${slot}:${id} absent`)
    return pawnPieceRarity(piece)
  }

  it('gratuit → commun ; niveau → rareté de effectRarity', () => {
    expect(rarity('shape', 'pion')).toBe('commun')
    expect(rarity('shape', 'chope')).toBe('commun')
    expect(rarity('shape', 'bouteille')).toBe('rare')
    expect(rarity('shape', 'quille')).toBe('epique')
    expect(rarity('shape', 'roi')).toBe('legendaire')
  })

  it('VIP → vip ; grade staff → staff ; fondateur → maison', () => {
    expect(rarity('shape', 'diamant')).toBe('vip')
    expect(rarity('acc', 'videur')).toBe('staff')
    expect(rarity('shape', 'dealer')).toBe('staff')
    expect(rarity('hat', 'melon')).toBe('staff')
    expect(rarity('shape', 'as')).toBe('maison')
  })
})
