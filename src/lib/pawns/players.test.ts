import { describe, expect, it } from 'vitest'
import { isPawnPieceUnlocked, PAWN_SLOTS } from './catalog'
import { samePawnLook, type PawnLook } from './look'
import { accountPawn, localPlayerPawn, seatPawns } from './players'

const LOOK: PawnLook = { style: 'bois', shape: 'cavalier', finish: 'rouge', hat: 'beret', acc: 'noeud', base: 'jeton', trail: 'confettis', win: 'toupie' }

describe('pions choisis', () => {
  it('joueur local : seules les pièces gratuites restent', () => {
    const look = localPlayerPawn({ pawn: LOOK })
    expect(look).not.toBeNull()
    for (const slot of PAWN_SLOTS) expect(isPawnPieceUnlocked(null, slot, look![slot])).toBe(true)
    expect(look!.acc).toBe('noeud')
  })

  it('sans pion choisi ou pion illisible : null', () => {
    expect(localPlayerPawn({})).toBeNull()
    expect(localPlayerPawn(null)).toBeNull()
    expect(accountPawn({ pawn: 'cavalier' })).toBeNull()
  })

  it('compte : le pion enregistré est rendu tel quel', () => {
    expect(accountPawn({ pawn: LOOK })).toEqual(LOOK)
  })
})

describe('seatPawns', () => {
  it('douze joueurs sans pion choisi : douze pions différents, aucune initiale', () => {
    const seats = Array.from({ length: 12 }, (_, i) => ({ id: `joueur-${i}`, look: null }))
    const { looks, duplicates } = seatPawns(seats)
    const all = [...looks.values()]
    expect(all).toHaveLength(12)
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(samePawnLook(all[i], all[j])).toBe(false)
    expect(duplicates.size).toBe(0)
  })

  it('un pion par défaut ne reprend pas un pion choisi par un autre', () => {
    const first = seatPawns([{ id: 'b', look: null }]).looks.get('b')!
    const { looks } = seatPawns([{ id: 'a', look: first }, { id: 'b', look: null }])
    expect(samePawnLook(looks.get('a')!, looks.get('b')!)).toBe(false)
  })

  it('deux pions choisis identiques : les deux joueurs sont signalés', () => {
    const { duplicates } = seatPawns([{ id: 'a', look: LOOK }, { id: 'b', look: { ...LOOK } }, { id: 'c', look: null }])
    expect([...duplicates].sort()).toEqual(['a', 'b'])
  })

  it('style donné par la table : gardé, même quand il faut retirer un pion en double', () => {
    const base = seatPawns([{ id: 'bot', look: null, parts: { style: 'bois' } }]).looks.get('bot')!
    expect(base.style).toBe('bois')
    const { looks } = seatPawns([{ id: 'a', look: base }, { id: 'bot', look: null, parts: { style: 'bois' } }])
    expect(looks.get('bot')!.style).toBe('bois')
    expect(samePawnLook(looks.get('bot')!, base)).toBe(false)
  })

  it('même table, même résultat', () => {
    const seats = [{ id: 'x', look: null }, { id: 'y', look: null }, { id: 'z', look: LOOK }]
    expect(seatPawns(seats).looks).toEqual(seatPawns(seats).looks)
  })
})

describe('pièces des joueurs locaux selon le compte connecté sur l’appareil', () => {
  const ctx = (xp: number, role = 'user', grants: string[] = []) => ({ xp, role, grantedKeys: new Set(grants) })
  const PREMIUM: PawnLook = { style: 'dessin', shape: 'as', finish: 'maison', hat: 'couronne', acc: 'medaille', base: 'certifie', trail: 'jetons', win: 'maison' }

  it('sans compte : pièces de base', () => {
    const look = localPlayerPawn({ pawn: PREMIUM }, 'free')!
    for (const slot of PAWN_SLOTS) expect(isPawnPieceUnlocked(null, slot, look[slot])).toBe(true)
  })

  it('compte de niveau 30 : ses pièces de niveau passent, pas celles de la Maison', () => {
    const look = localPlayerPawn({ pawn: PREMIUM }, ctx(50 * 29 * 30))!
    expect(look).toMatchObject({ hat: 'couronne', acc: 'medaille', base: 'certifie' })
    expect(look.shape).not.toBe('as')
    expect(look.win).not.toBe('maison')
  })

  it('compte fondateur : tout passe', () => {
    expect(localPlayerPawn({ pawn: PREMIUM }, ctx(0, 'fondateur'))).toEqual(PREMIUM)
  })

  it('déjà contrôlé (TV, compte en chargement) : le pion passe tel quel', () => {
    expect(localPlayerPawn({ pawn: PREMIUM }, 'as-is')).toEqual(PREMIUM)
    expect(localPlayerPawn({ pawn: 'cavalier' }, 'as-is')).toBeNull()
  })
})
