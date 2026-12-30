import { describe, expect, it } from 'vitest'
import { DEFAULT_ONLINE_ICON } from '@/lib/online/cosmetics'
import { defaultPawnLook } from '@/lib/pawns/look'
import { accountLook, drawNeighbour, memberVisit, visitOf, type Neighbour } from './visit'
import { wallsBetweenLevels } from './walls'

const pawn = { ...defaultPawnLook('Lina'), shape: 'chope' as const, finish: 'rose' as const }

describe('ce que porte un compte', () => {
  it('sans rien de choisi, le pion que les tables tirent de son nom', () => {
    const look = accountLook({ id: 'lina', displayName: 'Lina' })
    expect(look.pawn).toEqual(defaultPawnLook('Lina'))
    expect(look.icon).toBe(DEFAULT_ONLINE_ICON)
    expect(look.specialEffect).toBeNull()
    expect(look.iconFrame).toBeNull()
  })

  it('le pion choisi passe devant', () => {
    expect(accountLook({ id: 'lina', displayName: 'Lina', onlinePreferences: { pawn } }).pawn).toEqual(pawn)
  })
})

describe('le caractère de qui n’en a jamais choisi', () => {
  it('est le même partout, et ne change pas avec son nom', () => {
    const mine = accountLook({ id: 'lina', displayName: 'Lina' }).voice
    expect(accountLook({ id: 'lina', displayName: 'Lina la terreur' }).voice).toEqual(mine)
    expect(memberVisit({ userId: 'lina', displayName: 'Lina', level: 1, preferences: {} }).look.voice).toEqual(mine)
  })

  it('le choisi passe devant', () => {
    const voice = { temper: 'raleur', faces: { gagne: 'coeur' } }
    expect(accountLook({ id: 'lina', displayName: 'Lina', onlinePreferences: { voice } }).voice).toEqual(voice)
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

describe('un joueur croisé ailleurs qu’à table', () => {
  it('la tenue donnée par le serveur se garde telle quelle', () => {
    const look = accountLook({ id: 'zoe', displayName: 'Zoé', onlinePreferences: { pawn } })
    expect(visitOf({ userId: 'zoe', name: 'Zoé', level: 4, look })).toEqual({ userId: 'zoe', name: 'Zoé', level: 4, look })
  })

  it('d’un classement, on sait s’il a choisi son pion : celui qu’on lui tire reste le sien chez lui', () => {
    const drawn = defaultPawnLook('Zoé')
    expect(visitOf({ userId: 'zoe', name: 'Zoé', preferences: {} })).toMatchObject({ look: { pawn: drawn }, drawnPawn: drawn })
    expect(visitOf({ userId: 'zoe', name: 'Zoé', preferences: { pawn } })).toMatchObject({ look: { pawn }, drawnPawn: undefined })
  })

  it('sans ses réglages, on montre ce que l’écran montrait, et le serveur aura le dernier mot', () => {
    expect(visitOf({ userId: 'zoe', name: 'Zoé', seen: pawn })).toMatchObject({ look: { pawn }, drawnPawn: undefined })
    expect(visitOf({ userId: 'zoe', name: 'Zoé' })).toMatchObject({ look: { pawn: defaultPawnLook('Zoé') }, drawnPawn: undefined })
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

describe('quelqu’un au hasard', () => {
  const one = (userId: string): Neighbour => ({ userId, name: userId, level: 1, look: accountLook({ id: userId, displayName: userId }) })
  const people = { table: [one('lina')], friends: [one('zoe'), one('medhi')], recent: [], top: [one('nora')] }

  it('se tire dans tous les groupes', () => {
    expect([0, 0.3, 0.6, 0.99].map((at) => drawNeighbour(people, null, () => at)?.userId)).toEqual(['lina', 'zoe', 'medhi', 'nora'])
  })

  it('n’est pas celui de chez qui on revient, sauf s’il est seul', () => {
    for (const at of [0, 0.4, 0.8]) expect(drawNeighbour(people, 'zoe', () => at)?.userId).not.toBe('zoe')
    expect(drawNeighbour({ table: [], friends: [one('zoe')], recent: [], top: [] }, 'zoe')?.userId).toBe('zoe')
    expect(drawNeighbour({ table: [], friends: [], recent: [], top: [] }, null)).toBeNull()
  })
})
