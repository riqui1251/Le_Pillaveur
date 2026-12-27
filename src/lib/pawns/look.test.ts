import { describe, expect, it } from 'vitest'
import { xpForLevel, type UnlockContext } from '@/lib/online/cosmetics'
import { PAWN_SLOTS, PAWN_STYLES, PAWN_VIP_GRANT_KEY, findPawnPiece } from './catalog'
import { DEFAULT_PAWN_LOOK, defaultPawnLook, gatePawnLook, samePawnLook, sanitizePawnLook, type PawnLook } from './look'

const FULL: PawnLook = { style: 'email', shape: 'roi', finish: 'holo', hat: 'couronne', acc: 'monocle', base: 'certifie', trail: 'jetons', win: 'maison' }
const ctx = (level: number, role = 'user', grants: string[] = []): UnlockContext => ({ xp: xpForLevel(level), role, grantedKeys: new Set(grants) })

describe('sanitizePawnLook', () => {
  it('pas un objet → null', () => {
    for (const v of [null, undefined, 'pion', 42, true, ['pion']]) expect(sanitizePawnLook(v)).toBeNull()
  })

  it('look complet et connu → conservé tel quel', () => {
    expect(sanitizePawnLook(FULL)).toEqual(FULL)
  })

  it('pion enregistré avant les styles → dessin animé, le reste conservé', () => {
    const { style: _, ...ancien } = FULL
    expect(sanitizePawnLook(ancien)).toEqual({ ...FULL, style: 'dessin' })
  })

  it('emplacement absent ou id inconnu → valeur par défaut', () => {
    expect(sanitizePawnLook({})).toEqual(DEFAULT_PAWN_LOOK)
    const out = sanitizePawnLook({ shape: 'pizza', finish: 'or', hat: 42, acc: 'constructor', base: 'jeton' })
    expect(out).toEqual({ ...DEFAULT_PAWN_LOOK, finish: 'or', base: 'jeton' })
  })

  it('un id valide dans un autre emplacement est refusé (jeton = socle, pas une finition)', () => {
    expect(sanitizePawnLook({ finish: 'jeton' })?.finish).toBe('ivoire')
  })

  it('ne vérifie pas le déblocage et ignore les clés en trop', () => {
    const out = sanitizePawnLook({ ...FULL, extra: 'x' })
    expect(out).toEqual(FULL)
    expect(out && 'extra' in out).toBe(false)
  })
})

describe('gatePawnLook', () => {
  it('joueur local : chaque pièce payante retombe sur la pièce gratuite par défaut', () => {
    expect(gatePawnLook(FULL, null)).toEqual({ ...DEFAULT_PAWN_LOOK, style: 'email' })
  })

  it('pièces débloquées conservées, les autres remplacées', () => {
    const look: PawnLook = { style: 'bois', shape: 'cavalier', finish: 'cuivre', hat: 'galette', acc: 'noeud', base: 'jeton', trail: 'cartes', win: 'toupie' }
    expect(gatePawnLook(look, ctx(8))).toEqual({ style: 'bois', shape: 'cavalier', finish: 'ivoire', hat: 'galette', acc: 'noeud', base: 'jeton', trail: 'none', win: 'toupie' })
  })

  it('repli sur `fallback` quand sa pièce est débloquée, sinon sur la pièce par défaut', () => {
    const fallback: PawnLook = { style: 'bois', shape: 'chope', finish: 'bleu', hat: 'pointu', acc: 'masque', base: 'sousbock', trail: 'bulles', win: 'culsec' }
    expect(gatePawnLook(FULL, ctx(4), fallback)).toEqual({ style: 'email', shape: 'chope', finish: 'bleu', hat: 'pointu', acc: 'none', base: 'sousbock', trail: 'bulles', win: 'saut' })
  })

  it('Carré VIP : pièces VIP conservées', () => {
    const look: PawnLook = { ...DEFAULT_PAWN_LOOK, shape: 'diamant', finish: 'holo', hat: 'plumes' }
    expect(gatePawnLook(look, ctx(1, 'user', [PAWN_VIP_GRANT_KEY]))).toEqual(look)
    expect(gatePawnLook(look, ctx(1))).toEqual(DEFAULT_PAWN_LOOK)
  })

  it('fondateur : rien ne change', () => {
    expect(gatePawnLook(FULL, ctx(1, 'fondateur'))).toEqual(FULL)
  })

  it('ne modifie pas le look reçu', () => {
    const look = { ...FULL }
    gatePawnLook(look, null)
    expect(look).toEqual(FULL)
  })
})

describe('defaultPawnLook', () => {
  const seeds = Array.from({ length: 50 }, (_, i) => `Joueur ${i + 1}`)

  it('déterministe', () => {
    for (const seed of seeds) expect(defaultPawnLook(seed)).toEqual(defaultPawnLook(seed))
  })

  it('uniquement des pièces gratuites, socle bois, sans coiffe ni accessoire ni traînée, victoire saut', () => {
    for (const seed of [...seeds, '', 'é😀']) {
      const look = defaultPawnLook(seed)
      for (const slot of PAWN_SLOTS) expect(findPawnPiece(slot, look[slot])?.unlock, `${seed} ${slot}`).toEqual({ t: 'free' })
      expect(look).toMatchObject({ base: 'bois', hat: 'none', acc: 'none', trail: 'none', win: 'saut' })
    }
  })

  it('fait varier la forme et la finition : au moins 6 formes sur 50 seeds', () => {
    const looks = seeds.map(defaultPawnLook)
    expect(new Set(looks.map((l) => l.shape)).size).toBeGreaterThanOrEqual(6)
    expect(new Set(looks.map((l) => l.finish)).size).toBeGreaterThanOrEqual(6)
    expect(new Set(looks.map((l) => `${l.shape}|${l.finish}`)).size).toBeGreaterThanOrEqual(25)
  })

  it('pioche dans les trois styles, aussi souvent dans l’un que dans l’autre', () => {
    const looks = Array.from({ length: 900 }, (_, i) => defaultPawnLook(`Joueur ${i}`))
    for (const style of PAWN_STYLES) {
      const share = looks.filter((l) => l.style === style).length / looks.length
      expect(share, style).toBeGreaterThan(0.28)
      expect(share, style).toBeLessThan(0.39)
    }
  })
})

describe('samePawnLook', () => {
  it('compare tous les emplacements', () => {
    expect(samePawnLook(FULL, { ...FULL })).toBe(true)
    for (const slot of PAWN_SLOTS) expect(samePawnLook(FULL, { ...FULL, [slot]: 'autre' })).toBe(false)
  })
})
