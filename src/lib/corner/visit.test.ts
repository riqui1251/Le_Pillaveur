import { describe, expect, it } from 'vitest'
import { DEFAULT_ONLINE_ICON } from '@/lib/online/cosmetics'
import { defaultPawnLook } from '@/lib/pawns/look'
import { accountLook, memberVisit } from './visit'
import { wallsBetweenLevels } from './walls'

const pawn = { ...defaultPawnLook('Lina'), shape: 'chope' as const, finish: 'rose' as const }

describe('ce que porte un compte', () => {
  it('sans rien de choisi, le pion que les tables tirent de son nom', () => {
    const look = accountLook({ displayName: 'Lina' })
    expect(look.pawn).toEqual(defaultPawnLook('Lina'))
    expect(look.icon).toBe(DEFAULT_ONLINE_ICON)
    expect(look.specialEffect).toBeNull()
    expect(look.iconFrame).toBeNull()
  })

  it('le pion choisi passe devant', () => {
    expect(accountLook({ displayName: 'Lina', onlinePreferences: { pawn } }).pawn).toEqual(pawn)
  })
})

describe('le coin d’un joueur de la table', () => {
  const member = { userId: 'zoe', displayName: 'Zoé', level: 7, preferences: {} }

  it('sans pion choisi, celui que la table montre reste le sien d’un écran à l’autre', () => {
    const visit = memberVisit(member, pawn)
    expect(visit.look.pawn).toEqual(pawn)
    expect(visit.drawnPawn).toEqual(pawn)
    expect(memberVisit(member).look.pawn).toEqual(defaultPawnLook('Zoé'))
  })

  it('avec un pion choisi, ce que montre la table ne compte pas', () => {
    const chosen = { ...pawn, finish: 'vert' as const }
    const visit = memberVisit({ ...member, preferences: { pawn: chosen } }, pawn)
    expect(visit.look.pawn).toEqual(chosen)
    expect(visit.drawnPawn).toBeUndefined()
    expect(visit).toMatchObject({ userId: 'zoe', name: 'Zoé', level: 7 })
  })
})

describe('papiers peints à l’arrivée d’un niveau', () => {
  it('ceux du chemin, sans ceux d’avant', () => {
    expect(wallsBetweenLevels(8, 9)).toEqual(['etoiles'])
    expect(wallsBetweenLevels(1, 5)).toEqual(['briques', 'losanges', 'carreaux'])
    expect(wallsBetweenLevels(9, 9)).toEqual([])
    expect(wallsBetweenLevels(12, 30)).toEqual([])
  })
})
