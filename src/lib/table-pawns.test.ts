import { describe, expect, it } from 'vitest'
import { defaultPawnLook, samePawnLook, type PawnLook } from '@/lib/pawns/look'
import { localPlayerPawn } from '@/lib/pawns/players'
import { localTablePawns, onlineTablePawns, pawnInitial, tablePawnOf } from './table-pawns'

const LOOK: PawnLook = { style: 'email', shape: 'cavalier', finish: 'rouge', hat: 'beret', acc: 'noeud', base: 'jeton', trail: 'confettis', win: 'toupie' }

function allDistinct(looks: PawnLook[]): boolean {
  return looks.every((a, i) => looks.every((b, j) => i === j || !samePawnLook(a, b)))
}

describe('localTablePawns — joueurs locaux → sièges → pions', () => {
  it('pion choisi en pièces gratuites, pion de base distinct pour les autres', () => {
    const players = [
      { id: 'p1', preferences: { pawn: LOOK } },
      { id: 'p2', preferences: {} },
      { id: 'p3', preferences: null },
    ]
    const { looks, duplicates } = localTablePawns(players)
    expect(looks.get('p1')).toEqual(localPlayerPawn({ pawn: LOOK }))
    expect(allDistinct(players.map((p) => looks.get(p.id)!))).toBe(true)
    expect(duplicates.size).toBe(0)
  })

  it('deux joueurs au même pion choisi : initiale pour les deux', () => {
    const pawns = localTablePawns([
      { id: 'p1', preferences: { pawn: LOOK } },
      { id: 'p2', preferences: { pawn: { ...LOOK } } },
    ])
    expect(tablePawnOf(pawns, 'p1', 'Alice').initial).toBe('A')
    expect(tablePawnOf(pawns, 'p2', ' élodie').initial).toBe('É')
  })
})

describe('onlineTablePawns — comptes et bots → sièges → pions', () => {
  const members = [{ userId: 'ck-alice', preferences: { pawn: LOOK } }, { userId: 'ck-bob', preferences: {} }]
  const players = [
    { id: 'ck-alice', name: 'Alice' },
    { id: 'ck-bob', name: 'Bob' },
    { id: 'bot-1', name: 'Gégé', isBot: true },
  ]

  it('pion du compte tel quel, pion de base pour un compte sans pion et pour un bot', () => {
    const { looks } = onlineTablePawns(players, members)
    expect(looks.get('ck-alice')).toEqual(LOOK)
    expect(allDistinct(players.map((p) => looks.get(p.id)!))).toBe(true)
  })

  it('un bot ne porte jamais de pion choisi, même homonyme d’un membre', () => {
    const { looks } = onlineTablePawns([{ id: 'ck-alice', name: 'Alice', isBot: true }], members)
    expect(looks.get('ck-alice')).not.toEqual(LOOK)
  })

  it('la TV, qui ne voit que des alias des ids, dessine les mêmes pions que les téléphones', () => {
    const phone = onlineTablePawns(players, members)
    const alias = (id: string) => (id.startsWith('ck-') ? `p${id.length}${id.slice(3)}` : id)
    const tv = onlineTablePawns(
      players.map((p) => ({ ...p, id: alias(p.id) })),
      members.map((m) => ({ ...m, userId: alias(m.userId) }))
    )
    for (const p of players) expect(tv.looks.get(alias(p.id))).toEqual(phone.looks.get(p.id))
  })

  it('homonymes : deux pions distincts, chacun sous son id', () => {
    const twins = [
      { id: 'u1', name: 'Joueur' },
      { id: 'u2', name: 'Joueur' },
    ]
    const { looks, duplicates } = onlineTablePawns(twins, [])
    expect(looks.size).toBe(2)
    expect(samePawnLook(looks.get('u1')!, looks.get('u2')!)).toBe(false)
    expect(duplicates.size).toBe(0)
  })
})

describe('tablePawnOf', () => {
  it('un id hors de la table reçoit son pion de base, sans initiale', () => {
    const pawn = tablePawnOf(localTablePawns([]), 'absent', 'Zoé')
    expect(pawn).toEqual({ look: defaultPawnLook('absent'), initial: undefined })
  })

  it('initiale : première lettre, emoji compris', () => {
    expect(pawnInitial('  léa')).toBe('L')
    expect(pawnInitial('🦊 Renard')).toBe('🦊')
    expect(pawnInitial('')).toBe('?')
  })
})
