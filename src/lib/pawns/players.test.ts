import { describe, expect, it } from 'vitest'
import { isPawnPieceUnlocked, PAWN_SLOTS } from './catalog'
import { samePawnLook, type PawnLook } from './look'
import { accountPawn, localPlayerPawn, seatPawns } from './players'

const LOOK: PawnLook = { shape: 'cavalier', finish: 'rouge', hat: 'beret', acc: 'noeud', base: 'jeton', trail: 'confettis', win: 'toupie' }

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

  it('même table, même résultat', () => {
    const seats = [{ id: 'x', look: null }, { id: 'y', look: null }, { id: 'z', look: LOOK }]
    expect(seatPawns(seats).looks).toEqual(seatPawns(seats).looks)
  })
})
