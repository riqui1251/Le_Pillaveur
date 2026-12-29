import { describe, expect, it } from 'vitest'
import { COSMETICS, isCosmeticUnlocked, xpForLevel, type UnlockContext } from '@/lib/online/cosmetics'
import { gatePawnLook } from '@/lib/pawns/look'
import { CHARACTERS, SELF, charactersBetweenLevels, findCharacter, isCharacterOpen, isCornerPerson, nextCharacterAfter, sameCornerLook } from './characters'
import { WALLS, wallPaint, wallPalette } from './walls'

const at = (level: number): UnlockContext => ({ xp: xpForLevel(level), role: 'user', grantedKeys: new Set() })

describe('les personnages', () => {
  it('sont tous différents, rangés par niveau', () => {
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(CHARACTERS.length)
    expect(CHARACTERS.map((c) => c.level)).toEqual([...CHARACTERS.map((c) => c.level)].sort((a, b) => a - b))
    CHARACTERS.forEach((c, i) => CHARACTERS.slice(i + 1).forEach((o) => expect(sameCornerLook(c.look, o.look)).toBe(false)))
  })

  it.each(CHARACTERS.map((c) => [c.id, c] as const))('%s : tout ce qu’il porte est débloqué à son niveau', (_id, c) => {
    const ctx = at(c.level)
    expect(gatePawnLook(c.look.pawn, ctx)).toEqual(c.look.pawn)
    expect(isCosmeticUnlocked(ctx, 'icon', c.look.icon)).toBe(true)
    if (c.look.specialEffect) expect(isCosmeticUnlocked(ctx, 'effect', c.look.specialEffect)).toBe(true)
    if (c.look.iconFrame) expect(isCosmeticUnlocked(ctx, 'frame', c.look.iconFrame)).toBe(true)
  })

  it('six d’entre eux attendent un nouveau joueur', () => {
    expect(CHARACTERS.filter((c) => isCharacterOpen({ xp: 0, role: 'user' }, c.id))).toHaveLength(6)
  })

  it('soi est toujours ouvert, un inconnu jamais ; l’équipe de tête a tout le monde', () => {
    expect(isCharacterOpen({ xp: 0, role: 'user' }, SELF)).toBe(true)
    expect(isCharacterOpen({ xp: 999_999, role: 'user' }, 'personne')).toBe(false)
    expect(isCharacterOpen({ xp: 0, role: 'superadmin' }, 'roi')).toBe(true)
    expect(isCharacterOpen({ xp: 0, role: 'admin' }, 'roi')).toBe(false)
    expect(isCornerPerson('toString')).toBe(false)
    expect(findCharacter('constructor')).toBeNull()
  })

  it('annonce ceux qui arrivent, niveau de départ exclu', () => {
    expect(charactersBetweenLevels(8, 9)).toEqual(['loup'])
    expect(charactersBetweenLevels(9, 9)).toEqual([])
    expect(charactersBetweenLevels(1, 4)).toEqual(['barman', 'artiste'])
  })

  it('annonce le prochain, jusqu’au dernier', () => {
    expect(nextCharacterAfter(1)?.id).toBe('barman')
    expect(nextCharacterAfter(5)?.id).toBe('prince')
    expect(nextCharacterAfter(24)).toBeNull()
  })
})

describe('le papier peint', () => {
  it('chaque effet de nom a ses couleurs', () => {
    const plain = wallPalette(null)
    for (const effect of COSMETICS.filter((c) => c.kind === 'effect')) {
      expect(wallPalette(effect.id), effect.id).not.toEqual(plain)
    }
    expect(wallPalette('inconnu')).toEqual(plain)
  })

  it('chaque motif se peint en une image répétée, à l’échelle demandée', () => {
    for (const { id } of WALLS) {
      const paint = wallPaint(id, 'red', 2)
      expect(paint.backgroundImage).toMatch(/^url\("data:image\/svg\+xml,/)
      expect(decodeURIComponent(paint.backgroundImage)).not.toMatch(/undefined|NaN/)
      expect(paint.backgroundSize).toMatch(/^\d+px \d+px$/)
    }
  })
})
