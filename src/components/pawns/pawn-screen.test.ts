import { describe, expect, it } from 'vitest'
import { xpForLevel, type UnlockContext } from '@/lib/online/cosmetics'
import { PAWN_CATALOG, PAWN_SLOTS, PAWN_VIP_GRANT_KEY, findPawnPiece } from '@/lib/pawns/catalog'
import { DEFAULT_PAWN_LOOK, defaultPawnLook, type PawnLook } from '@/lib/pawns/look'
import {
  accountStartLook,
  localStartLook,
  pawnHeaderChip,
  pawnLockText,
  pawnRequirementShort,
  pawnSlotCounts,
  pawnSourceText,
  pawnThumbLook,
  pawnTotalCount,
  pawnUnlockContext,
  pickPawnPiece,
  shownPawnLook,
} from './pawn-screen'

const ctx = (level: number, role = 'user', granted: string[] = []): UnlockContext => ({
  xp: xpForLevel(level),
  role,
  grantedKeys: new Set(granted),
})

const piece = (slot: (typeof PAWN_SLOTS)[number], id: string) => {
  const p = findPawnPiece(slot, id)
  if (!p) throw new Error(`pièce inconnue ${slot}:${id}`)
  return p
}

describe('pawnLockText', () => {
  it('rien pour une pièce débloquée', () => {
    expect(pawnLockText(null, 'shape', 'pion')).toBeNull()
    expect(pawnLockText(ctx(20), 'shape', 'roi')).toBeNull()
  })

  it('joueur local : il faut un compte, quelle que soit la pièce', () => {
    expect(pawnLockText(null, 'shape', 'chope')).toEqual({ key: 'lock.local' })
    expect(pawnLockText(null, 'finish', 'holo')).toEqual({ key: 'lock.local' })
    expect(pawnLockText(null, 'shape', 'as')).toEqual({ key: 'lock.local' })
  })

  it('niveau : XP restante et victoires environ, depuis l’XP réelle du compte', () => {
    // Roi = niveau 20 (19 000 XP) ; le compte a 100 XP de plus que le niveau 6.
    const c: UnlockContext = { xp: xpForLevel(6) + 100, role: 'user', grantedKeys: new Set() }
    const left = xpForLevel(20) - xpForLevel(6) - 100
    expect(pawnLockText(c, 'shape', 'roi')).toEqual({
      key: 'lock.level',
      values: { level: 20, xp: left, wins: Math.ceil(left / 50) },
    })
  })

  it('VIP, staff et fondateur', () => {
    expect(pawnLockText(ctx(40), 'shape', 'diamant')).toEqual({ key: 'lock.vip' })
    expect(pawnLockText(ctx(40), 'shape', 'dealer')).toEqual({ key: 'lock.staff', values: { role: 'admin' } })
    expect(pawnLockText(ctx(40, 'moderator'), 'hat', 'melon')).toEqual({ key: 'lock.staff', values: { role: 'superadmin' } })
    expect(pawnLockText(ctx(40, 'admin'), 'shape', 'as')).toEqual({ key: 'lock.fondateur' })
  })

  it('le Carré VIP débloque les pièces VIP', () => {
    expect(pawnLockText(ctx(1, 'user', [PAWN_VIP_GRANT_KEY]), 'shape', 'diamant')).toBeNull()
  })

  it('pièce inconnue : rien', () => {
    expect(pawnLockText(ctx(1), 'shape', 'licorne')).toBeNull()
  })
})

describe('pawnRequirementShort et pawnSourceText', () => {
  it('une condition courte par type de déblocage', () => {
    expect(pawnRequirementShort(piece('shape', 'pion'))).toEqual({ key: 'req.free' })
    expect(pawnRequirementShort(piece('shape', 'chope'))).toEqual({ key: 'req.level', values: { level: 3 } })
    expect(pawnRequirementShort(piece('shape', 'diamant'))).toEqual({ key: 'req.vip' })
    expect(pawnRequirementShort(piece('acc', 'videur'))).toEqual({ key: 'req.moderator' })
    expect(pawnRequirementShort(piece('shape', 'as'))).toEqual({ key: 'req.fondateur' })
  })

  it('la provenance donne l’XP totale du niveau requis', () => {
    expect(pawnSourceText(piece('finish', 'or'))).toEqual({ key: 'source.level', values: { level: 40, xp: xpForLevel(40) } })
    expect(pawnSourceText(piece('shape', 'dealer'))).toEqual({ key: 'source.staff', values: { role: 'admin' } })
    expect(pawnSourceText(piece('win', 'maison'))).toEqual({ key: 'source.maison' })
    expect(pawnSourceText(piece('trail', 'bulles'))).toEqual({ key: 'source.free' })
  })
})

describe('comptes par onglet', () => {
  it('joueur local : les pièces gratuites seulement', () => {
    const counts = pawnSlotCounts(null)
    for (const slot of PAWN_SLOTS) {
      expect(counts[slot].total).toBe(PAWN_CATALOG[slot].length)
      expect(counts[slot].unlocked).toBe(PAWN_CATALOG[slot].filter((p) => p.unlock.t === 'free').length)
    }
    expect(counts.shape.unlocked).toBe(6)
    expect(counts.finish.unlocked).toBe(8)
  })

  it('le total couvre les 92 pièces', () => {
    expect(pawnTotalCount(null).total).toBe(92)
    expect(pawnTotalCount(ctx(1, 'superadmin')).unlocked).toBe(92)
  })

  it('niveau 8 : les silhouettes jusqu’au cavalier', () => {
    // pion, bouchon, dé, jeton, shooter, boule + chope (3), bouteille (5), cavalier (8)
    expect(pawnSlotCounts(ctx(8)).shape.unlocked).toBe(9)
  })

  it('fondateur : tout, Maison comprise', () => {
    const total = pawnTotalCount(ctx(1, 'fondateur'))
    expect(total.unlocked).toBe(total.total)
  })
})

describe('pion de départ', () => {
  it('compte sans pion : le pion de base tiré de son id', () => {
    expect(accountStartLook(undefined, 'u1', ctx(1))).toEqual(defaultPawnLook('u1'))
    expect(accountStartLook({ color: 'x' } as { pawn?: unknown }, 'u1', ctx(1))).toEqual(defaultPawnLook('u1'))
  })

  it('compte avec pion : le sien', () => {
    const look: PawnLook = { ...DEFAULT_PAWN_LOOK, shape: 'roi', finish: 'or' }
    expect(accountStartLook({ pawn: look }, 'u1', ctx(40))).toEqual(look)
  })

  it('compte : une pièce qui n’est plus à lui retombe sur la gratuite', () => {
    const look: PawnLook = { ...DEFAULT_PAWN_LOOK, shape: 'diamant', hat: 'pointu' }
    expect(accountStartLook({ pawn: look }, 'u1', ctx(5))).toEqual({ ...DEFAULT_PAWN_LOOK, hat: 'pointu' })
  })

  it('joueur local : le sien en pièces gratuites, sinon celui de son id', () => {
    expect(localStartLook({}, 'player-1')).toEqual(defaultPawnLook('player-1'))
    expect(localStartLook(null, 'player-1')).toEqual(defaultPawnLook('player-1'))
    const look: PawnLook = { ...DEFAULT_PAWN_LOOK, shape: 'chope', finish: 'rouge' }
    expect(localStartLook({ pawn: look }, 'player-1')).toEqual({ ...DEFAULT_PAWN_LOOK, finish: 'rouge' })
  })
})

describe('essai et choix des pièces', () => {
  const start = { look: { ...DEFAULT_PAWN_LOOK }, tryOn: null }

  it('une pièce débloquée rejoint le pion et arrête l’essai', () => {
    const tried = { look: start.look, tryOn: { slot: 'shape' as const, id: 'roi' } }
    expect(pickPawnPiece(tried, ctx(1), 'finish', 'rouge')).toEqual({ look: { ...DEFAULT_PAWN_LOOK, finish: 'rouge' }, tryOn: null })
  })

  it('une pièce verrouillée s’essaie sans toucher au pion', () => {
    const next = pickPawnPiece(start, null, 'shape', 'roi')
    expect(next.look).toEqual(DEFAULT_PAWN_LOOK)
    expect(next.tryOn).toEqual({ slot: 'shape', id: 'roi' })
    expect(shownPawnLook(next.look, next.tryOn)).toEqual({ ...DEFAULT_PAWN_LOOK, shape: 'roi' })
  })

  it('une pièce inconnue ne change rien', () => {
    expect(pickPawnPiece(start, ctx(1), 'shape', 'licorne')).toBe(start)
  })

  it('la vignette garde style, forme, finition et socle, et montre la seule pièce', () => {
    const look: PawnLook = { style: 'bois', shape: 'roi', finish: 'or', hat: 'couronne', acc: 'monocle', base: 'marbre', trail: 'bulles', win: 'feu' }
    expect(pawnThumbLook(look, 'acc', 'noeud')).toEqual({ ...DEFAULT_PAWN_LOOK, style: 'bois', shape: 'roi', finish: 'or', base: 'marbre', acc: 'noeud' })
    expect(pawnThumbLook(look, 'shape', 'pion')).toEqual({ ...DEFAULT_PAWN_LOOK, style: 'bois', shape: 'pion', finish: 'or', base: 'marbre' })
    expect(pawnThumbLook(look, 'style', 'email')).toEqual({ ...DEFAULT_PAWN_LOOK, style: 'email', shape: 'roi', finish: 'or', base: 'marbre' })
  })
})

describe('en-tête', () => {
  it('pastille : local, fondateur, VIP, sinon niveau', () => {
    expect(pawnHeaderChip(null)).toEqual({ key: 'chip.local' })
    expect(pawnHeaderChip(ctx(3, 'fondateur'))).toEqual({ key: 'chip.fondateur' })
    expect(pawnHeaderChip(ctx(3, 'user', [PAWN_VIP_GRANT_KEY]))).toEqual({ key: 'chip.vip' })
    expect(pawnHeaderChip(ctx(12))).toEqual({ key: 'chip.level', values: { level: 12 } })
  })

  it('contexte de déblocage depuis la progression', () => {
    const c = pawnUnlockContext('admin', { xp: 1200, grantedKeys: [PAWN_VIP_GRANT_KEY] })
    expect(c.xp).toBe(1200)
    expect(c.role).toBe('admin')
    expect(c.grantedKeys.has(PAWN_VIP_GRANT_KEY)).toBe(true)
    expect(pawnUnlockContext('user', null)).toEqual({ xp: 0, role: 'user', grantedKeys: new Set() })
  })
})
